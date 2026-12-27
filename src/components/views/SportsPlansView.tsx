import React, { useState } from 'react';
import {
  Database,
  Dumbbell,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AgeGroup,
  BadgeColor,
  CloudSyncMeta,
  CloudSyncStatus,
  Language,
  LocalAuthConfig,
  SportPlan,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  BADGE_COLORS,
  BADGE_COLOR_STYLES,
  DURATION_ORDER,
  formatMAD,
  getPriceForDuration,
} from '@/lib/business-logic';
import { DEFAULT_SPORTS_PLANS, db, seedDemoData } from '@/lib/db';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/select-native';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AgeBadge } from '@/components/shared/StatusText';
import { PinSecurityCard } from '@/components/settings/PinSecurityCard';
import { CloudSyncSettingsCard } from '@/components/shared/CloudSyncBadge';

interface SportsPlansViewProps {
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
  authConfig?: LocalAuthConfig | null;
  onAuthConfigChange?: (config: LocalAuthConfig) => void;
  onOpenPinSetup?: () => void;
  onLockNow?: () => void;
  cloudSyncMeta?: CloudSyncMeta;
  cloudSyncStatus?: CloudSyncStatus;
  cloudPendingCount?: number;
  cloudCloseoutsCount?: number;
  cloudTransactionsCount?: number;
  onSyncNow?: () => void;
}

const TOP_BORDER_BY_COLOR: Record<BadgeColor, string> = {
  emerald: 'border-t-[var(--accent-volt)]',
  teal: 'border-t-[var(--accent-cyan)]',
  indigo: 'border-t-[var(--accent-rose)]',
  violet: 'border-t-[var(--accent-volt)]',
  amber: 'border-t-[var(--accent-cyan)]',
  rose: 'border-t-[var(--accent-rose)]',
  sky: 'border-t-[var(--accent-cyan)]',
};

const EMPTY_FORM: Omit<SportPlan, 'id'> = {
  nameAr: '',
  nameFr: '',
  category: 'adults',
  dayPassPriceMAD: 20,
  monthlyPriceMAD: 150,
  quarterlyPriceMAD: 400,
  semiannualPriceMAD: 750,
  annualPriceMAD: 1400,
  colorBadge: 'indigo',
  isActive: true,
};

export const SportsPlansView: React.FC<SportsPlansViewProps> = ({
  sportsPlans,
  lang,
  t,
  authConfig = null,
  onAuthConfigChange,
  onOpenPinSetup,
  onLockNow,
  cloudSyncMeta,
  cloudSyncStatus = 'offline',
  cloudPendingCount = 0,
  cloudCloseoutsCount = 0,
  cloudTransactionsCount = 0,
  onSyncNow,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SportPlan | null>(null);
  const [form, setForm] = useState<Omit<SportPlan, 'id'>>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<SportPlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const handleLoadDemoData = async () => {
    setLoadingDemo(true);
    try {
      await seedDemoData();
      setDemoConfirmOpen(false);
      toast.success(t.payments.loadDemoSuccessToast);
    } finally {
      setLoadingDemo(false);
    }
  };

  const openAdd = () => {
    setEditingPlan(null);
    setForm({ ...EMPTY_FORM });
    setModalOpen(true);
  };

  const openEdit = (plan: SportPlan) => {
    setEditingPlan(plan);
    setForm({
      nameAr: plan.nameAr,
      nameFr: plan.nameFr,
      category: plan.category,
      dayPassPriceMAD: plan.dayPassPriceMAD,
      monthlyPriceMAD: plan.monthlyPriceMAD,
      quarterlyPriceMAD: plan.quarterlyPriceMAD,
      semiannualPriceMAD: plan.semiannualPriceMAD,
      annualPriceMAD: plan.annualPriceMAD,
      colorBadge: plan.colorBadge,
      isActive: plan.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nameAr.trim() || !form.nameFr.trim()) return;
    setSaving(true);
    try {
      const cleaned: Omit<SportPlan, 'id'> = {
        ...form,
        nameAr: form.nameAr.trim(),
        nameFr: form.nameFr.trim(),
        dayPassPriceMAD: Math.max(0, Number(form.dayPassPriceMAD) || 0),
        monthlyPriceMAD: Math.max(0, Number(form.monthlyPriceMAD) || 0),
        quarterlyPriceMAD: Math.max(0, Number(form.quarterlyPriceMAD) || 0),
        semiannualPriceMAD: Math.max(0, Number(form.semiannualPriceMAD) || 0),
        annualPriceMAD: Math.max(0, Number(form.annualPriceMAD) || 0),
      };

      if (editingPlan?.id) {
        await db.sportsPlans.update(editingPlan.id, cleaned);
        toast.success(t.settings.savedToast);
      } else {
        await db.sportsPlans.add(cleaned);
        toast.success(t.settings.createdToast);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: SportPlan) => {
    if (!plan.id) return;
    await db.sportsPlans.update(plan.id, { isActive: !plan.isActive });
    toast.success(t.settings.savedToast);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    if (sportsPlans.length <= 1) {
      toast.warning(t.settings.cannotDeleteLast);
      setDeleteTarget(null);
      return;
    }
    await db.sportsPlans.delete(deleteTarget.id);
    toast.success(t.settings.deletedToast);
    setDeleteTarget(null);
  };

  const handleRestoreDefaults = async () => {
    await db.sportsPlans.bulkAdd(DEFAULT_SPORTS_PLANS);
    toast.success(t.settings.restoreDefaultsToast);
  };

  const priceFields: Array<{
    key: keyof Pick<
      SportPlan,
      | 'dayPassPriceMAD'
      | 'monthlyPriceMAD'
      | 'quarterlyPriceMAD'
      | 'semiannualPriceMAD'
      | 'annualPriceMAD'
    >;
    label: string;
  }> = [
    { key: 'dayPassPriceMAD', label: t.plans.day_pass },
    { key: 'monthlyPriceMAD', label: t.plans.monthly },
    { key: 'quarterlyPriceMAD', label: t.plans.quarterly },
    { key: 'semiannualPriceMAD', label: t.plans.semiannual },
    { key: 'annualPriceMAD', label: t.plans.annual },
  ];

  return (
    <div className="space-y-6">
      {/* Owner-Only Local Security & PIN Management */}
      {onAuthConfigChange && onOpenPinSetup && onLockNow && (
        <PinSecurityCard
          authConfig={authConfig}
          lang={lang}
          t={t}
          onConfigChange={onAuthConfigChange}
          onOpenPinSetup={onOpenPinSetup}
          onLockNow={onLockNow}
        />
      )}

      {/* Cloudflare D1 Cloud Sync Card */}
      {cloudSyncMeta && onSyncNow && (
        <CloudSyncSettingsCard
          meta={cloudSyncMeta}
          status={cloudSyncStatus}
          pendingCount={cloudPendingCount}
          closeoutsCount={cloudCloseoutsCount}
          transactionsCount={cloudTransactionsCount}
          lang={lang}
          t={t}
          onSyncNow={onSyncNow}
        />
      )}

      {/* Manual-Only Demo Data Loader Card */}
      <Card className="border-[var(--border-line)]">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]">
              <Database className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                {t.payments.demoSectionTitle}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                {t.payments.demoSectionBody}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDemoConfirmOpen(true)}
            className="shrink-0 h-10 rounded-xl border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50 text-[var(--accent-amber)] hover:bg-[var(--accent-amber-soft)] font-extrabold"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t.payments.loadDemoBtn}</span>
          </Button>
        </CardContent>
      </Card>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <span className="font-num tabular-nums font-extrabold text-[var(--accent-volt)] text-base">
            {sportsPlans.length}
          </span>
          <span className="font-bold">{t.settings.title}</span>
        </div>

        <div className="flex items-center gap-2">
          {sportsPlans.length === 0 && (
            <Button variant="outline" onClick={handleRestoreDefaults}>
              <RotateCcw className="h-4 w-4" />
              <span>{t.settings.restoreDefaultsBtn}</span>
            </Button>
          )}
          <Button size="lg" onClick={openAdd}>
            <Plus className="h-4.5 w-4.5" />
            <span>{t.settings.addSportBtn}</span>
          </Button>
        </div>
      </div>

      {/* Cards Grid */}
      {sportsPlans.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3.5">
          <Dumbbell className="h-11 w-11 text-[var(--text-muted)] opacity-50" />
          <p className="text-base font-bold text-[var(--text-secondary)]">
            {t.settings.emptyTitle}
          </p>
          <Button onClick={handleRestoreDefaults}>
            <RotateCcw className="h-4 w-4" />
            <span>{t.settings.restoreDefaultsBtn}</span>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sportsPlans.map((plan) => {
            const palette = BADGE_COLOR_STYLES[plan.colorBadge] ?? BADGE_COLOR_STYLES.emerald;
            const topBorder =
              TOP_BORDER_BY_COLOR[plan.colorBadge] ?? 'border-t-[var(--accent-volt)]';
            return (
              <Card
                key={plan.id}
                className={`border-t-[3px] ${topBorder} overflow-hidden hover:border-[var(--border-strong)] transition-all ${
                  !plan.isActive ? 'opacity-60' : ''
                }`}
              >
                <CardContent className="p-5 space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${palette.bg} ${palette.text} ${palette.border}`}
                      >
                        <Dumbbell className="h-5.5 w-5.5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                          {lang === 'ar' ? plan.nameAr : plan.nameFr}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          {lang === 'ar' ? plan.nameFr : plan.nameAr}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <AgeBadge ageGroup={plan.category} t={t} />
                          <button
                            type="button"
                            onClick={() => handleToggleActive(plan)}
                            className={`rounded-md border px-2.5 py-0.5 text-xs font-bold cursor-pointer transition-colors ${
                              plan.isActive
                                ? 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-strong)]'
                            }`}
                          >
                            {plan.isActive ? t.common.active : t.common.inactive}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(plan)}
                        title={t.common.edit}
                        aria-label={t.common.edit}
                      >
                        <Pencil className="h-4.5 w-4.5 text-[var(--accent-cyan)]" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(plan)}
                        title={t.common.delete}
                        aria-label={t.common.delete}
                        className="hover:bg-[var(--accent-rose-soft)]"
                      >
                        <Trash2 className="h-4.5 w-4.5 text-[var(--accent-rose)]" />
                      </Button>
                    </div>
                  </div>

                  {/* 5-Duration Price Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-3 border-t border-[var(--border-line)]">
                    {DURATION_ORDER.map((dur) => (
                      <div
                        key={dur}
                        className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-2.5 py-2.5 text-center"
                      >
                        <p className="text-xs font-semibold text-[var(--text-muted)] truncate">
                          {t.plans[dur].split('(')[0].trim()}
                        </p>
                        <p className="font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)] mt-1 whitespace-nowrap">
                          {formatMAD(getPriceForDuration(plan, dur)).replace(' MAD', '')}
                          <span className="text-[10px] font-bold text-[var(--text-muted)] ms-0.5">
                            {lang === 'ar' ? 'د' : 'DH'}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Sport Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="no-print max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? t.settings.editSportTitle : t.settings.addSportTitle}
            </DialogTitle>
            <DialogDescription>{t.settings.subtitle}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sport-name-ar">{t.settings.nameArLabel} *</Label>
                <Input
                  id="sport-name-ar"
                  value={form.nameAr}
                  onChange={(e) => setForm((f) => ({ ...f, nameAr: e.target.value }))}
                  placeholder="مثال: التايكواندو - صغار"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sport-name-fr">{t.settings.nameFrLabel} *</Label>
                <Input
                  id="sport-name-fr"
                  dir="ltr"
                  value={form.nameFr}
                  onChange={(e) => setForm((f) => ({ ...f, nameFr: e.target.value }))}
                  placeholder="Ex: Taekwondo - Enfants"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sport-category">{t.settings.categoryLabel}</Label>
                <NativeSelect
                  id="sport-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as AgeGroup }))
                  }
                >
                  <option value="adults">{t.ageGroups.adults}</option>
                  <option value="kids">{t.ageGroups.kids}</option>
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label>{t.settings.colorLabel}</Label>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {BADGE_COLORS.map((color) => {
                    const style = BADGE_COLOR_STYLES[color];
                    const selected = form.colorBadge === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, colorBadge: color }))}
                        className={`h-8 w-8 rounded-full transition-transform cursor-pointer ${style.dot} ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--accent-volt)] scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        aria-label={color}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-line)] space-y-2.5">
              <h4 className="text-sm font-extrabold text-[var(--text-primary)]">
                {t.settings.pricesHeading}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {priceFields.map(({ key, label }) => (
                  <div key={key} className="space-y-1">
                    <Label htmlFor={`field-${key}`} className="text-xs">
                      {label}
                    </Label>
                    <Input
                      id={`field-${key}`}
                      type="number"
                      min="0"
                      step="1"
                      dir="ltr"
                      className="font-num tabular-nums text-start h-10"
                      value={form[key]}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          [key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-bold text-[var(--text-secondary)] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="h-4.5 w-4.5 rounded accent-[var(--accent-volt)]"
              />
              <span>{t.settings.isActiveLabel}</span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" disabled={saving}>
                {t.common.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.settings.deleteConfirmTitle}</DialogTitle>
            <DialogDescription>
              {deleteTarget && (lang === 'ar' ? deleteTarget.nameAr : deleteTarget.nameFr)} —{' '}
              {t.settings.deleteConfirmBody}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>
              {t.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Confirm Load Demo Data */}
      <Dialog open={demoConfirmOpen} onOpenChange={setDemoConfirmOpen}>
        <DialogContent className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.payments.loadDemoBtn}</DialogTitle>
            <DialogDescription>{t.payments.demoSectionBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDemoConfirmOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button onClick={handleLoadDemoData} disabled={loadingDemo}>
              <RotateCcw className="h-4 w-4" />
              <span>{loadingDemo ? t.common.loading : t.payments.loadDemoBtn}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
