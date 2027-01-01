import React, { useRef, useState } from 'react';
import {
  Download,
  Loader2,
  MessageCircle,
  Printer,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import type { Language, MemberWithSummary } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  formatDisplayDate,
  formatMoroccanPhoneForWhatsApp,
  getSportDisplayName,
  isPlausiblePhone,
} from '@/lib/business-logic';
import { useGymSettings } from '@/lib/gym-settings';
import { GYM_COLORS, GYM_CONTACT, GYM_NAMES, LOGO_SRC } from '@/config/gym';
import {
  detectSportPackKind,
  type SportPackKind,
} from '@/components/sports/SportPackVisuals';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface MemberCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  lang: Language;
  t: Translations;
}

const PACK_BADGE_LABELS: Record<SportPackKind, { ar: string; fr: string }> = {
  musculation: { ar: 'كمال الأجسام', fr: 'Musculation' },
  martial_adults: { ar: 'فنون القتال', fr: 'Arts Martiaux' },
  martial_kids: { ar: 'أطفال · فنون القتال', fr: 'Enfants' },
  combo: { ar: 'اشتراك شامل', fr: 'Accès Complet' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

export const MemberCardModal: React.FC<MemberCardModalProps> = ({
  open,
  onOpenChange,
  member,
  lang,
  t,
}) => {
  const { settings: gymSettings } = useGymSettings();
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const [savingPng, setSavingPng] = useState(false);

  if (!member) return null;

  const isAr = lang === 'ar';
  const sportLabel = getSportDisplayName(member.sportPlan, lang);
  const packKind: SportPackKind = member.sportPlan
    ? detectSportPackKind(member.sportPlan)
    : 'musculation';
  const packBadgeText = PACK_BADGE_LABELS[packKind][lang];
  const expiryText = formatDisplayDate(member.latestPayment?.endDate, lang);
  const gymPhone = (gymSettings.phone || '').trim() || GYM_CONTACT.whatsappDisplay;

  const buildShareCardText = (): string => {
    if (isAr) {
      return [
        `بطاقة العضوية — ${GYM_NAMES.fr}`,
        GYM_NAMES.ar,
        '',
        `• المشترك: ${member.fullName}`,
        `• رمز العضو: ${member.memberCode}`,
        `• الصنف: ${packBadgeText} (${sportLabel})`,
        `• صالحة إلى غاية: ${expiryText}`,
        '',
        `للتواصل / واتساب: ${gymPhone}`,
      ].join('\n');
    }
    return [
      `Carte Membre — ${GYM_NAMES.fr}`,
      GYM_NAMES.ar,
      '',
      `• Membre : ${member.fullName}`,
      `• Code : ${member.memberCode}`,
      `• Formule : ${packBadgeText} (${sportLabel})`,
      `• Valide jusqu’au : ${expiryText}`,
      '',
      `Contact / WhatsApp : ${gymPhone}`,
    ].join('\n');
  };

  const hasPhone = isPlausiblePhone(member.phone || '');
  const shareCardText = buildShareCardText();
  const waShareUrl = hasPhone
    ? `https://wa.me/${formatMoroccanPhoneForWhatsApp(member.phone)}?text=${encodeURIComponent(shareCardText)}`
    : '';

  const handleCopyCardShare = async () => {
    try {
      await navigator.clipboard.writeText(shareCardText);
      toast.success(
        isAr
          ? 'لا يوجد رقم هاتف — تم نسخ بطاقة العضو النصية'
          : 'Pas de téléphone — texte de la carte copié'
      );
    } catch {
      toast.error(isAr ? 'تعذر نسخ البيانات' : 'Impossible de copier');
    }
  };

  const handleSavePng = async () => {
    if (savingPng) return;
    setSavingPng(true);
    try {
      const width = 1020;
      const height = 640;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Deep Navy Crest Background (#12153B -> #0B0E2A gradient)
      drawRoundedRect(ctx, 0, 0, width, height, 42);
      ctx.clip();

      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, GYM_COLORS.navy);
      bgGrad.addColorStop(0.55, '#171B4D');
      bgGrad.addColorStop(1, '#0B0E28');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle radial gold glow corner
      const glow = ctx.createRadialGradient(width - 140, 120, 20, width - 140, 120, 420);
      glow.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
      glow.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Faint crest watermark
      let crestImg: HTMLImageElement | null = null;
      try {
        crestImg = await loadImage(LOGO_SRC);
        ctx.save();
        ctx.globalAlpha = 0.11;
        ctx.drawImage(crestImg, width * 0.5 - 230, height * 0.5 - 230, 460, 460);
        ctx.restore();
      } catch {
        // Proceed smoothly even if watermark fails to load
      }

      // Metallic Gold outer border
      drawRoundedRect(ctx, 18, 18, width - 36, height - 36, 32);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.72)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Header Band separator
      ctx.fillStyle = 'rgba(212, 175, 55, 0.10)';
      ctx.fillRect(20, 20, width - 40, 140);
      ctx.beginPath();
      ctx.moveTo(48, 160);
      ctx.lineTo(width - 48, 160);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Header Crest Icon inside clean white rounded frame
      if (crestImg) {
        ctx.save();
        drawRoundedRect(ctx, 56, 44, 92, 92, 20);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
        ctx.lineWidth = 3;
        ctx.stroke();
        drawRoundedRect(ctx, 64, 52, 76, 76, 14);
        ctx.clip();
        ctx.drawImage(crestImg, 64, 52, 76, 76);
        ctx.restore();
      }

      // Brand Wordmark (public brand only — never owner personal name)
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 38px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(GYM_NAMES.fr, 172, 54);

      ctx.fillStyle = GYM_COLORS.gold;
      ctx.font = '700 24px Cairo, Arial, sans-serif';
      ctx.fillText(GYM_NAMES.ar, 172, 102);

      // Member code pill top-right
      const codeText = member.memberCode;
      ctx.font = '800 26px Inter, monospace';
      const codeWidth = Math.max(170, ctx.measureText(codeText).width + 44);
      drawRoundedRect(ctx, width - 56 - codeWidth, 64, codeWidth, 54, 14);
      ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
      ctx.fill();
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#F5DC7F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(codeText, width - 56 - codeWidth / 2, 92);

      // Member Info Block (left side)
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      ctx.fillStyle = '#D4AF37';
      ctx.font = '700 20px Inter, Arial, sans-serif';
      ctx.fillText(isAr ? 'بطاقة العضو' : 'CARTE MEMBRE', 60, 200);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 44px Cairo, Inter, Arial, sans-serif';
      const safeName =
        member.fullName.length > 26
          ? `${member.fullName.slice(0, 25)}…`
          : member.fullName;
      ctx.fillText(safeName, 60, 236);

      // Pack Badge pill
      ctx.font = '800 24px Cairo, Inter, Arial, sans-serif';
      const badgeW = Math.max(210, ctx.measureText(packBadgeText).width + 48);
      drawRoundedRect(ctx, 60, 314, badgeW, 50, 14);
      ctx.fillStyle = '#D4AF37';
      ctx.fill();
      ctx.fillStyle = '#12153B';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(packBadgeText, 60 + badgeW / 2, 340);

      // Sport subtitle
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = '600 24px Cairo, Inter, Arial, sans-serif';
      ctx.fillText(`${sportLabel} · ${t.ageGroups[member.ageGroup]}`, 60, 386);

      // Expiry Date block
      ctx.fillStyle = '#D4AF37';
      ctx.font = '700 20px Cairo, Inter, Arial, sans-serif';
      ctx.fillText(isAr ? 'صالحة إلى غاية' : 'VALABLE JUSQU’AU', 60, 456);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 34px Inter, Arial, sans-serif';
      ctx.fillText(expiryText, 60, 488);

      // Bottom footer contact line
      ctx.fillStyle = 'rgba(212, 175, 55, 0.78)';
      ctx.font = '600 20px Inter, Arial, sans-serif';
      ctx.fillText(`WhatsApp: ${gymPhone}  ·  ${GYM_CONTACT.instagramHandle}`, 60, 566);

      // Serialize live QRCodeSVG onto Canvas (right side)
      const svgEl = qrContainerRef.current?.querySelector('svg');
      drawRoundedRect(ctx, width - 310, 214, 248, 286, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 4;
      ctx.stroke();

      if (svgEl) {
        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(svgEl);
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const blobUrl = URL.createObjectURL(svgBlob);
        try {
          const qrImg = await loadImage(blobUrl);
          ctx.drawImage(qrImg, width - 290, 232, 208, 208);
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      }

      ctx.fillStyle = '#12153B';
      ctx.font = '900 24px Inter, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(member.memberCode, width - 186, 468);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png', 1)
      );
      if (!blob) throw new Error('PNG export failed');

      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `akhlij-card-${member.memberCode.replace(/[^a-zA-Z0-9_-]/g, '')}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);

      toast.success(
        isAr ? 'تم حفظ بطاقة العضو بصيغة PNG ✓' : 'Carte membre enregistrée en PNG ✓'
      );
    } catch {
      toast.error(
        isAr ? 'تعذر حفظ الصورة حالياً' : 'Impossible d’enregistrer l’image'
      );
    } finally {
      setSavingPng(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="no-print">
          <DialogTitle>
            {isAr ? 'بطاقة العضو الرقمية' : 'Carte Membre Digitale'}
          </DialogTitle>
          <DialogDescription>{t.card.subtitle}</DialogDescription>
        </DialogHeader>

        {/* Printable CR80 Digital Member Card — Navy (#12153B) & Gold (#D4AF37) */}
        <div className="print-only-portal flex justify-center py-2">
          <div
            className="print-member-card relative w-full max-w-[380px] rounded-2xl border-2 border-[#D4AF37]/80 bg-gradient-to-br from-[#12153B] via-[#171B4D] to-[#0B0E28] text-white overflow-hidden shadow-xl"
            style={{ aspectRatio: '85.6 / 54' }}
          >
            {/* Subtle Gold Corner Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#D4AF37]/20 blur-2xl"
            />

            {/* Faint Crest Watermark */}
            <img
              src={LOGO_SRC}
              alt=""
              aria-hidden="true"
              loading="eager"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 m-auto h-40 w-40 object-contain opacity-[0.12] select-none"
            />

            {/* Card Header Band */}
            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-8 w-8 shrink-0 overflow-hidden rounded-xl border border-[#D4AF37]/50 bg-white/95 p-0.5 shadow-sm">
                  <img
                    src={LOGO_SRC}
                    alt={GYM_NAMES.fr}
                    loading="eager"
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-lg object-contain"
                  />
                </span>
                <div className="leading-tight min-w-0">
                  <p dir="ltr" className="text-[11px] font-black text-white truncate">
                    {GYM_NAMES.fr}
                  </p>
                  <p dir="rtl" className="text-[9px] font-bold text-[#D4AF37] truncate">
                    {GYM_NAMES.ar}
                  </p>
                </div>
              </div>
              <span
                dir="ltr"
                className="font-num text-[10px] font-black text-[#F5DC7F] border border-[#D4AF37]/70 bg-[#D4AF37]/15 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0"
              >
                {member.memberCode}
              </span>
            </div>

            {/* Card Body */}
            <div className="relative z-10 flex items-center justify-between gap-3 px-3.5 py-2.5 h-[calc(100%-46px)]">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[14px] font-black text-white leading-tight truncate">
                  {member.fullName}
                </p>

                <span className="inline-flex items-center rounded-md bg-[#D4AF37] px-2 py-0.5 text-[9.5px] font-black text-[#12153B] leading-none">
                  {packBadgeText}
                </span>

                <p className="text-[10px] font-semibold text-white/80 truncate">
                  {sportLabel} · {t.ageGroups[member.ageGroup]}
                </p>

                <div className="pt-0.5 text-[9.5px] leading-tight">
                  <span className="text-[#D4AF37] font-bold">
                    {t.card.validUntil}:{' '}
                  </span>
                  <span className="font-num tabular-nums font-black text-white">
                    {expiryText}
                  </span>
                </div>

                <p
                  dir="ltr"
                  className="text-[8.5px] font-semibold text-[#D4AF37]/85 truncate"
                >
                  {gymPhone}
                </p>
              </div>

              {/* Offline SVG QR Code encoding memberCode */}
              <div
                ref={qrContainerRef}
                className="flex flex-col items-center shrink-0 rounded-xl border-2 border-[#D4AF37] bg-white p-1.5 shadow-md"
              >
                <QRCodeSVG
                  value={member.memberCode}
                  size={68}
                  level="M"
                  fgColor="#12153B"
                  bgColor="#ffffff"
                />
                <span
                  dir="ltr"
                  className="font-num text-[8.5px] font-black text-[#12153B] mt-1 leading-none"
                >
                  {member.memberCode}
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className="no-print text-center text-xs text-[var(--text-muted)]">
          {t.card.scanHint}
        </p>

        {/* Share & Export Actions: Save PNG + WhatsApp Text Share + Print */}
        <div className="no-print grid grid-cols-2 gap-2">
          <Button
            type="button"
            onClick={() => void handleSavePng()}
            disabled={savingPng}
            className="bg-[#12153B] text-[#F5DC7F] border border-[#D4AF37]/70 hover:bg-[#1B2058] font-extrabold"
          >
            {savingPng ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{isAr ? 'حفظ PNG' : 'Enregistrer PNG'}</span>
          </Button>

          {hasPhone ? (
            <Button
              variant="whatsapp"
              asChild
              className="font-extrabold"
            >
              <a
                href={waShareUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{isAr ? 'مشاركة واتساب' : 'WhatsApp'}</span>
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              variant="whatsapp"
              onClick={() => void handleCopyCardShare()}
              className="font-extrabold"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{isAr ? 'نسخ البطاقة' : 'Copier la carte'}</span>
            </Button>
          )}
        </div>

        <DialogFooter className="no-print">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.common.close}
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>{t.card.printCard}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
