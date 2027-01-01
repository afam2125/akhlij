import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { ReceiptData } from '@/lib/receipt-text';
import { isolateLTR } from '@/lib/receipt-text';
import { formatMoroccanPhoneForWhatsApp } from '@/lib/business-logic';
import { GYM_CONTACT, GYM_NAMES, LOGO_SRC } from '@/config/gym';
import { cn } from '@/lib/utils';

export type ReceiptPaperSize = '80mm' | '58mm' | 'a4';

interface ThermalReceiptPaperProps {
  data: ReceiptData;
  paperSize: ReceiptPaperSize;
  /** True when rendered inside the modal preview tab; false for print-only portal */
  isPreview?: boolean;
  className?: string;
}

function stripIsolates(value: string): string {
  return value.replace(/[\u2066\u2067\u2068\u2069]/g, '');
}

export const ThermalReceiptPaper: React.FC<ThermalReceiptPaperProps> = ({
  data,
  paperSize,
  isPreview = false,
  className,
}) => {
  const is58 = paperSize === '58mm';
  const isA4 = paperSize === 'a4';
  const isVoided = data.isVoided;
  const isAr = data.lang === 'ar';

  // Exact clean printable widths inside the physical roll / sheet
  // 80mm roll -> 72mm printable (4mm margin each side)
  // 58mm roll -> 48mm printable (4-5mm margin each side)
  // A4 sheet  -> 170mm max readable receipt card
  const paperWidthClass = is58
    ? 'w-[48mm] max-w-[48mm]'
    : isA4
      ? 'w-full max-w-[170mm]'
      : 'w-[72mm] max-w-[72mm]';

  const cleanRef = stripIsolates(data.refCode).replace(/^#+/, '').trim();
  const isolatedRef = isolateLTR(cleanRef);
  const cleanInsurance = stripIsolates(data.insuranceText);
  const waDigits =
    formatMoroccanPhoneForWhatsApp(data.gymPhone || '') || GYM_CONTACT.whatsappDigits;
  const waQrUrl = `https://wa.me/${waDigits}`;
  const qrSize = is58 ? 50 : isA4 ? 76 : 60;
  const logoSize = is58 ? 48 : isA4 ? 72 : 64;

  return (
    <article
      dir={isAr ? 'rtl' : 'ltr'}
      data-paper-size={paperSize}
      className={cn(
        'thermal-receipt bg-white text-black mx-auto box-border',
        paperWidthClass,
        is58 ? 'text-[9.5px] leading-[1.35] px-[3mm] py-[2mm]' : '',
        paperSize === '80mm' ? 'text-[11px] leading-[1.4] px-[4mm] py-[3mm]' : '',
        isA4 ? 'text-[13px] leading-[1.5] px-[10mm] py-[8mm]' : '',
        isPreview && 'rounded-sm shadow-xl border border-neutral-300',
        !isPreview && 'border-0 shadow-none',
        className
      )}
    >
      {/* Top Voided Stamp */}
      {isVoided && (
        <div
          className={cn(
            'flex justify-center',
            is58 ? 'mb-2' : isA4 ? 'mb-4' : 'mb-2.5'
          )}
        >
          <div
            className={cn(
              'thermal-void-stamp border-2 border-black text-black font-black tracking-wider text-center -rotate-3 uppercase',
              is58 ? 'px-2 py-0.5 text-[10px]' : isA4 ? 'px-6 py-1.5 text-base' : 'px-3.5 py-1 text-[12px]'
            )}
          >
            <span className="thermal-isolate">ملغى</span>
            <span className="mx-1.5">/</span>
            <span className="thermal-isolate" dir="ltr">
              ANNULÉ
            </span>
          </div>
        </div>
      )}

      {/* Header Block (Centered) */}
      <header
        className={cn(
          'text-center thermal-divider-bottom',
          is58 ? 'pb-2 mb-2 space-y-0.5' : isA4 ? 'pb-4 mb-4 space-y-1.5' : 'pb-2.5 mb-2.5 space-y-1'
        )}
      >
        <div className="flex flex-col items-center justify-center gap-1.5">
          <div
            style={{ width: logoSize, height: logoSize }}
            className="thermal-crest-wrap shrink-0 overflow-hidden rounded-lg border border-black/25 bg-white"
          >
            <img
              src={LOGO_SRC}
              alt={GYM_NAMES.fr}
              width={logoSize}
              height={logoSize}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="thermal-crest-logo h-full w-full object-contain"
            />
          </div>
          <h2
            dir="ltr"
            className={cn(
              'font-black tracking-tight text-black thermal-isolate',
              is58 ? 'text-[12.5px]' : isA4 ? 'text-2xl' : 'text-[15px]'
            )}
          >
            {data.gymName}
          </h2>
        </div>
        {(data.gymAddress || data.gymPhone) && (
          <div className={cn('text-black font-semibold leading-snug', is58 ? 'text-[8px]' : isA4 ? 'text-xs' : 'text-[9.5px]')}>
            {data.gymAddress && <p>{data.gymAddress}</p>}
            {data.gymPhone && (
              <p dir="ltr" className="tabular-nums thermal-isolate">
                {data.gymPhone}
              </p>
            )}
          </div>
        )}
        <p
          className={cn(
            'font-bold text-black',
            is58 ? 'text-[9px]' : isA4 ? 'text-sm' : 'text-[10.5px]'
          )}
        >
          {isVoided ? 'إشعار إلغاء / Avis d’annulation' : 'وصل أداء / Reçu de paiement'}
        </p>

        <div
          className={cn(
            'flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 pt-1',
            is58 ? 'flex-col gap-y-0.5' : ''
          )}
        >
          <span
            dir="ltr"
            className={cn(
              'inline-block border border-black font-black tabular-nums thermal-isolate text-black',
              is58
                ? 'px-1.5 py-[1px] text-[9.5px]'
                : isA4
                  ? 'px-2.5 py-0.5 text-xs'
                  : 'px-2 py-[1px] text-[10.5px]'
            )}
          >
            {isolatedRef}
          </span>
          <span
            dir="ltr"
            className={cn(
              'font-bold tabular-nums thermal-isolate text-black',
              is58 ? 'text-[9px]' : isA4 ? 'text-xs' : 'text-[10.5px]'
            )}
          >
            {data.txDate}
          </span>
        </div>
      </header>

      {/* Member & Service Block (2-column key/value grid with bidi isolation) */}
      <section
        className={cn(
          'thermal-divider-bottom',
          is58 ? 'pb-2 mb-2 space-y-1.5' : isA4 ? 'pb-4 mb-4 space-y-2.5' : 'pb-2.5 mb-2.5 space-y-1.5'
        )}
      >
        {/* Row: Member */}
        <div
          className={cn(
            'grid items-start',
            is58 ? 'grid-cols-1 gap-0' : 'grid-cols-[minmax(0,46%)_minmax(0,54%)] gap-2'
          )}
        >
          <span
            className={cn(
              'font-semibold text-black leading-tight',
              is58 ? 'text-[8.5px]' : isA4 ? 'text-xs' : 'text-[9.5px]'
            )}
          >
            المشترك / Membre
          </span>
          <span
            dir="auto"
            className={cn(
              'font-extrabold text-black break-words thermal-isolate leading-tight',
              !is58 && 'text-end'
            )}
          >
            {data.memberName}
          </span>
        </div>

        {/* Row: Service */}
        <div
          className={cn(
            'grid items-start',
            is58 ? 'grid-cols-1 gap-0' : 'grid-cols-[minmax(0,46%)_minmax(0,54%)] gap-2'
          )}
        >
          <span
            className={cn(
              'font-semibold text-black leading-tight',
              is58 ? 'text-[8.5px]' : isA4 ? 'text-xs' : 'text-[9.5px]'
            )}
          >
            الخدمة / Formule
          </span>
          <span
            dir="auto"
            className={cn(
              'font-extrabold text-black break-words thermal-isolate leading-tight',
              !is58 && 'text-end'
            )}
          >
            {stripIsolates(data.serviceLabel)}
          </span>
        </div>

        {/* Row: Valid Until */}
        <div
          className={cn(
            'grid items-start',
            is58 ? 'grid-cols-1 gap-0' : 'grid-cols-[minmax(0,50%)_minmax(0,50%)] gap-2'
          )}
        >
          <span
            className={cn(
              'font-semibold text-black leading-tight',
              is58 ? 'text-[8.5px]' : isA4 ? 'text-xs' : 'text-[9.5px]'
            )}
          >
            صالح إلى / Valable jusqu’au
          </span>
          <span
            dir="ltr"
            className={cn(
              'font-extrabold tabular-nums text-black thermal-isolate leading-tight',
              !is58 && 'text-end'
            )}
          >
            {data.planEndDate}
          </span>
        </div>

        {/* Row: Insurance */}
        <div
          className={cn(
            'grid items-start',
            is58 ? 'grid-cols-1 gap-0' : 'grid-cols-[minmax(0,46%)_minmax(0,54%)] gap-2'
          )}
        >
          <span
            className={cn(
              'font-semibold text-black leading-tight',
              is58 ? 'text-[8.5px]' : isA4 ? 'text-xs' : 'text-[9.5px]'
            )}
          >
            التأمين / Assurance
          </span>
          <span
            dir="auto"
            className={cn(
              'font-bold text-black break-words thermal-isolate leading-tight',
              !is58 && 'text-end'
            )}
          >
            {cleanInsurance}
          </span>
        </div>
      </section>

      {/* Boxed Amount Callout */}
      <section
        className={cn(
          'border-2 border-black text-center',
          is58 ? 'px-2 py-1.5 mb-2' : isA4 ? 'px-6 py-4 mb-5' : 'px-3 py-2.5 mb-3'
        )}
      >
        <p
          className={cn(
            'font-bold text-black tracking-wide',
            is58 ? 'text-[8.5px] mb-0.5' : isA4 ? 'text-xs mb-1' : 'text-[9.5px] mb-0.5'
          )}
        >
          {isVoided
            ? 'المبلغ الملغى / Montant annulé'
            : 'المبلغ المؤدى / Total payé'}
        </p>
        <p
          dir="ltr"
          className={cn(
            'font-black tabular-nums text-black thermal-isolate leading-none',
            isVoided && 'line-through decoration-2',
            is58 ? 'text-[14px]' : isA4 ? 'text-2xl' : 'text-[18px]'
          )}
        >
          {data.amountText}{' '}
          <span
            className={cn(
              'font-extrabold',
              is58 ? 'text-[10px]' : isA4 ? 'text-base' : 'text-[12px]'
            )}
          >
            MAD / درهم
          </span>
        </p>
      </section>

      {/* Footer Block (Centered) */}
      <footer
        className={cn(
          'text-center thermal-divider-top',
          is58 ? 'pt-2 space-y-1' : isA4 ? 'pt-4 space-y-1.5' : 'pt-2.5 space-y-1'
        )}
      >
        {data.gymHours && (
          <p
            dir="ltr"
            className={cn(
              'font-bold text-black tabular-nums thermal-isolate',
              is58 ? 'text-[8px]' : isA4 ? 'text-xs' : 'text-[9.5px]'
            )}
          >
            {data.gymHours}
          </p>
        )}
        <p
          className={cn(
            'font-extrabold text-black',
            is58 ? 'text-[9.5px]' : isA4 ? 'text-sm' : 'text-[11px]'
          )}
        >
          {data.gymFooterNote || 'مرحبا بك فالقاعة فأي وقت!'}
        </p>
        <p
          className={cn(
            'font-medium text-black leading-snug',
            is58 ? 'text-[7.5px]' : isA4 ? 'text-[11px]' : 'text-[9px]'
          )}
        >
          لأي استفسار تفضل بزيارة مكتب الاستقبال
          <br />
          Pour toute question, passez à l’accueil
        </p>

        {/* Dual B&W QR Footer: WhatsApp + Instagram */}
        <div
          dir="ltr"
          className={cn(
            'flex items-start justify-center border-t border-dashed border-black/60',
            is58 ? 'mt-2 pt-2 gap-2.5' : isA4 ? 'mt-4 pt-4 gap-10' : 'mt-2.5 pt-2.5 gap-5'
          )}
        >
          <div className="flex flex-col items-center gap-1">
            <div className="border border-black bg-white p-1">
              <QRCodeSVG
                value={waQrUrl}
                size={qrSize}
                level="M"
                fgColor="#000000"
                bgColor="#ffffff"
              />
            </div>
            <span
              className={cn(
                'font-black text-black leading-none',
                is58 ? 'text-[7px]' : isA4 ? 'text-[10px]' : 'text-[8px]'
              )}
            >
              WhatsApp
            </span>
            <span
              className={cn(
                'font-semibold tabular-nums text-black leading-none thermal-isolate',
                is58 ? 'text-[6px]' : isA4 ? 'text-[9px]' : 'text-[7px]'
              )}
            >
              {data.gymPhone || GYM_CONTACT.whatsappDisplay}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="border border-black bg-white p-1">
              <QRCodeSVG
                value={GYM_CONTACT.instagramUrl}
                size={qrSize}
                level="M"
                fgColor="#000000"
                bgColor="#ffffff"
              />
            </div>
            <span
              className={cn(
                'font-black text-black leading-none',
                is58 ? 'text-[7px]' : isA4 ? 'text-[10px]' : 'text-[8px]'
              )}
            >
              Instagram
            </span>
            <span
              className={cn(
                'font-semibold text-black leading-none thermal-isolate',
                is58 ? 'text-[6px]' : isA4 ? 'text-[9px]' : 'text-[7px]'
              )}
            >
              {GYM_CONTACT.instagramHandle}
            </span>
          </div>
        </div>

        <p
          dir="ltr"
          className={cn(
            'font-semibold tracking-wider text-black pt-1 thermal-isolate',
            is58 ? 'text-[7px]' : isA4 ? 'text-[10px]' : 'text-[8px]'
          )}
        >
          Generated by Akhlij
        </p>
      </footer>

      {/* Bottom Voided Stamp */}
      {isVoided && (
        <div
          className={cn(
            'flex justify-center',
            is58 ? 'mt-2' : isA4 ? 'mt-4' : 'mt-2.5'
          )}
        >
          <div
            className={cn(
              'thermal-void-stamp border-2 border-black text-black font-black tracking-wider text-center -rotate-3 uppercase',
              is58 ? 'px-2 py-0.5 text-[10px]' : isA4 ? 'px-6 py-1.5 text-base' : 'px-3.5 py-1 text-[12px]'
            )}
          >
            <span className="thermal-isolate">ملغى</span>
            <span className="mx-1.5">/</span>
            <span className="thermal-isolate" dir="ltr">
              ANNULÉ
            </span>
          </div>
        </div>
      )}
    </article>
  );
};
