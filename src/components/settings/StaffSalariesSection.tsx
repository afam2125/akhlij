import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, UserMinus, Users } from 'lucide-react';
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

interface StaffSalariesSectionProps {
  lang: Language;
  readOnly?: boolean;
  /** Increment or change when transactions change externally to refresh paid totals. */
  refreshKey?: number | string | null;
}

export const StaffSalariesSection: React.FC<StaffSalariesSectionProps> = ({
  lang,
  readOnly = false,
  refreshKey,
}) => {
  const isAr = lang === 'ar';
  const [month, setMonth] = useState<string>(() => todayISO().slice(0, 7));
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

  const loadStaff = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStaffFromD1(targetMonth);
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
  }, [isAr]);

  useEffect(() => {
    void loadStaff(month);
  }, [month, refreshKey, loadStaff]);

  const totalMonthly = staffList.reduce((s, st) => s + Number(st.monthlySalary || 0), 0);
  const totalPaid = staffList.reduce((s, st) => s + Number(st.paidThisMonth || 0), 0);
  const totalRemaining = staffList.reduce((s, st) => s + Number(st.remainingToPay || 0), 0);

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
        toast.success(isAr ? 'تم تحديث بيانات العضو' : 'Membre de l’équipe mis à jour');
      } else {
        await createStaffInD1({
          name: trimmedName,
          role: role.trim(),
          monthlySalary: parsedSalary,
        });
        toast.success(isAr ? 'تمت إضافة عضو الطاقم' : 'Membre de l’équipe ajouté');
      }
      setModalOpen(false);
      await loadStaff(month);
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
      await loadStaff(month);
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

  return (
    <section className="space-y-4 pt-4 border-t border-[var(--border-line)]">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              {isAr ? 'الطاقم والرواتب' : 'Équipe & Salaires'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {isAr
                ? 'تتبع الأجور الشهرية والتسبيقات المدفوعة مباشرة من المصاريف'
                : 'Suivi des salaires mensuels et avances liés aux dépenses'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            dir="ltr"
            value={month}
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
            className="h-10 w-[155px] font-num tabular-nums text-start"
            aria-label={isAr ? 'الشهر' : 'Mois'}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-10 w-10"
            onClick={() => void loadStaff(month)}
            disabled={loading}
            title={isAr ? 'تحديث' : 'Actualiser'}
            aria-label={isAr ? 'تحديث' : 'Actualiser'}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
          {!readOnly && (
            <Button type="button" size="sm" className="h-10 px-3.5" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة موظف' : 'Ajouter'}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Compact Totals Bar */}
      {staffList.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-muted)]">
              {isAr ? 'مجموع الرواتب الشهرية' : 'Masse salariale'}
            </span>
            <span className="font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)]" dir="ltr">
              {formatMAD(totalMonthly)}
            </span>
          </div>
          <div className="rounded-xl border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)]/50 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--accent-cyan)]">
              {isAr ? 'المدفوع / التسبيقات' : 'Payé / Avances'}
            </span>
            <span className="font-num tabular-nums text-sm font-extrabold text-[var(--accent-cyan)]" dir="ltr">
              {formatMAD(totalPaid)}
            </span>
          </div>
          <div
            className={cn(
              'rounded-xl border px-4 py-3 flex items-center justify-between',
              totalRemaining > 0
                ? 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)]/50'
                : 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/50'
            )}
          >
            <span
              className={cn(
                'text-xs font-bold',
                totalRemaining > 0 ? 'text-[var(--accent-amber)]' : 'text-[var(--accent-emerald)]'
              )}
            >
              {isAr ? 'المتبقي للأداء' : 'Reste à payer'}
            </span>
            <span
              className={cn(
                'font-num tabular-nums text-sm font-extrabold',
                totalRemaining > 0 ? 'text-[var(--accent-amber)]' : 'text-[var(--accent-emerald)]'
              )}
              dir="ltr"
            >
              {formatMAD(totalRemaining)}
            </span>
          </div>
        </div>
      )}

      {/* Content */}
      {error ? (
        <Card className="p-5 text-center space-y-2 border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/40">
          <p className="text-sm font-bold text-[var(--accent-rose)]">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadStaff(month)}>
            {isAr ? 'إعادة المحاولة' : 'Réessayer'}
          </Button>
        </Card>
      ) : loading && staffList.length === 0 ? (
        <Card className="p-8 text-center text-sm font-semibold text-[var(--text-muted)]">
          {isAr ? 'جاري التحميل...' : 'Chargement...'}
        </Card>
      ) : staffList.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-10 px-6 text-center gap-3">
          <Users className="h-9 w-9 text-[var(--text-muted)] opacity-50" />
          <p className="text-sm font-bold text-[var(--text-secondary)]">
            {isAr
              ? 'لا يوجد موظفون مسجلون حالياً'
              : 'Aucun membre de l’équipe enregistré'}
          </p>
          {!readOnly && (
            <Button type="button" size="sm" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              <span>{isAr ? 'إضافة أول موظف / مدرب' : 'Ajouter un membre'}</span>
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {staffList.map((member) => {
            const pct =
              member.monthlySalary > 0
                ? Math.min(100, Math.round((member.paidThisMonth / member.monthlySalary) * 100))
                : 0;
            const settled = member.monthlySalary > 0 && member.remainingToPay <= 0;
            return (
              <Card key={String(member.id)} className="overflow-hidden">
                <CardContent className="p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-[var(--text-primary)] truncate">
                        {member.name}
                      </h3>
                      {member.role && (
                        <p className="text-xs font-semibold text-[var(--text-muted)] truncate mt-0.5">
                          {member.role}
                        </p>
                      )}
                    </div>
                    {!readOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(member)}
                          title={isAr ? 'تعديل' : 'Modifier'}
                          aria-label={isAr ? 'تعديل' : 'Modifier'}
                        >
                          <Pencil className="h-4 w-4 text-[var(--accent-cyan)]" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 hover:bg-[var(--accent-rose-soft)]"
                          onClick={() => setDeactivateTarget(member)}
                          title={isAr ? 'إيقاف' : 'Désactiver'}
                          aria-label={isAr ? 'إيقاف' : 'Désactiver'}
                        >
                          <UserMinus className="h-4 w-4 text-[var(--accent-rose)]" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-line)]">
                    <div className="rounded-lg bg-[var(--bg-surface-2)] px-2.5 py-2 text-center">
                      <p className="text-[10px] font-bold text-[var(--text-muted)] truncate">
                        {isAr ? 'الراتب الشهري' : 'Salaire'}
                      </p>
                      <p className="font-num tabular-nums text-xs sm:text-sm font-extrabold text-[var(--text-primary)] mt-0.5" dir="ltr">
                        {formatMAD(member.monthlySalary).replace(' MAD', '')}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[var(--accent-cyan-soft)]/70 px-2.5 py-2 text-center">
                      <p className="text-[10px] font-bold text-[var(--accent-cyan)] truncate">
                        {isAr ? 'المدفوع' : 'Payé'}
                      </p>
                      <p className="font-num tabular-nums text-xs sm:text-sm font-extrabold text-[var(--accent-cyan)] mt-0.5" dir="ltr">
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
                          'text-[10px] font-bold truncate',
                          settled ? 'text-[var(--accent-emerald)]' : 'text-[var(--accent-amber)]'
                        )}
                      >
                        {isAr ? 'المتبقي' : 'Reste'}
                      </p>
                      <p
                        className={cn(
                          'font-num tabular-nums text-xs sm:text-sm font-extrabold mt-0.5',
                          settled ? 'text-[var(--accent-emerald)]' : 'text-[var(--accent-amber)]'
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
                            settled ? 'bg-[var(--accent-emerald)]' : 'bg-[var(--accent-cyan)]'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold text-[var(--text-muted)]">
                        <span className="font-num tabular-nums">{month}</span>
                        <span className="font-num tabular-nums">{pct}%</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent dir={isAr ? 'rtl' : 'ltr'} className="no-print max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? isAr
                  ? 'تعديل بيانات الموظف'
                  : 'Modifier le membre'
                : isAr
                  ? 'إضافة موظف / مدرب'
                  : 'Ajouter un membre de l’équipe'}
            </DialogTitle>
            <DialogDescription>
              {isAr
                ? 'سيظهر هذا الاسم في قائمة المصاريف عند اختيار راتب أو تسبيق.'
                : 'Ce nom apparaîtra dans le formulaire des dépenses (Salaire / Avance).'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="staff-name">{isAr ? 'الاسم الكامل' : 'Nom complet'} *</Label>
              <Input
                id="staff-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: أحمد بنعلي' : 'Ex : Ahmed Benali'}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-role">{isAr ? 'المهمة / المنصب' : 'Rôle / Poste'}</Label>
              <Input
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={isAr ? 'مثال: مدرب، استقبال، تنظيف' : 'Ex : Coach, Accueil, Ménage'}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="staff-salary">
                {isAr ? 'الراتب الشهري (DH)' : 'Salaire mensuel (DH)'} *
              </Label>
              <Input
                id="staff-salary"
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
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {isAr ? 'إلغاء' : 'Annuler'}
              </Button>
              <Button type="submit" disabled={saving}>
                {isAr ? 'حفظ' : 'Enregistrer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Soft-deactivate Confirmation */}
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
    </section>
  );
};
