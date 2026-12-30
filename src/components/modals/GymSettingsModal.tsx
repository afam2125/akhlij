import React, { useEffect, useState } from 'react';
import {
  Clock,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Settings as SettingsIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Language } from '@/types/gym';
import {
  DEFAULT_GYM_SETTINGS,
  fetchGymSettingsFromD1,
  getSavedDefaultPaperSize,
  saveDefaultPaperSize,
  saveGymSettingsToD1,
  type GymSettings,
  type ThermalPaperSize,
  type WhatsappLang,
} from '@/lib/gym-settings';
import { AkhlijLogo } from '@/components/shared/AkhlijLogo';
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

interface GymSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Language;
}

export const GymSettingsModal: React.FC<GymSettingsModalProps> = ({
  open,
  onOpenChange,
  lang,
}) => {
  const isAr = lang === 'ar';
  const [form, setForm] = useState<GymSettings>(DEFAULT_GYM_SETTINGS);
  const [paperSize, setPaperSize] = useState<ThermalPaperSize>('80mm');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPaperSize(getSavedDefaultPaperSize());
    let cancelled = false;
    setLoading(true);
    fetchGymSettingsFromD1()
      .then((loaded) => {
        if (!cancelled) setForm(loaded);
      })
      .catch(() => {
        // Keep defaults if offline or unset
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    // Save per-device paper size strictly in localStorage
    saveDefaultPaperSize(paperSize);
    try {
      await saveGymSettingsToD1(form);
      toast.success(
        isAr ? 'تم حفظ إعدادات القاعة والوصل' : 'Paramètres du club enregistrés'
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حفظ الإعدادات'
            : 'Erreur lors de l’enregistrement'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="no-print sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl">
        <DialogHeader className="space-y-1.5">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-black">
            <SettingsIcon className="h-5 w-5 text-[var(--accent-volt)] shrink-0" />
            <span>{isAr ? 'إعدادات القاعة والوصل' : 'Paramètres du club & reçus'}</span>
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? 'تظهر هذه المعلومات في وصولات واتساب وتذاكر الطباعة الحرارية.'
              : 'Ces informations s’affichent sur les reçus WhatsApp et les tickets thermiques.'}
          </DialogDescription>
        </DialogHeader>

        {/* Locked Brand Identity Header (Read-only) */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <AkhlijLogo size={34} variant="badge" />
            <div className="min-w-0 leading-tight">
              <p
                dir="ltr"
                className="truncate text-sm font-black text-[var(--text-primary)]"
              >
                Salle de sport Akhlij
              </p>
              <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                {isAr ? 'الهوية والشعار محميان' : 'Nom et logo verrouillés'}
              </p>
            </div>
          </div>
          <Lock className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {loading ? (
            <p className="py-4 text-center text-xs font-semibold text-[var(--text-muted)]">
              {isAr ? 'جاري تحميل الإعدادات...' : 'Chargement des paramètres...'}
            </p>
          ) : (
            <>
              {/* Shared Gym Info (D1) */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-phone"
                    className="flex items-center gap-1.5 text-xs font-extrabold"
                  >
                    <Phone className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                    <span>{isAr ? 'هاتف القاعة / واتساب' : 'Téléphone / WhatsApp du club'}</span>
                  </Label>
                  <Input
                    id="gym-setting-phone"
                    type="tel"
                    dir="ltr"
                    maxLength={40}
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="06 12 34 56 78"
                    className="h-11 rounded-xl font-num tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-address"
                    className="flex items-center gap-1.5 text-xs font-extrabold"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                    <span>{isAr ? 'العنوان المختصر' : 'Adresse courte'}</span>
                  </Label>
                  <Input
                    id="gym-setting-address"
                    type="text"
                    maxLength={140}
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    placeholder={
                      isAr ? 'مثال: دوار أخليج، أوريكا' : 'Ex : Douar Akhlij, Ourika'
                    }
                    className="h-11 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-hours"
                    className="flex items-center gap-1.5 text-xs font-extrabold"
                  >
                    <Clock className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                    <span>{isAr ? 'أوقات العمل (اختياري)' : 'Horaires (optionnel)'}</span>
                  </Label>
                  <Input
                    id="gym-setting-hours"
                    type="text"
                    dir="ltr"
                    maxLength={60}
                    value={form.hours}
                    onChange={(e) => setForm((f) => ({ ...f, hours: e.target.value }))}
                    placeholder="07:00 – 22:00"
                    className="h-11 rounded-xl font-num"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-footer"
                    className="text-xs font-extrabold"
                  >
                    {isAr ? 'رسالة أسفل الوصل / واتساب' : 'Message de pied de reçu / WhatsApp'}
                  </Label>
                  <textarea
                    id="gym-setting-footer"
                    rows={2}
                    maxLength={240}
                    value={form.footer_note}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, footer_note: e.target.value }))
                    }
                    placeholder={
                      isAr
                        ? 'مثال: شكراً لاختياركم قاعتنا!'
                        : 'Ex : Merci de votre confiance !'
                    }
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-volt)] focus:ring-2 focus:ring-[var(--accent-volt)]/20 resize-none"
                  />
                </div>

                {/* Default WhatsApp message language */}
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                    <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                    <span>
                      {isAr ? 'لغة رسائل واتساب الافتراضية' : 'Langue WhatsApp par défaut'}
                    </span>
                  </p>
                  <div
                    role="radiogroup"
                    aria-label={isAr ? 'لغة رسائل واتساب' : 'Langue WhatsApp'}
                    className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1"
                  >
                    {(
                      [
                        { id: 'ar', label: 'العربية' },
                        { id: 'fr', label: 'Français' },
                        { id: 'both', label: 'AR + FR' },
                      ] as Array<{ id: WhatsappLang; label: string }>
                    ).map((opt) => {
                      const active = form.whatsapp_lang === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            setForm((f) => ({ ...f, whatsapp_lang: opt.id }))
                          }
                          className={cn(
                            'rounded-lg px-2 py-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
                            active
                              ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-sm'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Per-Device Default Thermal Paper Size (localStorage ONLY) */}
              <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface-2)]/65 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                    <Printer className="h-3.5 w-3.5 text-[var(--accent-volt)] shrink-0" />
                    <span>{isAr ? 'حجم ورق الطباعة الافتراضي' : 'Format d’impression par défaut'}</span>
                  </p>
                  <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-muted)] whitespace-nowrap">
                    {isAr ? 'هذا الجهاز' : 'Cet appareil'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label={isAr ? 'حجم الورق' : 'Format papier'}
                  className="grid grid-cols-3 gap-1.5"
                >
                  {(
                    [
                      { id: '80mm', label: '80mm' },
                      { id: '58mm', label: '58mm' },
                      { id: 'a4', label: 'A4' },
                    ] as Array<{ id: ThermalPaperSize; label: string }>
                  ).map((opt) => {
                    const active = paperSize === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPaperSize(opt.id)}
                        className={cn(
                          'rounded-xl border px-3 py-2 text-xs font-black font-num tabular-nums transition-colors cursor-pointer',
                          active
                            ? 'border-[var(--accent-volt)] bg-[var(--accent-volt)] text-[var(--accent-volt-ink)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl"
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              disabled={loading || saving}
              className="rounded-xl font-black"
            >
              {saving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Enregistrement...'
                : isAr
                  ? 'حفظ الإعدادات'
                  : 'Enregistrer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
