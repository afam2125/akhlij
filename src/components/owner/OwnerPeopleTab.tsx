import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Language, MemberWithSummary, StaffMember } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMAD, getSportDisplayName } from '@/lib/business-logic';
import {
  ApiError,
  createStaffInD1,
  fetchStaffFromD1,
  updateStaffInD1,
} from '@/lib/d1-api';
import { formatInsuranceDateSlash, getInsuranceStatus } from '@/lib/insurance';
import { formatMonthLabel, isGerantRoleLabel } from '@/lib/owner-utils';
import { InsuranceBadge, StatusText } from '@/components/shared/StatusText';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type PeopleSegment = 'staff' | 'members';

interface OwnerPeopleTabProps {
  selectedMonth: string;
  members: MemberWithSummary[];
  lang: Language;
  t: Translations;
}

export const OwnerPeopleTab: React.FC<OwnerPeopleTabProps> = ({
  selectedMonth,
  members,
  lang,
  t,
}) => {
  const isAr = lang === 'ar';
  const monthLabel = formatMonthLabel(selectedMonth, lang);

  const [segment, setSegment] = useState<PeopleSegment>('staff');

  // Staff state
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);

  // Add/Edit staff modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState('');
  const [salaryDraft, setSalaryDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | number | null>(null);

  // Members read-only directory state
  const [memberQuery, setMemberQuery] = useState('');

  const loadStaff = useCallback(async () => {
    setStaffLoading(true);
    setStaffError(null);
    try {
      const res = await fetchStaffFromD1(selectedMonth, { includeInactive: true });
      setStaffList(res.staff);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setStaffList([]);
        setStaffError(null);
      } else {
        setStaffError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذر تحميل قائمة الطاقم'
              : 'Impossible de charger l’équipe'
        );
      }
    } finally {
      setStaffLoading(false);
    }
  }, [selectedMonth, isAr]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const sortedStaff = useMemo(() => {
    const filtered = showInactive ? staffList : staffList.filter((s) => s.isActive);
    return [...filtered].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const aGerant = isGerantRoleLabel(a.role);
      const bGerant = isGerantRoleLabel(b.role);
      if (aGerant !== bGerant) return aGerant ? -1 : 1;
      return a.name.localeCompare(b.name, lang === 'ar' ? 'ar' : 'fr');
    });
  }, [staffList, showInactive, lang]);

  const inactiveCount = useMemo(
    () => staffList.filter((s) => !s.isActive).length,
    [staffList]
  );

  const staffTotals = useMemo(() => {
    const active = staffList.filter((s) => s.isActive);
    const totalBase = active.reduce((sum, s) => sum + Number(s.monthlySalary || 0), 0);
    const totalPaid = active.reduce((sum, s) => sum + Number(s.paidThisMonth || 0), 0);
    const totalRemaining = active.reduce(
      (sum, s) => sum + Math.max(0, Number(s.remainingToPay || 0)),
      0
    );
    return { count: active.length, totalBase, totalPaid, totalRemaining };
  }, [staffList]);

  const openAddModal = () => {
    setEditingStaff(null);
    setNameDraft('');
    setRoleDraft('');
    setSalaryDraft('');
    setModalOpen(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingStaff(member);
    setNameDraft(member.name);
    setRoleDraft(member.role);
    setSalaryDraft(String(member.monthlySalary ?? 0));
    setModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameDraft.trim();
    const parsedSalary = Number(salaryDraft.replace(',', '.'));
    if (!trimmedName) {
      toast.error(isAr ? 'المرجو إدخال الاسم الكامل' : 'Veuillez saisir le nom complet');
      return;
    }
    if (!Number.isFinite(parsedSalary) || parsedSalary < 0) {
      toast.error(isAr ? 'المرجو إدخال راتب صحيح' : 'Veuillez saisir un salaire valide');
      return;
    }

    setSaving(true);
    try {
      if (editingStaff) {
        await updateStaffInD1({
          id: editingStaff.id,
          name: trimmedName,
          role: roleDraft.trim(),
          monthlySalary: Math.round(parsedSalary),
        });
        toast.success(
          isAr ? 'تم تحديث بيانات العضو والراتب' : 'Membre et salaire mis à jour'
        );
      } else {
        await createStaffInD1({
          name: trimmedName,
          role: roleDraft.trim(),
          monthlySalary: Math.round(parsedSalary),
        });
        toast.success(isAr ? 'تمت إضافة عضو الطاقم' : 'Membre ajouté à l’équipe');
      }
      setModalOpen(false);
      await loadStaff();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حفظ البيانات'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (member: StaffMember) => {
    setTogglingId(member.id);
    try {
      await updateStaffInD1({
        id: member.id,
        isActive: !member.isActive,
      });
      toast.success(
        member.isActive
          ? isAr
            ? 'تم تعطيل العضو'
            : 'Membre désactivé'
          : isAr
            ? 'تم إعادة تفعيل العضو'
            : 'Membre réactivé'
      );
      await loadStaff();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تحديث الحالة'
            : 'Impossible de modifier le statut'
      );
    } finally {
      setTogglingId(null);
    }
  };

  // Members roster summary & read-only search
  const rosterSummary = useMemo(() => {
    const total = members.length;
    const active = members.filter(
      (m) => m.computedStatus === 'active' || m.computedStatus === 'expiring'
    ).length;
    const expired = members.filter((m) => m.computedStatus === 'expired').length;
    const insured = members.filter(
      (m) => getInsuranceStatus(m.insurancePaidUntil).status !== 'expired'
    ).length;
    const insurancePct = total > 0 ? Math.round((insured / total) * 100) : 0;
    return { total, active, expired, insured, insurancePct };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const list = q
      ? members.filter((m) => {
          const sportName = getSportDisplayName(m.sportPlan, lang).toLowerCase();
          return (
            m.fullName.toLowerCase().includes(q) ||
            m.memberCode.toLowerCase().includes(q) ||
            sportName.includes(q)
          );
        })
      : members;
    return [...list].sort((a, b) => a.fullName.localeCompare(b.fullName, lang === 'ar' ? 'ar' : 'fr'));
  }, [members, memberQuery, lang]);

  return (
    <div className="space-y-3.5 w-full max-w-3xl mx-auto">
      {/* Two-pill segmented toggle */}
      <div
        role="tablist"
        aria-label={isAr ? 'الأشخاص' : 'Personnes'}
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'staff'}
          onClick={() => setSegment('staff')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-extrabold transition-colors cursor-pointer min-w-0',
            segment === 'staff'
              ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          )}
        >
          <UserCheck className="h-4 w-4 shrink-0" />
          <span className="truncate">{isAr ? 'الطاقم' : 'Équipe'}</span>
          <span
            className={cn(
              'font-num tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-black shrink-0',
              segment === 'staff'
                ? 'bg-black/15 text-[var(--accent-volt-ink)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
            )}
          >
            {staffTotals.count}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={segment === 'members'}
          onClick={() => setSegment('members')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-extrabold transition-colors cursor-pointer min-w-0',
            segment === 'members'
              ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-sm'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          )}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className="truncate">{isAr ? 'المشتركون' : 'Membres'}</span>
          <span
            className={cn(
              'font-num tabular-nums rounded-md px-1.5 py-0.5 text-[10px] font-black shrink-0',
              segment === 'members'
                ? 'bg-black/15 text-[var(--accent-volt-ink)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
            )}
          >
            {rosterSummary.total}
          </span>
        </button>
      </div>

      {segment === 'staff' ? (
        <div className="space-y-3">
          {/* Summary strip for payroll overview */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4">
            <div className="min-w-0 text-center">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'مجموع الرواتب' : 'Base totale'}
              </p>
              <p
                dir="ltr"
                className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--text-primary)] truncate"
              >
                {formatMAD(staffTotals.totalBase)}
              </p>
            </div>
            <div className="min-w-0 text-center border-x border-[var(--border-line)] px-1">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'المدفوع' : 'Versé'}
              </p>
              <p
                dir="ltr"
                className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--accent-emerald)] truncate"
              >
                {formatMAD(staffTotals.totalPaid)}
              </p>
            </div>
            <div className="min-w-0 text-center">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'المتبقي' : 'Reste'}
              </p>
              <p
                dir="ltr"
                className="mt-0.5 font-num tabular-nums text-[13px] font-black text-[var(--accent-amber)] truncate"
              >
                {formatMAD(staffTotals.totalRemaining)}
              </p>
            </div>
          </div>

          {/* Action bar: Add staff + inactive toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--text-muted)] truncate">
                {isAr
                  ? `ملخص الرواتب · ${monthLabel}`
                  : `Suivi salaires · ${monthLabel}`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {inactiveCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInactive((v) => !v)}
                  className={cn(
                    'rounded-xl border px-2.5 py-2 text-[11px] font-extrabold transition-colors cursor-pointer',
                    showInactive
                      ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)]/10 text-[var(--text-primary)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  )}
                >
                  {isAr ? `معطل (${inactiveCount})` : `Inactifs (${inactiveCount})`}
                </button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={openAddModal}
                className="h-9 gap-1.5 rounded-xl px-3 font-extrabold"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{isAr ? 'إضافة عضو' : 'Ajouter'}</span>
              </Button>
            </div>
          </div>

          {/* Staff cards list (zero tables, zero inner scroll box) */}
          {staffLoading ? (
            <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center text-sm font-semibold text-[var(--text-muted)]">
              {t.common.loading}
            </div>
          ) : staffError ? (
            <div className="rounded-2xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] p-4 text-center space-y-2">
              <p className="text-xs font-bold text-[var(--accent-rose)]">{staffError}</p>
              <Button type="button" variant="outline" size="sm" onClick={loadStaff}>
                {isAr ? 'إعادة المحاولة' : 'Réessayer'}
              </Button>
            </div>
          ) : sortedStaff.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--text-secondary)]">
                {isAr ? 'لا يوجد أعضاء في الطاقم حالياً' : 'Aucun membre dans l’équipe'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {isAr
                  ? 'أضف المسيّر أو المدربين لتحديد رواتبهم الشهرية.'
                  : 'Ajoutez le gérant ou les coachs pour définir leurs salaires.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedStaff.map((member) => {
                const isGerant = isGerantRoleLabel(member.role);
                const base = Math.max(0, Number(member.monthlySalary || 0));
                const paid = Math.max(0, Number(member.paidThisMonth || 0));
                const remaining = Math.max(0, Number(member.remainingToPay || 0));
                const pct = base > 0 ? Math.min(100, Math.round((paid / base) * 100)) : 0;

                return (
                  <article
                    key={member.id}
                    className={cn(
                      'rounded-2xl border bg-[var(--bg-surface)] p-4 space-y-3 transition-opacity',
                      member.isActive
                        ? isGerant
                          ? 'border-[var(--accent-volt)]/50'
                          : 'border-[var(--border-line)]'
                        : 'border-[var(--border-line)] opacity-65'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-[15px] font-black text-[var(--text-primary)] truncate">
                            {member.name}
                          </h3>
                          {!member.isActive && (
                            <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                              {isAr ? 'معطّل' : 'Inactif'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] truncate">
                          {isGerant && (
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-volt)]" />
                          )}
                          <span className="truncate">
                            {member.role || (isAr ? 'عضو طاقم' : 'Membre')}
                          </span>
                        </p>
                      </div>

                      <div className="text-end shrink-0">
                        <p className="text-[10px] font-bold text-[var(--text-muted)]">
                          {isAr ? 'الراتب الأساسي' : 'Salaire de base'}
                        </p>
                        <p
                          dir="ltr"
                          className="font-num tabular-nums text-[16px] font-black text-[var(--text-primary)]"
                        >
                          {formatMAD(base)}
                        </p>
                      </div>
                    </div>

                    {/* Read-only payroll progress summary */}
                    <div className="space-y-1.5 rounded-xl bg-[var(--bg-surface-2)]/65 p-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-[var(--accent-emerald)] font-num tabular-nums" dir="ltr">
                          {isAr ? 'المدفوع:' : 'Versé :'} {formatMAD(paid)}
                        </span>
                        <span
                          className={cn(
                            'font-num tabular-nums',
                            remaining > 0 ? 'text-[var(--accent-amber)]' : 'text-[var(--accent-emerald)]'
                          )}
                          dir="ltr"
                        >
                          {isAr ? 'المتبقي:' : 'Reste :'} {formatMAD(remaining)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-line)]">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-300',
                            remaining <= 0 && base > 0 ? 'bg-emerald-500' : 'bg-[var(--accent-volt)]'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Owner-only actions: edit salary/details + deactivate/reactivate */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(member)}
                        className="h-9 flex-1 gap-1.5 rounded-xl font-extrabold"
                      >
                        <Pencil className="h-3.5 w-3.5 shrink-0" />
                        <span>{isAr ? 'تعديل الراتب' : 'Modifier salaire'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={togglingId === member.id}
                        onClick={() => handleToggleActive(member)}
                        className={cn(
                          'h-9 gap-1 rounded-xl px-2.5 font-bold shrink-0',
                          member.isActive
                            ? 'text-[var(--text-muted)] hover:text-[var(--accent-rose)]'
                            : 'text-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-soft)]'
                        )}
                      >
                        {member.isActive ? (
                          <>
                            <UserMinus className="h-3.5 w-3.5 shrink-0" />
                            <span className="text-xs">{isAr ? 'تعطيل' : 'Désactiver'}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="text-xs">{isAr ? 'تفعيل' : 'Réactiver'}</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="px-1 text-[11px] font-semibold text-[var(--text-muted)] text-center">
            {isAr
              ? 'صرف التسبيقات والأجور اليومية يتم من واجهة المسيّر ويظهر هنا مباشرة.'
              : 'Les avances et paiements quotidiens sont enregistrés par le gérant et résumés ici.'}
          </p>
        </div>
      ) : (
        /* Read-only Members Directory */
        <div className="space-y-3">
          {/* Slim roster summary strip */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3">
            <div className="min-w-0 text-center">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'النشطون' : 'Actifs'}
              </p>
              <p className="mt-0.5 font-num tabular-nums text-[16px] font-black text-[var(--accent-emerald)]">
                {rosterSummary.active}
              </p>
            </div>
            <div className="min-w-0 text-center border-x border-[var(--border-line)] px-1">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'منتهي' : 'Expirés'}
              </p>
              <p className="mt-0.5 font-num tabular-nums text-[16px] font-black text-[var(--accent-rose)]">
                {rosterSummary.expired}
              </p>
            </div>
            <div className="min-w-0 text-center">
              <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                {isAr ? 'تغطية التأمين' : 'Assurance'}
              </p>
              <p className="mt-0.5 font-num tabular-nums text-[16px] font-black text-[var(--text-primary)]">
                {rosterSummary.insurancePct}%
              </p>
            </div>
          </div>

          {/* Search input — hardened against Android autofill overlay */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              type="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              name="owner-member-directory-search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder={
                isAr ? 'بحث بالاسم أو الرمز أو الرياضة...' : 'Rechercher par nom, code ou sport...'
              }
              className="h-11 rounded-2xl ps-10 pe-9 bg-[var(--bg-surface)] border-[var(--border-line)] text-sm"
            />
            {memberQuery && (
              <button
                type="button"
                onClick={() => setMemberQuery('')}
                className="absolute top-1/2 end-2.5 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label={isAr ? 'مسح البحث' : 'Effacer'}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Stacked read-only directory (zero nested scroll traps, zero action buttons) */}
          {filteredMembers.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center text-sm font-semibold text-[var(--text-muted)]">
              {isAr ? 'لا توجد نتائج مطابقة' : 'Aucun membre trouvé'}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] divide-y divide-[var(--border-line)] overflow-hidden">
              {filteredMembers.map((member) => {
                const expiryDate = member.latestPayment?.endDate
                  ? formatInsuranceDateSlash(member.latestPayment.endDate)
                  : null;
                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-1.5 px-4 py-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[14px] font-black text-[var(--text-primary)] truncate">
                          {member.fullName}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                          {getSportDisplayName(member.sportPlan, lang)}
                        </p>
                      </div>
                      <StatusText
                        status={member.computedStatus}
                        t={t}
                        pill
                        className="shrink-0 text-[10px] px-2 py-0.5"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        dir="ltr"
                        className="font-num tabular-nums text-[11px] font-bold text-[var(--text-muted)]"
                      >
                        {expiryDate
                          ? `${isAr ? 'ينتهي:' : 'Fin :'} ${expiryDate}`
                          : isAr
                            ? 'بدون اشتراك'
                            : 'Sans abonnement'}
                      </span>
                      <InsuranceBadge
                        insurancePaidUntil={member.insurancePaidUntil}
                        lang={lang}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Owner Add / Edit Staff Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">
              {editingStaff
                ? isAr
                  ? 'تعديل عضو الطاقم والراتب'
                  : 'Modifier le membre et le salaire'
                : isAr
                  ? 'إضافة عضو جديد للطاقم'
                  : 'Ajouter un membre à l’équipe'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'صلاحية إضافة الطاقم وتعديل الرواتب الأساسية خاصة بالمالك فقط.'
                : 'Seul le propriétaire peut ajouter du personnel ou modifier les salaires de base.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveStaff} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="owner-staff-name" className="text-xs font-extrabold">
                {isAr ? 'الاسم الكامل' : 'Nom complet'}
              </Label>
              <Input
                id="owner-staff-name"
                type="text"
                autoComplete="off"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder={isAr ? 'مثال: كريم بناني' : 'Ex : Karim Bennani'}
                className="h-11 rounded-xl"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="owner-staff-role" className="text-xs font-extrabold">
                {isAr ? 'الدور / المهمة' : 'Rôle / Poste'}
              </Label>
              <Input
                id="owner-staff-role"
                type="text"
                autoComplete="off"
                value={roleDraft}
                onChange={(e) => setRoleDraft(e.target.value)}
                placeholder={isAr ? 'مثال: مسيّر / مدرب' : 'Ex : Gérant / Coach'}
                className="h-11 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="owner-staff-salary" className="text-xs font-extrabold">
                {isAr ? 'الراتب الشهري الأساسي (درهم)' : 'Salaire mensuel de base (MAD)'}
              </Label>
              <Input
                id="owner-staff-salary"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                dir="ltr"
                value={salaryDraft}
                onChange={(e) => setSalaryDraft(e.target.value)}
                placeholder="3000"
                className="h-11 rounded-xl font-num tabular-nums font-bold"
                required
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="rounded-xl"
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button type="submit" disabled={saving} className="rounded-xl font-extrabold">
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Enregistrement...'
                  : editingStaff
                    ? isAr
                      ? 'حفظ التغييرات'
                      : 'Enregistrer'
                    : isAr
                      ? 'إضافة العضو'
                      : 'Ajouter'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
