import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  MessageCircle,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CheckIn, Language, MemberWithSummary } from '@/types/gym';
import { formatRemainingLabel, type Translations } from '@/lib/i18n';
import {
  buildWhatsAppReminderUrl,
  formatDisplayDate,
  formatTimeOnly,
  getSportDisplayName,
  isToday,
  normalizePhoneForCompare,
} from '@/lib/business-logic';
import { saveCheckInWithGuardToD1 } from '@/lib/d1-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MemberAvatar } from '@/components/shared/MemberAvatar';
import { AgeBadge, SportBadge, StatusText } from '@/components/shared/StatusText';
import { QrScannerModal } from '@/components/modals/QrScannerModal';

interface QuickCheckInViewProps {
  members: MemberWithSummary[];
  checkins: CheckIn[];
  lang: Language;
  t: Translations;
  readOnly?: boolean;
  onRenew: (member: MemberWithSummary) => void;
  onDataChanged: () => Promise<void>;
}

interface BannerState {
  type: 'success' | 'cooldown';
  member: MemberWithSummary;
  minutesSinceLast?: number;
}

export const QuickCheckInView: React.FC<QuickCheckInViewProps> = ({
  members,
  checkins,
  lang,
  t,
  readOnly = false,
  onRenew,
  onDataChanged,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [alertMember, setAlertMember] = useState<MemberWithSummary | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const todayCheckins = useMemo(
    () =>
      checkins
        .filter((c) => isToday(c.checkedInAt))
        .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt)),
    [checkins]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const qPhone = normalizePhoneForCompare(query);
    return members.filter((m) => {
      return (
        m.memberCode.toLowerCase().includes(q) ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (qPhone.length >= 3 && normalizePhoneForCompare(m.phone).includes(qPhone))
      );
    });
  }, [members, query]);

  const handleCheckIn = useCallback(
    async (member: MemberWithSummary) => {
      if (readOnly) return;
      setBusyId(member.id);
      try {
        const sportName = getSportDisplayName(member.sportPlan, lang);
        const isExpiredOrNone =
          member.computedStatus === 'expired' || member.computedStatus === 'none';
        const result = await saveCheckInWithGuardToD1(member, checkins, sportName, isExpiredOrNone);
        if (result.ok) {
          await onDataChanged();
        }

        if (!result.ok && result.reason === 'duplicate_cooldown') {
          const mins = result.minutesSinceLast ?? 1;
          setBanner({ type: 'cooldown', member, minutesSinceLast: mins });
          toast.warning(t.checkin.cooldownWarningTitle, {
            description: t.checkin.cooldownWarningBody
              .replace('{name}', member.fullName)
              .replace('{m}', String(mins)),
          });
          return;
        }

        if (member.computedStatus === 'active') {
          setBanner({ type: 'success', member });
          toast.success(t.checkin.checkedInToast.replace('{name}', member.fullName));
        } else {
          setBanner(null);
          setAlertMember(member);
          toast.warning(t.checkin.checkedInToast.replace('{name}', member.fullName), {
            description: t.status[member.computedStatus],
          });
        }

        setQuery('');
        setTimeout(() => inputRef.current?.focus(), 60);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : (lang === 'ar' ? 'خطأ في الحفظ' : 'Erreur serveur'));
      } finally {
        setBusyId(null);
      }
    },
    [readOnly, lang, t, checkins, onDataChanged]
  );

  const handleQrDecoded = useCallback(
    (code: string) => {
      const normalized = code.trim().toLowerCase();
      const found = members.find((m) => m.memberCode.toLowerCase() === normalized);
      if (found) {
        handleCheckIn(found);
      } else {
        setQuery(code);
        toast.error(t.checkin.qrInvalidCode.replace('{code}', code));
      }
    },
    [members, handleCheckIn, t.checkin.qrInvalidCode]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exactCode = members.find((m) => m.memberCode.toLowerCase() === q);
    if (exactCode) {
      handleCheckIn(exactCode);
      return;
    }
    if (matches.length === 1) {
      handleCheckIn(matches[0]);
    }
  };

  const isAlertExpired =
    alertMember?.computedStatus === 'expired' || alertMember?.computedStatus === 'none';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Large Search / QR Scanner Card */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              {t.checkin.title}
            </h2>
            <p className="text-sm text-[var(--text-muted)] mt-0.5">{t.checkin.scannerHint}</p>
          </div>
          {!readOnly ? (
            <Button
              type="button"
              variant="cyan"
              size="lg"
              onClick={() => setScannerOpen(true)}
            >
              <Camera className="h-5 w-5" />
              <span>{t.checkin.openCameraQr}</span>
            </Button>
          ) : (
            <span className="inline-flex items-center rounded-lg border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-3 py-1 text-xs font-extrabold text-[var(--accent-cyan)]">
              {lang === 'ar' ? 'قراءة فقط' : 'Lecture seule'}
            </span>
          )}
        </div>

        <form onSubmit={handleFormSubmit} className="relative">
          <Search className="pointer-events-none absolute top-1/2 start-4 h-5 w-5 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.checkin.searchPlaceholder}
            className="h-14 ps-12 text-lg font-semibold rounded-xl"
            autoComplete="off"
          />
        </form>

        {/* Large Confirmation / Cooldown Banner */}
        {banner?.type === 'success' && (
          <div className="animate-row-flash flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] p-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="animate-check-pop flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-[var(--shadow-card)]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="min-w-0">
                <p className="text-xl font-extrabold leading-tight text-[var(--accent-volt)]">
                  {t.checkin.successBannerTitle}
                </p>
                <p className="text-base font-bold text-[var(--text-primary)] mt-0.5 truncate">
                  {banner.member.fullName} ·{' '}
                  <span className="font-num tabular-nums">{banner.member.memberCode}</span> ·{' '}
                  {getSportDisplayName(banner.member.sportPlan, lang)}
                </p>
                <p className="text-sm font-medium text-[var(--text-secondary)] mt-1">
                  {t.checkin.successBannerSub.replace(
                    '{date}',
                    formatDisplayDate(banner.member.latestPayment?.endDate, lang)
                  )}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBanner(null)}
              className="shrink-0"
            >
              {t.common.close}
            </Button>
          </div>
        )}

        {banner?.type === 'cooldown' && (
          <div className="animate-fade-in flex items-start justify-between gap-3 rounded-2xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-4">
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-[var(--accent-amber)] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-extrabold text-[var(--accent-amber)]">
                  {t.checkin.cooldownWarningTitle}
                </p>
                <p className="text-[var(--text-primary)] mt-0.5 leading-relaxed">
                  {t.checkin.cooldownWarningBody
                    .replace('{name}', banner.member.fullName)
                    .replace('{m}', String(banner.minutesSinceLast ?? 1))}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setBanner(null)}
              className="text-[var(--accent-amber)] shrink-0"
            >
              {t.common.close}
            </Button>
          </div>
        )}

        {/* Search Results */}
        {query.trim() === '' ? (
          <div className="text-center py-6 text-sm text-[var(--text-muted)]">
            {t.checkin.emptySearch}
          </div>
        ) : matches.length === 0 ? (
          <div className="text-center py-8 text-base font-bold text-[var(--text-muted)]">
            {t.checkin.noMemberFound}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-line)] rounded-2xl border border-[var(--border-strong)] overflow-hidden">
            {matches.map((member) => {
              const sportLabel = getSportDisplayName(member.sportPlan, lang);
              return (
                <div
                  key={member.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[var(--bg-surface-2)]/50 hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MemberAvatar
                      name={member.fullName}
                      photoBase64={member.photoBase64}
                      colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[17px] font-extrabold text-[var(--text-primary)] truncate">
                          {member.fullName}
                        </p>
                        <AgeBadge ageGroup={member.ageGroup} t={t} />
                        <StatusText status={member.computedStatus} t={t} pill size="md" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <SportBadge
                          label={sportLabel}
                          colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                        />
                        <span className="font-num tabular-nums font-bold">
                          {member.memberCode}
                        </span>
                        <span className="font-num tabular-nums">
                          · {formatRemainingLabel(member.daysRemaining, t)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!readOnly && (
                    <Button
                      size="lg"
                      onClick={() => handleCheckIn(member)}
                      disabled={busyId === member.id}
                      variant={
                        member.computedStatus === 'active'
                          ? 'default'
                          : member.computedStatus === 'expiring'
                            ? 'warning'
                            : 'destructive'
                      }
                    >
                      <UserCheck className="h-5 w-5" />
                      <span>{t.checkin.checkInBtn}</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Today's Check-In Log */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between border-b border-[var(--border-line)] pb-4">
          <CardTitle>{t.checkin.todayLogTitle}</CardTitle>
          <span className="font-num tabular-nums rounded-full bg-[var(--accent-volt-soft)] border border-[var(--accent-volt-border)] px-3 py-1 text-sm font-extrabold text-[var(--accent-volt)]">
            {todayCheckins.length}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {todayCheckins.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t.checkin.todayLogEmpty}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-line)]">
              {todayCheckins.map((c) => (
                <div
                  key={c.id ?? `${c.memberId}-${c.checkedInAt}`}
                  className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-[16px] font-extrabold text-[var(--text-primary)] truncate">
                        {c.fullName}
                      </p>
                      <AgeBadge ageGroup={c.ageGroup} t={t} />
                    </div>
                    <p className="text-sm text-[var(--text-muted)] truncate">
                      <span className="font-num tabular-nums font-bold text-[var(--text-secondary)]">
                        {c.memberCode}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span>{c.sportName}</span>
                      {c.wasExpired && (
                        <span className="text-[var(--accent-rose)] font-extrabold ms-1.5">
                          · {t.checkin.loggedWithWarning}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="font-num tabular-nums text-sm font-extrabold text-[var(--accent-volt)] shrink-0">
                    {formatTimeOnly(c.checkedInAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Expiring / Expired Check-In Alert Modal */}
      <Dialog open={!!alertMember} onOpenChange={(o) => !o && setAlertMember(null)}>
        <DialogContent className="no-print max-w-md">
          {alertMember && (
            <>
              <div
                className={`animate-micro-shake rounded-2xl p-4 flex items-start gap-3 border ${
                  isAlertExpired
                    ? 'bg-[var(--accent-rose-soft)] border-[var(--accent-rose-border)] text-[var(--accent-rose)]'
                    : 'bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--accent-amber)]'
                }`}
              >
                <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <DialogTitle className="text-current text-lg font-extrabold">
                    {alertMember.computedStatus === 'expiring'
                      ? t.checkin.alertExpiringTitle
                      : alertMember.computedStatus === 'none'
                        ? t.checkin.alertNoPlanTitle
                        : t.checkin.alertExpiredTitle}
                  </DialogTitle>
                  <DialogDescription className="text-[var(--text-primary)] text-sm leading-relaxed">
                    {alertMember.computedStatus === 'expiring'
                      ? t.checkin.alertExpiringBody
                          .replace('{name}', alertMember.fullName)
                          .replace(
                            '{date}',
                            formatDisplayDate(alertMember.latestPayment?.endDate, lang)
                          )
                      : alertMember.computedStatus === 'none'
                        ? t.checkin.alertNoPlanBody.replace('{name}', alertMember.fullName)
                        : t.checkin.alertExpiredBody
                            .replace('{name}', alertMember.fullName)
                            .replace(
                              '{date}',
                              formatDisplayDate(alertMember.latestPayment?.endDate, lang)
                            )}
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <MemberAvatar
                  name={alertMember.fullName}
                  photoBase64={alertMember.photoBase64}
                  colorBadge={alertMember.sportPlan?.colorBadge ?? 'amber'}
                  size="md"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <p className="text-base font-extrabold text-[var(--text-primary)] truncate">
                      {alertMember.fullName}
                    </p>
                    <AgeBadge ageGroup={alertMember.ageGroup} t={t} />
                  </div>
                  <p className="text-sm text-[var(--text-muted)] truncate">
                    {getSportDisplayName(alertMember.sportPlan, lang)} ·{' '}
                    <span className="font-num tabular-nums font-bold">
                      {alertMember.memberCode}
                    </span>
                  </p>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <Button variant="whatsapp" size="sm" asChild>
                  <a
                    href={buildWhatsAppReminderUrl(
                      alertMember.phone,
                      alertMember.fullName,
                      alertMember.computedStatus,
                      alertMember.latestPayment?.endDate ?? null,
                      alertMember.daysRemaining,
                      getSportDisplayName(alertMember.sportPlan, lang),
                      lang
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{t.common.whatsapp}</span>
                  </a>
                </Button>

                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setAlertMember(null)}>
                    {t.checkin.dismiss}
                  </Button>
                  {!readOnly && (
                    <Button
                      onClick={() => {
                        const target = alertMember;
                        setAlertMember(null);
                        onRenew(target);
                      }}
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>{t.common.renewNow}</span>
                    </Button>
                  )}
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Optional Camera QR Scanner Modal (on-demand only) */}
      <QrScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        t={t}
        lang={lang}
        onScan={handleQrDecoded}
        onManualFallback={() => inputRef.current?.focus()}
      />
    </div>
  );
};
