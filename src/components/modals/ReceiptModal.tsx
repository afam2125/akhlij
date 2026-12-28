import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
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
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface ReceiptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment | null;
  member: Member | null;
  sportsPlans: SportPlan[];
  lang: Language;
  t: Translations;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  onOpenChange,
  payment,
  member,
  sportsPlans,
  lang,
}) => {
  const [receiptLang, setReceiptLang] = useState<Language>(lang);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setReceiptLang(lang);
      setCopied(false);
    }
  }, [open, lang]);

  const sportPlan = useMemo(
    () =>
      payment
        ? sportsPlans.find((sp) => sp.id === payment.sportPlanId) ?? null
        : null,
    [payment, sportsPlans]
  );

  const data = useMemo(
    () =>
      payment && member
        ? buildReceiptData(payment, member, sportPlan, receiptLang)
        : null,
    [payment, member, sportPlan, receiptLang]
  );

  const shareText = useMemo(
    () =>
      payment && member
        ? buildReceiptShareText(payment, member, sportPlan, receiptLang)
        : '',
    [payment, member, sportPlan, receiptLang]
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
  const isReceiptAr = receiptLang === 'ar';
  const isVoided = data.isVoided;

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
      toast.success(
        isModalAr ? 'تم نسخ نص الوصل' : 'Texte du reçu copié'
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(
        isModalAr ? 'تعذر نسخ النص' : 'Impossible de copier le texte'
      );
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={isModalAr ? 'rtl' : 'ltr'}
        className="max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 gap-4 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:p-0 print:bg-white"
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
          <DialogDescription className="text-xs sm:text-sm">
            <span className="font-num tabular-nums font-bold" dir="ltr">
              {data.refCode}
            </span>{' '}
            · {member.fullName}
          </DialogDescription>
        </DialogHeader>

        {/* Language Toggle (AR / FR) for preview & outgoing text */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-1">
            {(['ar', 'fr'] as Language[]).map((opt) => {
              const active = receiptLang === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setReceiptLang(opt)}
                  className={cn(
                    'rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-strong)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {opt === 'ar' ? 'العربية' : 'Français'}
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
                ? 'ملغى — هذا الوصل غير صالح كإثبات للأداء'
                : 'Annulé — Ce reçu n’est plus valable comme justificatif'}
            </span>
          </div>
        )}

        {/* Live WhatsApp Message Text Preview */}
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

        {/* Clean Single-Receipt Print/PDF Layout (separate from monthly A4 report) */}
        <div
          dir={isReceiptAr ? 'rtl' : 'ltr'}
          className="print-only-portal print-receipt-a4 hidden print:block mx-auto w-full max-w-[420px] rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 text-sm space-y-4"
        >
          <div className="text-center pb-3 border-b border-dashed border-slate-300 space-y-1">
            <h2 className="text-lg font-extrabold tracking-tight" dir="ltr">
              {data.gymName}
            </h2>
            <p className="text-xs text-slate-500">
              دوار اخليج، أوريكا · Douar Akhlij, Ourika
            </p>
            {isVoided && (
              <p className="mt-2 inline-block rounded-full border border-rose-300 bg-rose-50 px-3 py-0.5 text-xs font-extrabold text-rose-700">
                {isReceiptAr ? 'ملغى' : 'Annulé'}
              </p>
            )}
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-bold">
              {isReceiptAr
                ? `السلام عليكم ${data.memberName}،`
                : `Bonjour ${data.memberName},`}
            </p>
            <p className="text-slate-600 text-xs">
              {isVoided
                ? isReceiptAr
                  ? 'هاد الوصل تم إلغاؤه وما بقاش صالح كإثبات للأداء.'
                  : 'Ce reçu a été annulé et n’est plus valable comme justificatif de paiement.'
                : isReceiptAr
                  ? 'توصلنا بأداء الاشتراك ديالك في القاعة:'
                  : 'Nous avons bien reçu votre paiement :'}
            </p>
          </div>

          <div className="space-y-2 py-3 border-y border-dashed border-slate-300 text-xs sm:text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="text-slate-500">
                {isReceiptAr ? 'الخدمة' : 'Service'}
              </span>
              <span className="font-bold text-end">{data.serviceLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">
                {isVoided
                  ? isReceiptAr
                    ? 'المبلغ الملغى'
                    : 'Montant annulé'
                  : isReceiptAr
                    ? 'المبلغ'
                    : 'Montant'}
              </span>
              <span
                dir="ltr"
                className={cn(
                  'font-extrabold tabular-nums text-base',
                  isVoided ? 'line-through text-rose-700' : 'text-emerald-700'
                )}
              >
                {data.amountText} {isReceiptAr ? 'درهم' : 'DH'}
              </span>
            </div>
            {!isVoided && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">
                    {isReceiptAr ? 'صالح إلى غاية' : 'Valide jusqu’au'}
                  </span>
                  <span dir="ltr" className="font-bold tabular-nums">
                    {data.planEndDate}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">
                    {isReceiptAr ? 'التأمين السنوي' : 'Assurance annuelle'}
                  </span>
                  <span className="font-semibold text-end">
                    {data.insuranceText.replace(/[\u2066\u2069]/g, '')}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">
                {isReceiptAr ? 'المرجع' : 'Référence'}
              </span>
              <span dir="ltr" className="font-bold tabular-nums">
                {data.refCode} • {data.txDate}
              </span>
            </div>
          </div>

          <p className="text-center text-xs font-semibold text-slate-600 pt-1">
            {isVoided
              ? isReceiptAr
                ? 'لأي استفسار، مرحبا بك فمكتب الاستقبال.'
                : 'Pour toute information, veuillez passer à l’accueil.'
              : isReceiptAr
                ? 'مرحبا بك فالقاعة فأي وقت!'
                : 'Bienvenue à la salle à tout moment !'}
          </p>
        </div>

        {/* Action Buttons: WhatsApp, Share, Copy, Print/PDF */}
        <div className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <Button
            asChild
            variant="whatsapp"
            className="h-11 rounded-xl font-extrabold text-xs sm:text-sm col-span-2 sm:col-span-1"
          >
            <a href={waUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </Button>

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

          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl font-bold text-xs sm:text-sm"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>{isModalAr ? 'طباعة / PDF' : 'PDF'}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
