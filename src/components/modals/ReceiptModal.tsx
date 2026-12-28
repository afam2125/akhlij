import React, { useState } from 'react';
import { Printer, Receipt as ReceiptIcon } from 'lucide-react';
import type { Language, Member, Payment, SportPlan } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import {
  formatDateTime,
  formatDisplayDate,
  formatMAD,
  getSportDisplayName,
} from '@/lib/business-logic';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
  t,
}) => {
  const [format, setFormat] = useState<'thermal' | 'a4'>('thermal');

  if (!payment || !member) return null;

  const sportPlan = sportsPlans.find((sp) => sp.id === payment.sportPlanId) ?? null;
  const sportLabel = getSportDisplayName(sportPlan, lang);
  const receiptNo = `AKH-R${String(payment.id ?? 0).padStart(4, '0')}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={format === 'a4' ? 'max-w-2xl' : 'max-w-md'}>
        <DialogHeader className="no-print">
          <DialogTitle className="flex items-center gap-2">
            <ReceiptIcon className="h-5 w-5 text-emerald-600" />
            <span>{t.receipt.title}</span>
          </DialogTitle>
          <DialogDescription>
            <span className="font-num">{receiptNo}</span> · {member.fullName}
          </DialogDescription>
        </DialogHeader>

        {/* Format Toggle (Thermal 80mm / A4) */}
        <div className="no-print flex items-center gap-1 rounded-xl bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setFormat('thermal')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              format === 'thermal'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.receipt.thermalLabel}
          </button>
          <button
            type="button"
            onClick={() => setFormat('a4')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              format === 'a4'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.receipt.a4Label}
          </button>
        </div>

        {/* Printable Receipt Surface */}
        <div
          className={`print-only-portal rounded-2xl border border-slate-200 bg-white text-slate-900 ${
            format === 'thermal'
              ? 'print-receipt-thermal mx-auto w-full max-w-[320px] p-5 text-xs'
              : 'print-receipt-a4 w-full p-8 text-sm'
          }`}
        >
          {/* Header */}
          <div className="text-center pb-4 border-b border-dashed border-slate-300">
            <h2 className={format === 'a4' ? 'text-xl font-bold' : 'text-base font-bold'}>
              الجمعية الرياضية اخليج
            </h2>
            <p className="text-slate-600 font-medium">Salle de sport Akhlij</p>
            <p className="text-[11px] text-slate-500 mt-1">
              دوار اخليج، أوريكا 42450 · Douar Akhlij, Ourika
            </p>
          </div>

          {/* Receipt Meta */}
          <div className="py-4 space-y-2 border-b border-dashed border-slate-300">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.receiptNumber}</span>
              <span className="font-num font-bold">{receiptNo}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.paidAt}</span>
              <span className="font-num">{formatDateTime(payment.paidAt, lang)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.member}</span>
              <span className="font-bold text-end">{member.fullName}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.common.memberCode}</span>
              <span className="font-num font-semibold">{member.memberCode}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.common.phone}</span>
              <span className="font-num" dir="ltr">
                {member.phone}
              </span>
            </div>
          </div>

          {/* Subscription Details */}
          <div className="py-4 space-y-2 border-b border-dashed border-slate-300">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.sport}</span>
              <span className="font-bold text-end">{sportLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.category}</span>
              <span className="font-semibold">{t.ageGroups[member.ageGroup]}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.plan}</span>
              <span className="font-medium">{t.plans[payment.planDuration]}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.period}</span>
              <span className="font-num text-end">
                {formatDisplayDate(payment.startDate, lang)} → {formatDisplayDate(payment.endDate, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500">{t.receipt.method}</span>
              <span>{t.methods[payment.paymentMethod]}</span>
            </div>
            {payment.paymentType && payment.paymentType !== 'FULL' && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-500">
                  {lang === 'ar' ? 'نوع الأداء' : 'Type de paiement'}
                </span>
                <span className="font-bold">
                  {payment.paymentType === 'BALANCE_SETTLEMENT'
                    ? lang === 'ar'
                      ? 'تسوية الرصيد'
                      : 'Règlement du solde'
                    : lang === 'ar'
                      ? 'دفع جزئي'
                      : 'Paiement partiel'}
                </span>
              </div>
            )}
            {typeof payment.planPriceMAD === 'number' &&
              payment.planPriceMAD !== payment.amountMAD && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">
                    {lang === 'ar' ? 'ثمن الاشتراك المتفق عليه' : 'Prix convenu'}
                  </span>
                  <span className="font-num font-semibold">{formatMAD(payment.planPriceMAD)}</span>
                </div>
              )}
            {payment.notes && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-500">{t.common.notes}</span>
                <span className="text-end text-slate-700">{payment.notes}</span>
              </div>
            )}
          </div>

          {/* Total Paid */}
          <div className="py-4 flex items-center justify-between">
            <span className="font-bold text-slate-900">{t.receipt.amountPaid}</span>
            <span
              className={`font-num font-bold text-emerald-700 ${
                format === 'a4' ? 'text-2xl' : 'text-lg'
              }`}
            >
              {formatMAD(payment.amountMAD)}
            </span>
          </div>

          {format === 'a4' && (
            <div className="mt-8 pt-6 border-t border-slate-200 flex items-end justify-between text-xs text-slate-500">
              <span>{t.receipt.footerNote}</span>
              <div className="text-center min-w-[140px]">
                <div className="h-12 border-b border-dashed border-slate-300 mb-1" />
                <span>{t.receipt.signature}</span>
              </div>
            </div>
          )}

          {format === 'thermal' && (
            <p className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300 leading-relaxed">
              {t.receipt.footerNote}
            </p>
          )}
        </div>

        <DialogFooter className="no-print">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t.common.close}
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>{t.receipt.printNow}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
