import React from 'react';
import { Dumbbell, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Language, MemberWithSummary } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatDisplayDate, getSportDisplayName } from '@/lib/business-logic';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MemberAvatar } from '@/components/shared/MemberAvatar';

interface MemberCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberWithSummary | null;
  lang: Language;
  t: Translations;
}

export const MemberCardModal: React.FC<MemberCardModalProps> = ({
  open,
  onOpenChange,
  member,
  lang,
  t,
}) => {
  if (!member) return null;

  const sportLabel = getSportDisplayName(member.sportPlan, lang);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="no-print">
          <DialogTitle>{t.card.title}</DialogTitle>
          <DialogDescription>{t.card.subtitle}</DialogDescription>
        </DialogHeader>

        {/* Printable CR80 Member ID Card */}
        <div className="print-only-portal flex justify-center py-2">
          <div
            className="print-member-card relative w-full max-w-[360px] rounded-2xl border border-emerald-700/20 bg-white overflow-hidden shadow-md"
            style={{ aspectRatio: '85.6 / 54' }}
          >
            {/* Gradient Emerald/Teal Header Band */}
            <div className="flex items-center justify-between bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/20">
                  <Dumbbell className="h-3.5 w-3.5" />
                </div>
                <div className="leading-tight min-w-0">
                  <p className="text-xs font-bold truncate">الجمعية الرياضية اخليج</p>
                  <p className="text-[9px] text-emerald-50 truncate">Salle de sport Akhlij · Ourika</p>
                </div>
              </div>
              <span className="font-num text-[11px] font-bold bg-white/20 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                {member.memberCode}
              </span>
            </div>

            {/* Card Body */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 h-[calc(100%-46px)]">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <MemberAvatar
                  name={member.fullName}
                  photoBase64={member.photoBase64}
                  colorBadge={member.sportPlan?.colorBadge ?? 'emerald'}
                  size="lg"
                  className="rounded-xl h-13 w-13"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-slate-900 leading-snug truncate">
                    {member.fullName}
                  </p>
                  <p className="text-[10px] font-semibold text-indigo-700 truncate">
                    {sportLabel} · {t.ageGroups[member.ageGroup]}
                  </p>
                  <p className="font-num text-[10px] text-slate-500" dir="ltr">
                    {member.phone}
                  </p>
                  <div className="pt-1 text-[10px] text-slate-500">
                    <span>{t.card.validUntil}: </span>
                    <span className="font-num font-bold text-emerald-700">
                      {formatDisplayDate(member.latestPayment?.endDate, lang)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Offline SVG QR Code encoding memberCode */}
              <div className="flex flex-col items-center shrink-0 rounded-xl border border-slate-200 bg-white p-1.5">
                <QRCodeSVG
                  value={member.memberCode}
                  size={70}
                  level="M"
                  fgColor="#0f172a"
                  bgColor="#ffffff"
                />
                <span className="font-num text-[9px] font-bold text-slate-600 mt-1">
                  {member.memberCode}
                </span>
              </div>
            </div>
          </div>
        </div>

        <p className="no-print text-center text-xs text-slate-500">{t.card.scanHint}</p>

        <DialogFooter className="no-print">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.common.close}
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>{t.card.printCard}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
