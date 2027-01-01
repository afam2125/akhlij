import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Check,
  Copy,
  FileText,
  MessageCircle,
  Printer,
  Receipt as ReceiptIcon,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Language, Member, Payment, SportPlan } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatMoroccanPhoneForWhatsApp } from '@/lib/business-logic';
import {
  buildReceiptData,
  buildReceiptShareText,
  buildReceiptWhatsAppUrl,
} from '@/lib/receipt-text';
import {
  ThermalReceiptPaper,
  type ReceiptPaperSize,
} from '@/components/modals/ThermalReceiptPaper';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getSavedDefaultPaperSize,
  saveDefaultPaperSize,
  useGymSettings,
  type WhatsappLang,
} from '@/lib/gym-settings';
import { cn } from '@/lib/utils';

type ReceiptPreviewTab = 'whatsapp' | 'ticket';

interface ReceiptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment | null;
  member: Member | null;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
}

const PRINT_STYLE_ID = 'akhlij-receipt-page-style';

function cleanupReceiptPrintMode() {
  if (typeof document === 'undefined') return;
  delete document.body.dataset.printingReceipt;
  delete document.body.dataset.receiptSize;
  const styleEl = document.getElementById(PRINT_STYLE_ID);
  if (styleEl) styleEl.remove();
}

async function waitForReceiptImages(container: Element | null): Promise<void> {
  if (!container) return;
  const imgs = Array.from(container.querySelectorAll('img'));
  if (imgs.length === 0) return;

  const waitOne = async (img: HTMLImageElement): Promise<void> => {
    if (!img.complete) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 2500);
        img.addEventListener(
          'load',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
        img.addEventListener(
          'error',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
    }
    if (typeof img.decode === 'function') {
      try {
        await img.decode();
      } catch {
        // Ignore decode rejection (e.g., broken/offline cache edge case)
      }
    }
  };

  await Promise.all(imgs.map(waitOne));
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  onOpenChange,
  payment,
  member,
  sportsPlans,
  lang,
}) => {
  const { settings: gymSettings } = useGymSettings();
  const [receiptLang, setReceiptLang] = useState<WhatsappLang>(gymSettings.whatsapp_lang || lang);
  const [paperSize, setPaperSize] = useState<ReceiptPaperSize>(() => getSavedDefaultPaperSize());
  const [printSize, setPrintSize] = useState<ReceiptPaperSize>(() => getSavedDefaultPaperSize());
  const [lastThermalSize, setLastThermalSize] = useState<'80mm' | '58mm'>(() => {
    const saved = getSavedDefaultPaperSize();
    return saved === '58mm' ? '58mm' : '80mm';
  });
  const [previewTab, setPreviewTab] = useState<ReceiptPreviewTab>('whatsapp');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      const savedSize = getSavedDefaultPaperSize();
      setPaperSize(savedSize);
      setPrintSize(savedSize);
      if (savedSize === '80mm' || savedSize === '58mm') {
        setLastThermalSize(savedSize);
      }
      setReceiptLang(gymSettings.whatsapp_lang || lang);
      setCopied(false);
      setPreviewTab('whatsapp');
    }
  }, [open, lang, gymSettings.whatsapp_lang]);

  useEffect(() => {
    const handleAfterPrint = () => {
      cleanupReceiptPrintMode();
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      cleanupReceiptPrintMode();
    };
  }, []);

  const sportPlan = useMemo(
    () =>
      payment
        ? sportsPlans.find((sp) => sp.id === payment.sportPlanId) ?? null
        : null,
    [payment, sportsPlans]
  );

  const ticketLang: Language = receiptLang === 'fr' ? 'fr' : 'ar';

  const data = useMemo(
    () =>
      payment && member
        ? buildReceiptData(payment, member, sportPlan, ticketLang, gymSettings)
        : null,
    [payment, member, sportPlan, ticketLang, gymSettings]
  );

  const shareText = useMemo(
    () =>
      payment && member
        ? buildReceiptShareText(payment, member, sportPlan, receiptLang, gymSettings)
        : '',
    [payment, member, sportPlan, receiptLang, gymSettings]
  );

  const waUrl = useMemo(
    () => buildReceiptWhatsAppUrl(member?.phone || '', shareText),
    [member?.phone, shareText]
  );

  const normalizedPhone = member?.phone
    ? formatMoroccanPhoneForWhatsApp(member.phone)
    : '';

  if (!payment || !member || !data) return null;

  const isModalAr = lang === 'ar';
  const isReceiptAr = receiptLang !== 'fr';
  const isVoided = data.isVoided;

  const handleSelectPaperSize = (size: ReceiptPaperSize) => {
    setPaperSize(size);
    setPrintSize(size);
    saveDefaultPaperSize(size);
    if (size === '80mm' || size === '58mm') {
      setLastThermalSize(size);
    }
    setPreviewTab('ticket');
  };

  const triggerIsolatedPrint = async (targetSize: ReceiptPaperSize) => {
    setPrintSize(targetSize);
    if (targetSize === '80mm' || targetSize === '58mm') {
      setLastThermalSize(targetSize);
    }

    // Apply exact @page rules for thermal roll / A4 sheet before printing
    cleanupReceiptPrintMode();
    const styleEl = document.createElement('style');
    styleEl.id = PRINT_STYLE_ID;
    const pageRule =
      targetSize === '58mm'
        ? '@page { size: 58mm auto; margin: 0; }'
        : targetSize === '80mm'
          ? '@page { size: 80mm auto; margin: 0; }'
          : '@page { size: A4 portrait; margin: 8mm; }';
    styleEl.textContent = `@media print { ${pageRule} }`;
    document.head.appendChild(styleEl);

    document.body.dataset.printingReceipt = '1';
    document.body.dataset.receiptSize = targetSize;

    // Wait two frames so portal mounts/updates targetSize, then await crest image load/decode
    await new Promise<void>((resolve) =>
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
    );
    const portalEl = document.querySelector('.receipt-print-portal');
    await waitForReceiptImages(portalEl);
    window.print();
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      toast.success(isModalAr ? 'تم نسخ نص الوصل' : 'Texte du reçu copié');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(isModalAr ? 'تعذر نسخ النص' : 'Impossible de copier le texte');
    }
  };

  const openWhatsAppFallback = () => {
    const a = document.createElement('a');
    a.href = waUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Salle de sport Akhlij — ${data.refCode}`,
          text: shareText,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    openWhatsAppFallback();
  };

  const activeThermalSize: '80mm' | '58mm' =
    paperSize === '58mm' || paperSize === '80mm' ? paperSize : lastThermalSize;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          dir={isModalAr ? 'rtl' : 'ltr'}
          className="no-print max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 gap-4"
        >
          <DialogHeader className="no-print space-y-1">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              {isVoided ? (
                <Ban className="h-5 w-5 text-[var(--accent-rose)] shrink-0" />
              ) : (
                <ReceiptIcon className="h-5 w-5 text-[var(--accent-emerald)] shrink-0" />
              )}
              <span>
                {isVoided
                  ? isModalAr
                    ? 'إشعار إلغاء الوصل'
                    : 'Avis d’annulation'
                  : isModalAr
                    ? 'إرسال الوصل'
                    : 'Envoyer le reçu'}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm flex flex-wrap items-center gap-1.5">
              <span className="font-num tabular-nums font-bold" dir="ltr">
                {data.refCode}
              </span>
              <span>· {member.fullName}</span>
              {payment.isDemo && (
                <span className="rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                  TEST
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          {/* Language Toggle + Preview Tab Switcher */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1">
              {(['ar', 'fr', 'both'] as WhatsappLang[]).map((opt) => {
                const active = receiptLang === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setReceiptLang(opt)}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-strong)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {opt === 'ar' ? 'العربية' : opt === 'fr' ? 'Français' : 'AR + FR'}
                  </button>
                );
              })}
            </div>

            {normalizedPhone ? (
              <span
                dir="ltr"
                className="text-[11px] font-bold text-[var(--text-muted)] font-num tabular-nums"
              >
                +{normalizedPhone}
              </span>
            ) : (
              <span className="text-[11px] font-bold text-[var(--accent-amber)]">
                {isModalAr ? 'لا يوجد رقم هاتف' : 'Aucun téléphone'}
              </span>
            )}
          </div>

          {/* Voided Warning Banner */}
          {isVoided && (
            <div className="no-print flex items-center gap-2 rounded-xl border border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--accent-rose)]">
              <Ban className="h-4 w-4 shrink-0" />
              <span>
                {isModalAr
                  ? 'ملغى — هذا الوصل غير صالح كإثبات للأداء وتم تعطيل الإرسال عبر واتساب.'
                  : 'Annulé — Ce reçu n’est plus valable et l’envoi WhatsApp est désactivé.'}
              </span>
            </div>
          )}

          {/* Mode Tabs: WhatsApp Message Preview vs Live Thermal/A4 Ticket Preview */}
          <div className="no-print grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1">
            <button
              type="button"
              onClick={() => setPreviewTab('whatsapp')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
                previewTab === 'whatsapp'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-strong)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{isModalAr ? 'رسالة واتساب' : 'Message WhatsApp'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('ticket')}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
                previewTab === 'ticket'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-strong)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>{isModalAr ? 'معاينة التذكرة' : 'Aperçu ticket'}</span>
            </button>
          </div>

          {/* Tab Body */}
          {previewTab === 'whatsapp' ? (
            <div className="no-print space-y-1.5">
              <p className="text-[11px] font-bold text-[var(--text-muted)]">
                {isModalAr ? 'معاينة رسالة واتساب' : 'Aperçu du message WhatsApp'}
              </p>
              <pre
                dir={isReceiptAr ? 'rtl' : 'ltr'}
                className={cn(
                  'whitespace-pre-wrap break-words rounded-2xl border p-4 text-[13px] sm:text-sm leading-relaxed font-sans',
                  isVoided
                    ? 'border-[var(--accent-rose-border)] bg-[var(--accent-rose-soft)]/30 text-[var(--text-primary)]'
                    : 'border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)]/25 text-[var(--text-primary)]'
                )}
              >
                {shareText}
              </pre>
            </div>
          ) : (
            <div className="no-print space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isModalAr
                    ? `معاينة الطباعة (${paperSize === 'a4' ? 'A4' : paperSize})`
                    : `Aperçu d’impression (${paperSize === 'a4' ? 'A4' : paperSize})`}
                </p>
                <span className="text-[10px] font-bold text-[var(--text-muted)]" dir="ltr">
                  {paperSize === '58mm'
                    ? '48mm / 58mm'
                    : paperSize === '80mm'
                      ? '72mm / 80mm'
                      : 'A4 PDF'}
                </span>
              </div>
              <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 sm:p-4 overflow-x-auto max-h-[380px] overflow-y-auto">
                <ThermalReceiptPaper
                  data={data}
                  paperSize={paperSize}
                  isPreview
                />
              </div>
            </div>
          )}

          {/* Paper Size Selector (80mm default, 58mm, A4) */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-3 py-2">
            <span className="text-[11px] font-extrabold text-[var(--text-secondary)]">
              {isModalAr ? 'حجم الورق' : 'Format papier'}
            </span>
            <div className="inline-flex items-center gap-1" role="radiogroup" aria-label={isModalAr ? 'حجم الورق' : 'Format papier'}>
              {(
                [
                  { id: '80mm', label: '80mm' },
                  { id: '58mm', label: '58mm' },
                  { id: 'a4', label: 'A4' },
                ] as Array<{ id: ReceiptPaperSize; label: string }>
              ).map((opt) => {
                const active = paperSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectPaperSize(opt.id)}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-[11px] font-black transition-colors cursor-pointer whitespace-nowrap font-num tabular-nums',
                      active
                        ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Modal Footer Actions: Keep WhatsApp, Share, Copy + Add Thermal Print & Print/PDF */}
          <div className="no-print space-y-2 pt-0.5">
            <div className="grid grid-cols-3 gap-2">
              {isVoided ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled
                  title={
                    isModalAr
                      ? 'لا يمكن إرسال وصل ملغى كوصل صالح عبر واتساب'
                      : 'Impossible d’envoyer un reçu annulé comme justificatif valide'
                  }
                  className="h-11 rounded-xl font-extrabold text-xs sm:text-sm opacity-50 cursor-not-allowed"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>WhatsApp</span>
                </Button>
              ) : (
                <Button
                  asChild
                  variant="whatsapp"
                  className="h-11 rounded-xl font-extrabold text-xs sm:text-sm"
                >
                  <a href={waUrl} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl font-bold text-xs sm:text-sm"
                onClick={() => void handleShare()}
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span>{isModalAr ? 'مشاركة' : 'Partager'}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl font-bold text-xs sm:text-sm"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <Check className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
                ) : (
                  <Copy className="h-4 w-4 shrink-0" />
                )}
                <span>{isModalAr ? 'نسخ' : 'Copier'}</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                className="h-11 rounded-xl font-extrabold text-xs sm:text-sm"
                onClick={() => void triggerIsolatedPrint(activeThermalSize)}
              >
                <Printer className="h-4 w-4 shrink-0" />
                <span>
                  {isModalAr
                    ? `طباعة حرارية (${activeThermalSize})`
                    : `Thermique (${activeThermalSize})`}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl font-bold text-xs sm:text-sm"
                onClick={() => void triggerIsolatedPrint('a4')}
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>{isModalAr ? 'طباعة / PDF' : 'Imprimer / PDF'}</span>
              </Button>
            </div>
            <p className="text-[11px] leading-snug text-[var(--text-muted)] text-center pt-0.5">
              {isModalAr
                ? 'عند الطباعة لأول مرة: اختر الطابعة الحرارية (80mm / 58mm) وأزل "Headers & footers".'
                : 'À la 1re impression : choisissez l’imprimante thermique (80mm / 58mm) et désactivez "Headers & footers".'}
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Isolated Print-Only Portal outside Dialog & dark backdrop */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="receipt-print-portal" aria-hidden="true">
            <ThermalReceiptPaper data={data} paperSize={printSize} />
          </div>,
          document.body
        )}
    </>
  );
};
