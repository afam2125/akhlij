import React, { useMemo } from 'react';
import { Printer } from 'lucide-react';
import type { Expense, Language, Payment } from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { formatDateTime, formatDisplayDate, formatMAD } from '@/lib/business-logic';
import {
  computeExpenseBucketsSummary,
  getExpenseBucketMeta,
  type ExpenseBucket,
} from '@/lib/expense-buckets';
import { GYM_NAMES, LOGO_SRC } from '@/config/gym';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface ExpenseReportA4ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payments: Payment[];
  expenses: Expense[];
  periodLabel: string;
  lang: Language;
  t: Translations;
}

const BUCKET_ORDER: ExpenseBucket[] = ['operating', 'staff', 'owner_withdrawal'];

export const ExpenseReportA4Modal: React.FC<ExpenseReportA4ModalProps> = ({
  open,
  onOpenChange,
  payments,
  expenses,
  periodLabel,
  lang,
  t,
}) => {
  const isAr = lang === 'ar';

  const summary = useMemo(
    () => computeExpenseBucketsSummary(payments, expenses),
    [payments, expenses]
  );

  const printedAt = useMemo(
    () => formatDateTime(new Date().toISOString(), lang),
    [open, lang]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={isAr ? 'rtl' : 'ltr'}
        className="max-w-3xl print:max-w-none print:border-0 print:bg-white print:p-0 print:shadow-none print:static print:translate-x-0 print:translate-y-0"
      >
        <DialogHeader className="no-print">
          <DialogTitle>
            {isAr ? 'تقرير المصاريف والربح الحقيقي (A4)' : 'Rapport financier & dépenses (A4)'}
          </DialogTitle>
          <DialogDescription>
            {isAr
              ? 'نسخة منظمة وجاهزة للطباعة أو الحفظ بصيغة PDF.'
              : 'Version structurée prête à imprimer ou enregistrer en PDF.'}
          </DialogDescription>
        </DialogHeader>

        <div className="print-only-portal print-receipt-a4 rounded-2xl border border-slate-200 bg-white text-slate-900 p-5 sm:p-8 space-y-6 text-sm">
          {/* Report Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div className="flex items-center gap-3">
              <img
                src={LOGO_SRC}
                alt={GYM_NAMES.fr}
                width={48}
                height={48}
                loading="eager"
                referrerPolicy="no-referrer"
                className="thermal-crest-logo h-12 w-12 rounded-lg border border-slate-300 object-contain bg-white shrink-0"
              />
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {isAr ? GYM_NAMES.ar : GYM_NAMES.fr}
                </h2>
                <p className="text-xs font-semibold text-slate-500 mt-0.5">
                  {isAr
                    ? 'تقرير فصل مصاريف التسيير، رواتب الطاقم، وسحوبات المالك'
                    : 'Ventilation des charges, salaires/avances et retraits propriétaire'}
                </p>
              </div>
            </div>
            <div className="text-end space-y-0.5 font-num tabular-nums text-xs text-slate-600">
              <p className="font-bold text-slate-900">{periodLabel}</p>
              <p>{isAr ? `تاريخ الطباعة: ${printedAt}` : `Imprimé le : ${printedAt}`}</p>
            </div>
          </div>

          {/* Summary Formula Table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-200">
                <tr className="bg-slate-50">
                  <td className="py-2.5 px-4 font-bold text-slate-700">
                    {isAr ? 'السيولة المقبوضة (المداخيل الفعلية)' : 'Cash encaissé (revenus réels)'}
                  </td>
                  <td className="py-2.5 px-4 text-end font-num tabular-nums font-extrabold text-emerald-700 whitespace-nowrap">
                    +{formatMAD(summary.collectedCashMAD)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-700">
                    {isAr ? '− مصاريف التسيير' : '− Charges d’exploitation'}
                  </td>
                  <td className="py-2.5 px-4 text-end font-num tabular-nums font-bold text-rose-700 whitespace-nowrap">
                    −{formatMAD(summary.operatingMAD)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-700">
                    {isAr ? '− رواتب وتسبيقات الطاقم' : '− Salaires & avances équipe'}
                  </td>
                  <td className="py-2.5 px-4 text-end font-num tabular-nums font-bold text-sky-700 whitespace-nowrap">
                    −{formatMAD(summary.staffMAD)}
                  </td>
                </tr>
                <tr className="bg-emerald-50/70">
                  <td className="py-3 px-4 font-extrabold text-slate-900">
                    {isAr ? 'الربح الحقيقي (بعد التسيير والطاقم)' : 'Bénéfice réel (hors retraits)'}
                  </td>
                  <td className="py-3 px-4 text-end font-num tabular-nums text-base font-extrabold text-emerald-800 whitespace-nowrap">
                    {summary.realProfitMAD < 0 ? '−' : ''}
                    {formatMAD(Math.abs(summary.realProfitMAD))}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-semibold text-slate-700">
                    {isAr ? '− سحب المالك' : '− Retraits propriétaire'}
                  </td>
                  <td className="py-2.5 px-4 text-end font-num tabular-nums font-bold text-amber-700 whitespace-nowrap">
                    −{formatMAD(summary.ownerWithdrawalMAD)}
                  </td>
                </tr>
                <tr className="bg-slate-900 text-white">
                  <td className="py-3 px-4 font-extrabold">
                    {isAr ? 'المتبقي في الصندوق' : 'Reste en caisse'}
                  </td>
                  <td className="py-3 px-4 text-end font-num tabular-nums text-base font-extrabold whitespace-nowrap">
                    {summary.cashRemainingInDrawerMAD < 0 ? '−' : ''}
                    {formatMAD(Math.abs(summary.cashRemainingInDrawerMAD))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Grouped Breakdown Sections */}
          <div className="space-y-4">
            {BUCKET_ORDER.map((bucket) => {
              const meta = getExpenseBucketMeta(bucket, lang);
              const rows = summary.grouped[bucket]
                .slice()
                .sort((a, b) => b.spentAt.localeCompare(a.spentAt));
              const subtotal =
                bucket === 'staff'
                  ? summary.staffMAD
                  : bucket === 'owner_withdrawal'
                    ? summary.ownerWithdrawalMAD
                    : summary.operatingMAD;

              return (
                <section
                  key={bucket}
                  className="rounded-xl border border-slate-200 overflow-hidden break-inside-avoid"
                >
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border-b border-slate-200 px-4 py-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${meta.printBadgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-num tabular-nums text-xs font-bold text-slate-500">
                        ({rows.length})
                      </span>
                    </div>
                    <span className="font-num tabular-nums text-xs font-extrabold text-slate-900">
                      −{formatMAD(subtotal)}
                    </span>
                  </div>

                  {rows.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-slate-400">
                      {isAr
                        ? 'لا توجد عمليات مسجلة في هذه الفئة.'
                        : 'Aucune opération dans cette catégorie.'}
                    </p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead className="bg-white border-b border-slate-100 text-slate-500">
                        <tr>
                          <th className="py-2 px-4 text-start font-bold">{t.common.date}</th>
                          <th className="py-2 px-4 text-start font-bold">
                            {t.reports.colSportCategory}
                          </th>
                          <th className="py-2 px-4 text-start font-bold">{t.common.notes}</th>
                          <th className="py-2 px-4 text-end font-bold">{t.reports.colAmount}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map((exp) => (
                          <tr key={exp.id ?? exp.spentAt}>
                            <td className="py-2 px-4 font-num tabular-nums text-slate-600 whitespace-nowrap">
                              {formatDisplayDate(exp.date, lang)}
                            </td>
                            <td className="py-2 px-4 font-semibold text-slate-800 whitespace-nowrap">
                              {t.expenseCategories[exp.category]}
                            </td>
                            <td className="py-2 px-4 text-slate-700">{exp.note || '—'}</td>
                            <td className="py-2 px-4 text-end font-num tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              −{formatMAD(exp.amountMAD)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              );
            })}
          </div>

          <p className="pt-2 text-center text-[11px] text-slate-400 border-t border-slate-200">
            {isAr
              ? 'لا يشمل هذا التقرير العمليات الملغاة أو المبالغ غير المدفوعة (الباقي في الذمة).'
              : 'Ce rapport exclut les opérations annulées ainsi que les soldes impayés (reste à payer).'}
          </p>
        </div>

        <DialogFooter className="no-print">
          <Button type="button" variant="outline" size="touch" onClick={() => onOpenChange(false)}>
            {t.common.close}
          </Button>
          <Button
            type="button"
            size="touch"
            onClick={() => {
              void (async () => {
                const imgs = Array.from(document.querySelectorAll('.print-receipt-a4 img')) as HTMLImageElement[];
                await Promise.all(
                  imgs.map(async (img) => {
                    if (!img.complete) {
                      await new Promise<void>((resolve) => {
                        const timer = window.setTimeout(resolve, 2500);
                        img.addEventListener('load', () => { window.clearTimeout(timer); resolve(); }, { once: true });
                        img.addEventListener('error', () => { window.clearTimeout(timer); resolve(); }, { once: true });
                      });
                    }
                    if (typeof img.decode === 'function') {
                      try {
                        await img.decode();
                      } catch {
                        // ignore decode edge cases
                      }
                    }
                  })
                );
                window.print();
              })();
            }}
          >
            <Printer className="h-4.5 w-4.5" />
            <span>{isAr ? 'طباعة / حفظ PDF' : 'Imprimer / PDF'}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
