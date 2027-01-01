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
import { GYM_NAMES } from '@/config/gym';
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
      <DialogContent className="no-print sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl p-4 sm:p-6 gap-4 border border-[var(--border-line)] bg-[var(--bg-canvas)]">
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex items-center gap-2.5 text-base sm:text-lg font-black text-[var(--text-primary)]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#12153B] text-[#D4AF37] border border-[#D4AF37]/40">
              <SettingsIcon className="h-4 w-4" />
            </span>
            <span>{isAr ? 'إعدادات القاعة والوصل' : 'Paramètres du club & reçus'}</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-[var(--text-muted)]">
            {isAr
              ? 'تظهر هذه المعلومات في وصولات واتساب وتذاكر الطباعة الحرارية.'
              : 'Ces informations s’affichent sur les reçus WhatsApp et les tickets thermiques.'}
          </DialogDescription>
        </DialogHeader>

        {/* Card 1: Locked Club Identity */}
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/40 bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-panel)]">
          <div className="flex items-center gap-3 min-w-0">
            <AkhlijLogo size={42} variant="badge" />
            <div className="min-w-0 leading-tight">
              <p
                dir="ltr"
                className="truncate text-sm font-black text-[var(--text-primary)]"
              >
                {GYM_NAMES.fr}
              </p>
              <p
                dir="rtl"
                className="truncate text-[11px] font-bold text-[#B8901F] [.dark_&]:text-[#D4AF37]"
              >
                {GYM_NAMES.ar}
              </p>
              <p className="text-[10px] font-semibold text-[var(--text-muted)] mt-0.5">
                {isAr ? 'الهوية والشعار محميان' : 'Nom et logo verrouillés'}
              </p>
            </div>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5" />
          </span>
        </section>

        <form onSubmit={handleSave} className="space-y-3.5">
          {loading ? (
            <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] py-8 text-center text-xs font-semibold text-[var(--text-muted)] shadow-[var(--shadow-panel)]">
              {isAr ? 'جاري تحميل الإعدادات...' : 'Chargement des paramètres...'}
            </div>
          ) : (
            <>
              {/* Card 2: Club Contact & Receipt Details */}
              <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3.5 shadow-[var(--shadow-panel)]">
                <p className="text-[11px] font-black uppercase tracking-wide text-[var(--text-muted)]">
                  {isAr ? 'معلومات الاتصال والتذكرة' : 'Coordonnées & ticket'}
                </p>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-phone"
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#B8901F] [.dark_&]:text-[#D4AF37] shrink-0" />
                    <span>{isAr ? 'هاتف القاعة / واتساب' : 'Téléphone / WhatsApp du club'}</span>
                  </Label>
                  <Input
                    id="gym-setting-phone"
                    type="tel"
                    dir="ltr"
                    maxLength={40}
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+212 658 426 695"
                    className="h-11 rounded-xl font-num tabular-nums border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-address"
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#B8901F] [.dark_&]:text-[#D4AF37] shrink-0" />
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
                    className="h-11 rounded-xl border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-hours"
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#B8901F] [.dark_&]:text-[#D4AF37] shrink-0" />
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
                    className="h-11 rounded-xl font-num border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="gym-setting-footer"
                    className="text-xs font-extrabold text-[var(--text-primary)]"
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
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 px-3 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20 resize-none"
                  />
                </div>
              </section>

              {/* Card 3: Default WhatsApp Language */}
              <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-2.5 shadow-[var(--shadow-panel)]">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                  <MessageCircle className="h-4 w-4 text-[#25D366] shrink-0" />
                  <span>
                    {isAr ? 'لغة رسائل واتساب الافتراضية' : 'Langue WhatsApp par défaut'}
                  </span>
                </p>
                <div
                  role="radiogroup"
                  aria-label={isAr ? 'لغة رسائل واتساب' : 'Langue WhatsApp'}
                  className="grid grid-cols-3 gap-2"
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
                          'rounded-xl border px-2 py-2.5 text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap',
                          active
                            ? 'border-[#D4AF37] bg-[#12153B] text-[#F5DC7F] shadow-sm'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Card 4: Per-Device Default Thermal Paper Size */}
              <section className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-2.5 shadow-[var(--shadow-panel)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                    <Printer className="h-4 w-4 text-[#B8901F] [.dark_&]:text-[#D4AF37] shrink-0" />
                    <span>{isAr ? 'حجم ورق الطباعة الافتراضي' : 'Format d’impression par défaut'}</span>
                  </p>
                  <span className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-2 py-0.5 text-[10px] font-bold text-[#9E7812] [.dark_&]:text-[#F5DC7F] whitespace-nowrap">
                    {isAr ? 'هذا الجهاز' : 'Cet appareil'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label={isAr ? 'حجم الورق' : 'Format papier'}
                  className="grid grid-cols-3 gap-2"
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
                          'rounded-xl border px-3 py-2.5 text-xs font-black font-num tabular-nums transition-all cursor-pointer',
                          active
                            ? 'border-[#D4AF37] bg-[#12153B] text-[#F5DC7F] shadow-sm'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          <DialogFooter className="gap-2 pt-1.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl border-[var(--border-strong)] bg-[var(--bg-surface)]"
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              disabled={loading || saving}
              className="rounded-xl font-black bg-[#12153B] text-[#F5DC7F] border border-[#D4AF37]/70 hover:bg-[#1B2058] shadow-sm"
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
