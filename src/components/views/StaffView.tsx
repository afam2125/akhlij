import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Lock,
  RefreshCw,
  RotateCcw,
  UserCog,
  UserMinus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Language, StaffMember } from '@/types/gym';
import { formatMAD, todayISO } from '@/lib/business-logic';
import {
  createStaffInD1,
  fetchStaffFromD1,
  updateStaffInD1,
} from '@/lib/d1-api';
import { Card, CardContent } from '@/components/ui/card';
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

interface StaffViewProps {
  lang: Language;
  /** Owner-only: add staff, edit salaries/names/roles, activate/deactivate. */
  canManageStaff?: boolean;
  /** Gérant-only: open Expense drawer pre-filled with this staff member. */
  canRecordPayout?: boolean;
  /** Change when transactions change externally to refresh paid totals. */
  refreshKey?: number | string | null;
  onRecordPayout?: (member: StaffMember) => void;
}

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return todayISO().slice(0, 7);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthStr: string, lang: Language): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return monthStr;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-MA' : 'fr-FR', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(y, m - 1, 1));
  } catch {
    return monthStr;
  }
}

export const StaffView: React.FC<StaffViewProps> = ({
  lang,
  canManageStaff = false,
  canRecordPayout = false,
  refreshKey,
  onRecordPayout,
}) => {
  const showActionsColumn = canManageStaff || (canRecordPayout && Boolean(onRecordPayout));
  const isAr = lang === 'ar';
  const [month, setMonth] = useState<string>(() => todayISO().slice(0, 7));
  const [showInactive, setShowInactive] = useState<boolean>(false);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [monthlySalary, setMonthlySalary] = useState('');
  const [saving, setSaving] = useState(false);

  const [deactivateTarget, setDeactivateTarget] = useState<StaffMember | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const loadStaff = useCallback(
    async (targetMonth: string, includeInactive: boolean) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchStaffFromD1(targetMonth, { includeInactive });
        setStaffList(res.staff);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذر تحميل لائحة الطاقم'
              : 'Impossible de charger l’équipe'
        );
      } finally {
        setLoading(false);
      }
    },
    [isAr]
  );

  useEffect(() => {
    void loadStaff(month, showInactive);
  }, [month, showInactive, refreshKey, loadStaff]);

  const activeStaff = useMemo(
    () => staffList.filter((st) => st.isActive),
    [staffList]
  );

  const summary = useMemo(() => {
    const totalMonthly = activeStaff.reduce(
      (s, st) => s + Number(st.monthlySalary || 0),
      0
    );
    const totalPaid = activeStaff.reduce(
      (s, st) => s + Number(st.paidThisMonth || 0),
      0
    );
    const totalRemaining = activeStaff.reduce(
      (s, st) => s + Number(st.remainingToPay || 0),
      0
    );
    return {
      activeCount: activeStaff.length,
      totalMonthly,
      totalPaid,
      totalRemaining,
    };
  }, [activeStaff]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setRole('');
    setMonthlySalary('');
    setModalOpen(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditing(member);
    setName(member.name);
    setRole(member.role);
    setMonthlySalary(String(member.monthlySalary));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedSalary = Number(monthlySalary);
    if (!trimmedName) {
      toast.error(isAr ? 'المرجو إدخال الاسم' : 'Veuillez saisir le nom');
      return;
    }
    if (!Number.isFinite(parsedSalary) || parsedSalary < 0) {
      toast.error(isAr ? 'الراتب الشهري غير صالح' : 'Salaire mensuel invalide');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateStaffInD1({
          id: editing.id,
          name: trimmedName,
          role: role.trim(),
          monthlySalary: parsedSalary,
        });
        toast.success(
          isAr ? 'تم تحديث بيانات الموظف' : 'Membre de l’équipe mis à jour'
        );
      } else {
        await createStaffInD1({
          name: trimmedName,
          role: role.trim(),
          monthlySalary: parsedSalary,
        });
        toast.success(
          isAr ? 'تمت إضافة عضو الطاقم' : 'Membre de l’équipe ajouté'
        );
      }
      setModalOpen(false);
      await loadStaff(month, showInactive);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر الحفظ'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await updateStaffInD1({ id: deactivateTarget.id, isActive: false });
      toast.success(
        isAr
          ? 'تم إيقاف عضو الطاقم مع الاحتفاظ بسجل الرواتب'
          : 'Membre désactivé (historique conservé)'
      );
      setDeactivateTarget(null);
      await loadStaff(month, showInactive);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر التحديث'
            : 'Erreur de mise à jour'
      );
    } finally {
      setDeactivating(false);
    }
  };

  const handleReactivate = async (member: StaffMember) => {
    try {
      await updateStaffInD1({ id: member.id, isActive: true });
      toast.success(
        isAr ? 'تمت إعادة تفعيل عضو الطاقم' : 'Membre réactivé'
      );
      await loadStaff(month, showInactive);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر التحديث'
            : 'Erreur de mise à jour'
      );
    }
  };

  const PrevIcon = isAr ? ChevronRight : ChevronLeft;
  const NextIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Month Selector + Inactive Toggle + Add Staff */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label={isAr ? 'الشهر السابق' : 'Mois précédent'}
            >
              <PrevIcon className="h-4 w-4" />
            </button>
            <Input
              type="month"
              dir="ltr"
              value={month}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value);
              }}
              className="h-8 w-[142px] border-0 bg-transparent px-2 text-center font-num tabular-nums text-sm font-extrabold shadow-none focus-visible:ring-0"
              aria-label={isAr ? 'الشهر' : 'Mois'}
            />
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label={isAr ? 'الشهر التالي' : 'Mois suivant'}
            >
              <NextIcon className="h-4 w-4" />
            </button>
          </div>

          <span className="hidden sm:inline-block text-sm font-bold text-[var(--text-muted)] px-1">
            {formatMonthHeading(month, lang)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowInactive((prev) => !prev)}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
              showInactive
                ? 'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            )}
          >
            <span>
              {showInactive
                ? isAr
                  ? 'إخفاء الموقوفين'
                  : 'Masquer inactifs'
                : isAr
                  ? 'عرض الموقوفين'
                  : 'Afficher inactifs'}
            </span>
          </button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-10 w-10 rounded-xl"
            onClick={() => void loadStaff(month, showInactive)}
            disabled={loading}
            title={isAr ? 'تحديث' : 'Actualiser'}
            aria-label={isAr ? 'تحديث' : 'Actualiser'}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>

          {canManageStaff && (
            <Button
              type="button"
              size="sm"
              className="h-10 px-4 rounded-xl font-extrabold"
              onClick={openAdd}
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة فرد' : 'Ajouter'}</span>
            </Button>
          )}
        </div>
      </div>

      {!canManageStaff && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/50 px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--accent-cyan)]"
        >
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {isAr
              ? 'تعديل الرواتب وإضافة الطاقم متاح للمالك فقط'
              : 'La modification des salaires et l’ajout du personnel sont réservés au propriétaire'}
          </span>
        </div>
      )}

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-bold text-[var(--text-muted)]">
              {isAr ? 'الطاقم النشط' : 'Équipe active'}
            </p>
            <p className="font-num tabular-nums text-2xl font-extrabold text-[var(--text-primary)]">
              {summary.activeCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-bold text-[var(--text-muted)]">
              {isAr ? 'مجموع الرواتب الشهرية' : 'Masse salariale mensuelle'}
            </p>
            <p
              className="font-num tabular-nums text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]"
              dir="ltr"
            >
              {formatMAD(summary.totalMonthly)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/30">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs font-bold text-[var(--accent-cyan)]">
              {isAr ? 'المدفوع / التسبيقات' : 'Payé / Avances'}
            </p>
            <p
              className="font-num tabular-nums text-xl sm:text-2xl font-extrabold text-[var(--accent-cyan)]"
              dir="ltr"
            >
              {formatMAD(summary.totalPaid)}
            </p>
          </CardContent>
        </Card>

        <Card
          className={cn(
            summary.totalRemaining > 0
              ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/30'
              : 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/30'
          )}
        >
          <CardContent className="p-4 space-y-1">
            <p
              className={cn(
                'text-xs font-bold',
                summary.totalRemaining > 0
                  ? 'text-[var(--accent-amber)]'
                  : 'text-[var(--accent-emerald)]'
              )}
            >
              {isAr ? 'المتبقي للأداء' : 'Reste à payer'}
            </p>
            <p
              className={cn(
                'font-num tabular-nums text-xl sm:text-2xl font-extrabold',
                summary.totalRemaining > 0
                  ? 'text-[var(--accent-amber)]'
                  : 'text-[var(--accent-emerald)]'
              )}
              dir="ltr"
            >
              {formatMAD(summary.totalRemaining)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Staff Table / Mobile Cards */}
      {error ? (
        <Card className="p-6 text-center space-y-2.5 border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/30">
          <p className="text-sm font-bold text-[var(--accent-rose)]">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadStaff(month, showInactive)}
          >
            {isAr ? 'إعادة المحاولة' : 'Réessayer'}
          </Button>
        </Card>
      ) : loading && staffList.length === 0 ? (
        <Card className="p-10 text-center text-sm font-semibold text-[var(--text-muted)]">
          {isAr ? 'جاري التحميل...' : 'Chargement...'}
        </Card>
      ) : staffList.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-14 px-6 text-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--accent-cyan)]">
            <Users className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              {isAr
                ? 'لا يوجد موظفون مسجلون حالياً'
                : 'Aucun membre de l’équipe enregistré'}
            </h3>
            <p className="text-sm text-[var(--text-muted)] max-w-sm">
              {isAr
                ? 'أضف المدربين أو موظفي الاستقبال لتتبع الرواتب الشهرية والتسبيقات المرتبطة مباشرة بالمصاريف.'
                : 'Ajoutez vos coachs ou réceptionnistes pour suivre les salaires et avances liés aux dépenses.'}
            </p>
          </div>
          {canManageStaff && (
            <Button type="button" size="sm" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة أول موظف / مدرب' : 'Ajouter un membre'}</span>
            </Button>
          )}
        </Card>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {staffList.map((member) => {
              const pct =
                member.monthlySalary > 0
                  ? Math.min(
                      100,
                      Math.round((member.paidThisMonth / member.monthlySalary) * 100)
                    )
                  : 0;
              const settled = member.monthlySalary > 0 && member.remainingToPay <= 0;
              return (
                <Card
                  key={`sm-${String(member.id)}`}
                  className={cn(!member.isActive && 'opacity-70')}
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-[var(--text-primary)] truncate">
                            {member.name}
                          </h3>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
                              member.isActive
                                ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                member.isActive
                                  ? 'bg-[var(--accent-emerald)]'
                                  : 'bg-[var(--text-muted)]'
                              )}
                            />
                            {member.isActive
                              ? isAr
                                ? 'نشط'
                                : 'Actif'
                              : isAr
                                ? 'موقوف'
                                : 'Inactif'}
                          </span>
                        </div>
                        {member.role && (
                          <p className="text-xs font-semibold text-[var(--text-muted)]">
                            {member.role}
                          </p>
                        )}
                      </div>

                      {canManageStaff && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => openEdit(member)}
                            title={isAr ? 'تعديل' : 'Modifier'}
                            aria-label={isAr ? 'تعديل' : 'Modifier'}
                          >
                            <Pencil className="h-4 w-4 text-[var(--accent-cyan)]" />
                          </Button>
                          {member.isActive ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 hover:bg-[var(--accent-rose-soft)]"
                              onClick={() => setDeactivateTarget(member)}
                              title={isAr ? 'إيقاف' : 'Désactiver'}
                              aria-label={isAr ? 'إيقاف' : 'Désactiver'}
                            >
                              <UserMinus className="h-4 w-4 text-[var(--accent-rose)]" />
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 hover:bg-[var(--accent-emerald-soft)]"
                              onClick={() => void handleReactivate(member)}
                              title={isAr ? 'إعادة التفعيل' : 'Réactiver'}
                              aria-label={isAr ? 'إعادة التفعيل' : 'Réactiver'}
                            >
                              <RotateCcw className="h-4 w-4 text-[var(--accent-emerald)]" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-line)]">
                      <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-2 text-center">
                        <p className="text-[10px] font-bold text-[var(--text-muted)]">
                          {isAr ? 'الراتب' : 'Salaire'}
                        </p>
                        <p
                          className="font-num tabular-nums text-xs font-extrabold text-[var(--text-primary)] mt-0.5"
                          dir="ltr"
                        >
                          {formatMAD(member.monthlySalary).replace(' MAD', '')}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--accent-cyan-soft)]/70 px-2.5 py-2 text-center">
                        <p className="text-[10px] font-bold text-[var(--accent-cyan)]">
                          {isAr ? 'المدفوع' : 'Payé'}
                        </p>
                        <p
                          className="font-num tabular-nums text-xs font-extrabold text-[var(--accent-cyan)] mt-0.5"
                          dir="ltr"
                        >
                          {formatMAD(member.paidThisMonth).replace(' MAD', '')}
                        </p>
                      </div>
                      <div
                        className={cn(
                          'rounded-lg px-2.5 py-2 text-center',
                          settled
                            ? 'bg-[var(--accent-emerald-soft)]/70'
                            : 'bg-[var(--accent-amber-soft)]/70'
                        )}
                      >
                        <p
                          className={cn(
                            'text-[10px] font-bold',
                            settled
                              ? 'text-[var(--accent-emerald)]'
                              : 'text-[var(--accent-amber)]'
                          )}
                        >
                          {isAr ? 'المتبقي' : 'Reste'}
                        </p>
                        <p
                          className={cn(
                            'font-num tabular-nums text-xs font-extrabold mt-0.5',
                            settled
                              ? 'text-[var(--accent-emerald)]'
                              : 'text-[var(--accent-amber)]'
                          )}
                          dir="ltr"
                        >
                          {formatMAD(member.remainingToPay).replace(' MAD', '')}
                        </p>
                      </div>
                    </div>

                    {member.monthlySalary > 0 && (
                      <div className="space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              settled
                                ? 'bg-[var(--accent-emerald)]'
                                : 'bg-[var(--accent-cyan)]'
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {canRecordPayout && member.isActive && onRecordPayout && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onRecordPayout(member)}
                        className="w-full h-10 rounded-xl border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/60 text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan-soft)] font-extrabold"
                      >
                        <Banknote className="h-4 w-4" />
                        <span>
                          {isAr
                            ? 'تسجيل راتب / تسبيق'
                            : 'Enreg. salaire / avance'}
                        </span>
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-line)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <tr>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'الاسم' : 'Nom'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'المهمة' : 'Rôle'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'الراتب الشهري' : 'Salaire mensuel'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'المدفوع / التسبيقات' : 'Payé / Avances'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'المتبقي للأداء' : 'Reste à payer'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold">
                      {isAr ? 'الحالة' : 'Statut'}
                    </th>
                    {showActionsColumn && (
                      <th className="py-3.5 px-4 text-end font-bold">
                        {isAr ? 'إجراءات' : 'Actions'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {staffList.map((member) => {
                    const pct =
                      member.monthlySalary > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (member.paidThisMonth / member.monthlySalary) * 100
                            )
                          )
                        : 0;
                    const settled =
                      member.monthlySalary > 0 && member.remainingToPay <= 0;
                    return (
                      <tr
                        key={String(member.id)}
                        className={cn(
                          'hover:bg-[var(--bg-surface-hover)]/75 transition-colors',
                          !member.isActive && 'opacity-65'
                        )}
                      >
                        <td className="py-3.5 px-4 font-extrabold text-[var(--text-primary)] whitespace-nowrap">
                          {member.name}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-secondary)] whitespace-nowrap">
                          {member.role || '—'}
                        </td>
                        <td
                          className="py-3.5 px-4 font-num tabular-nums font-extrabold text-[var(--text-primary)] whitespace-nowrap"
                          dir="ltr"
                        >
                          <span className="block text-start">
                            {formatMAD(member.monthlySalary)}
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-4 font-num tabular-nums font-extrabold text-[var(--accent-cyan)] whitespace-nowrap"
                          dir="ltr"
                        >
                          <span className="block text-start">
                            {formatMAD(member.paidThisMonth)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-1 min-w-[120px]">
                            <span
                              className={cn(
                                'font-num tabular-nums font-extrabold block text-start',
                                settled
                                  ? 'text-[var(--accent-emerald)]'
                                  : 'text-[var(--accent-amber)]'
                              )}
                              dir="ltr"
                            >
                              {formatMAD(member.remainingToPay)}
                            </span>
                            {member.monthlySalary > 0 && (
                              <div className="h-1.5 w-full max-w-[110px] overflow-hidden rounded-full bg-[var(--bg-surface-2)]">
                                <div
                                  className={cn(
                                    'h-full rounded-full transition-all duration-300',
                                    settled
                                      ? 'bg-[var(--accent-emerald)]'
                                      : 'bg-[var(--accent-cyan)]'
                                  )}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                              member.isActive
                                ? 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                member.isActive
                                  ? 'bg-[var(--accent-emerald)]'
                                  : 'bg-[var(--text-muted)]'
                              )}
                            />
                            {member.isActive
                              ? isAr
                                ? 'نشط'
                                : 'Actif'
                              : isAr
                                ? 'موقوف'
                                : 'Inactif'}
                          </span>
                        </td>
                        {showActionsColumn && (
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {canRecordPayout && member.isActive && onRecordPayout && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => onRecordPayout(member)}
                                  className="h-9 px-3 rounded-xl border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/60 text-xs font-extrabold text-[var(--accent-cyan)] hover:bg-[var(--accent-cyan-soft)]"
                                >
                                  <Banknote className="h-3.5 w-3.5" />
                                  <span>
                                    {isAr
                                      ? 'تسجيل راتب / تسبيق'
                                      : 'Salaire / Avance'}
                                  </span>
                                </Button>
                              )}
                              {canManageStaff && (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9"
                                    onClick={() => openEdit(member)}
                                    title={isAr ? 'تعديل' : 'Modifier'}
                                    aria-label={isAr ? 'تعديل' : 'Modifier'}
                                  >
                                    <Pencil className="h-4 w-4 text-[var(--accent-cyan)]" />
                                  </Button>
                                  {member.isActive ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-9 w-9 hover:bg-[var(--accent-rose-soft)]"
                                      onClick={() => setDeactivateTarget(member)}
                                      title={isAr ? 'إيقاف' : 'Désactiver'}
                                      aria-label={isAr ? 'إيقاف' : 'Désactiver'}
                                    >
                                      <UserMinus className="h-4 w-4 text-[var(--accent-rose)]" />
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-9 w-9 hover:bg-[var(--accent-emerald-soft)]"
                                      onClick={() => void handleReactivate(member)}
                                      title={isAr ? 'إعادة التفعيل' : 'Réactiver'}
                                      aria-label={isAr ? 'إعادة التفعيل' : 'Réactiver'}
                                    >
                                      <RotateCcw className="h-4 w-4 text-[var(--accent-emerald)]" />
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Add / Edit Staff Modal (Owner only) */}
      {canManageStaff && (
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent dir={isAr ? 'rtl' : 'ltr'} className="no-print max-w-md">
          <DialogHeader>
            <DialogTitle className="inline-flex items-center gap-2">
              <UserCog className="h-5 w-5 text-[var(--accent-cyan)]" />
              <span>
                {editing
                  ? isAr
                    ? 'تعديل بيانات الموظف'
                    : 'Modifier le membre'
                  : isAr
                    ? 'إضافة موظف / مدرب'
                    : 'Ajouter un membre de l’équipe'}
              </span>
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيظهر هذا الاسم في قائمة المصاريف عند اختيار راتب أو تسبيق.'
                : 'Ce nom apparaîtra dans le formulaire des dépenses (Salaire / Avance).'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="staff-page-name">
                {isAr ? 'الاسم الكامل' : 'Nom complet'} *
              </Label>
              <Input
                id="staff-page-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: أحمد بنعلي' : 'Ex : Ahmed Benali'}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-page-role">
                {isAr ? 'المهمة / المنصب' : 'Rôle / Poste'}
              </Label>
              <Input
                id="staff-page-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: مدرب، استقبال، تنظيف'
                    : 'Ex : Coach, Accueil, Ménage'
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-page-salary">
                {isAr ? 'الراتب الشهري (DH)' : 'Salaire mensuel (DH)'} *
              </Label>
              <Input
                id="staff-page-salary"
                type="number"
                min="0"
                step="any"
                dir="ltr"
                className="font-num tabular-nums text-start font-extrabold"
                value={monthlySalary}
                onChange={(e) => setMonthlySalary(e.target.value)}
                placeholder="0"
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button type="submit" disabled={saving}>
                {isAr ? 'حفظ' : 'Enregistrer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      )}

      {/* Soft-deactivate Confirmation (Owner only) */}
      {canManageStaff && (
      <Dialog
        open={!!deactivateTarget}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
      >
        <DialogContent dir={isAr ? 'rtl' : 'ltr'} className="no-print max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {isAr ? 'إيقاف عضو الطاقم' : 'Désactiver ce membre'}
            </DialogTitle>
            <DialogDescription>
              {deactivateTarget?.name} —{' '}
              {isAr
                ? 'سيتم إخفاؤه من القائمة النشطة مع الاحتفاظ بجميع الرواتب والتسبيقات السابقة.'
                : 'Il sera retiré de la liste active tout en conservant l’historique des paiements.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeactivateTarget(null)}
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDeactivate}
              disabled={deactivating}
            >
              {isAr ? 'إيقاف' : 'Désactiver'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      )}
    </div>
  );
};
