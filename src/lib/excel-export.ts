import * as XLSX from 'xlsx-js-style';
import type { CashCloseout, Language } from '@/types/gym';
import { formatDateTime, formatDisplayDate } from './business-logic';
import { triggerBlobDownload } from './utils';

export interface ExcelLedgerRow {
  timestamp: string;
  kind: 'in' | 'out';
  description: string;
  categoryLabel: string;
  detailLabel: string;
  amountMAD: number;
  notes: string;
}

export interface ExcelReportPayload {
  startDate: string;
  endDate: string;
  lang: Language;
  totalRevenue: number;
  totalExpenses: number;
  netCash: number;
  cumulativeVariance: number;
  paymentsCount: number;
  expensesCount: number;
  checkinsCount: number;
  closeouts: CashCloseout[];
  ledgerRows: ExcelLedgerRow[];
}

const MAD_NUM_FMT = '0.00 "MAD"';
const INT_NUM_FMT = '#,##0';

const THIN_BORDER = {
  top: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  left: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  right: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
};

const HEADER_BORDER = {
  top: { style: 'medium' as const, color: { rgb: '0F172A' } },
  bottom: { style: 'medium' as const, color: { rgb: 'A3E635' } },
  left: { style: 'thin' as const, color: { rgb: '334155' } },
  right: { style: 'thin' as const, color: { rgb: '334155' } },
};

const TOTAL_BORDER = {
  top: { style: 'medium' as const, color: { rgb: '0F172A' } },
  bottom: { style: 'medium' as const, color: { rgb: '0F172A' } },
  left: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
  right: { style: 'thin' as const, color: { rgb: 'CBD5E1' } },
};

const TITLE_STYLE: XLSX.CellStyle = {
  font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'A3E635' } },
  fill: { patternType: 'solid', fgColor: { rgb: '0F172A' } },
  alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
};

const SUBTITLE_STYLE: XLSX.CellStyle = {
  font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: '334155' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
  alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
  border: { bottom: { style: 'thin', color: { rgb: 'CBD5E1' } } },
};

const HEADER_STYLE: XLSX.CellStyle = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '1E293B' } },
  alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
  border: HEADER_BORDER,
};

const EMPTY_NOTICE_STYLE: XLSX.CellStyle = {
  font: { name: 'Calibri', sz: 11, italic: true, color: { rgb: '64748B' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F8FAFC' } },
  alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
  border: THIN_BORDER,
};

function makeCell(
  value: string | number,
  opts?: {
    type?: 's' | 'n';
    formula?: string;
    numFmt?: string;
    style?: XLSX.CellStyle;
  }
): XLSX.CellObject {
  const isNum = opts?.type === 'n' || typeof value === 'number';
  const cell: XLSX.CellObject = {
    t: isNum ? 'n' : 's',
    v: value,
    s: opts?.style,
  };
  if (opts?.formula) {
    cell.f = opts.formula;
  }
  if (opts?.numFmt) {
    cell.z = opts.numFmt;
  }
  return cell;
}

function setCell(ws: XLSX.WorkSheet, row: number, col: number, cell: XLSX.CellObject): void {
  const ref = XLSX.utils.encode_cell({ r: row, c: col });
  ws[ref] = cell;
}

function computeColWidths(rows: Array<Array<string | number>>, mins: number[], maxWidth = 44): XLSX.ColInfo[] {
  const colCount = mins.length;
  return Array.from({ length: colCount }, (_, colIdx) => {
    let maxLen = mins[colIdx];
    for (const row of rows) {
      const val = row[colIdx];
      if (val !== undefined && val !== null) {
        const len = String(val).length;
        if (len > maxLen) maxLen = len;
      }
    }
    return { wch: Math.min(maxWidth, maxLen + 4) };
  });
}

function applySheetMeta(ws: XLSX.WorkSheet, rowCount: number, colCount: number, lang: Language): void {
  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(0, rowCount - 1), c: Math.max(0, colCount - 1) },
  });
  // Support RTL view cleanly for Arabic mode while preserving Excel print readiness
  (ws as Record<string, unknown>)['!views'] = [
    { rightToLeft: lang === 'ar', showGridLines: true },
  ];
  ws['!margins'] = {
    left: 0.4,
    right: 0.4,
    top: 0.5,
    bottom: 0.5,
    header: 0.25,
    footer: 0.25,
  };
}

/**
 * Generates and downloads a styled 3-sheet Excel (.xlsx) report for the selected period:
 *   1. Résumé (KPI totals)
 *   2. Clôtures de caisse (Date | Fond ouv. | Attendu | Réel | Écart | Notes)
 *   3. Paiements & Dépenses (chronological ledger)
 */
export function downloadFormattedExcelReport(payload: ExcelReportPayload): void {
  const {
    startDate,
    endDate,
    lang,
    totalRevenue,
    totalExpenses,
    netCash,
    cumulativeVariance,
    paymentsCount,
    expensesCount,
    checkinsCount,
    closeouts,
    ledgerRows,
  } = payload;

  const isAr = lang === 'ar';
  const periodText = `${formatDisplayDate(startDate, lang)} → ${formatDisplayDate(endDate, lang)}`;
  const generatedText = formatDateTime(new Date().toISOString(), lang);
  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `Salle de sport Akhlij — Rapport ${startDate} / ${endDate}`,
    Author: 'Salle de sport Akhlij',
    CreatedDate: new Date(),
  };

  // =========================================================================
  // SHEET 1: Résumé
  // =========================================================================
  const wsSummary: XLSX.WorkSheet = {};
  const summaryRowsHeight: XLSX.RowInfo[] = [
    { hpt: 32 },
    { hpt: 22 },
    { hpt: 12 },
    { hpt: 26 },
  ];

  // Title & Subtitle banners
  setCell(
    wsSummary,
    0,
    0,
    makeCell('Salle de sport Akhlij — الجمعية الرياضية اخليج', { style: TITLE_STYLE })
  );
  setCell(
    wsSummary,
    1,
    0,
    makeCell(
      isAr
        ? `تقرير مالي شامل · الفترة: ${periodText} · تاريخ الإصدار: ${generatedText}`
        : `Rapport financier · Période : ${periodText} · Généré le : ${generatedText}`,
      { style: SUBTITLE_STYLE }
    )
  );
  wsSummary['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
  ];

  const summaryHeaders = isAr
    ? ['المؤشر', 'التفاصيل', 'القيمة']
    : ['Indicateur', 'Détail', 'Valeur'];
  summaryHeaders.forEach((h, idx) => {
    setCell(wsSummary, 3, idx, makeCell(h, { style: HEADER_STYLE }));
  });

  const varianceColor =
    cumulativeVariance === 0
      ? '059669'
      : cumulativeVariance < -20
        ? 'E11D48'
        : 'B45309';
  const netColor = netCash >= 0 ? '059669' : 'E11D48';

  const kpiRows: Array<{
    label: string;
    detail: string;
    value: number;
    numFmt: string;
    valueColor: string;
    boldRow?: boolean;
    fillRgb?: string;
  }> = [
    {
      label: isAr ? 'إجمالي المداخيل' : 'Total Revenus',
      detail: isAr ? `${paymentsCount} عملية أداء` : `${paymentsCount} paiement(s)`,
      value: totalRevenue,
      numFmt: MAD_NUM_FMT,
      valueColor: '059669',
    },
    {
      label: isAr ? 'إجمالي المصاريف' : 'Total Dépenses',
      detail: isAr ? `${expensesCount} مصروف` : `${expensesCount} dépense(s)`,
      value: totalExpenses,
      numFmt: MAD_NUM_FMT,
      valueColor: 'E11D48',
    },
    {
      label: isAr ? 'صافي السيولة (المداخيل − المصاريف)' : 'Trésorerie nette (Revenus − Dépenses)',
      detail: isAr ? 'صافي الفترة' : 'Solde net de la période',
      value: netCash,
      numFmt: MAD_NUM_FMT,
      valueColor: netColor,
      boldRow: true,
      fillRgb: 'ECFDF5',
    },
    {
      label: isAr ? 'الفارق الإجمالي للصندوق' : 'Écart cumulé de caisse',
      detail: isAr ? `${closeouts.length} إغلاق صندوق` : `${closeouts.length} clôture(s)`,
      value: cumulativeVariance,
      numFmt: MAD_NUM_FMT,
      valueColor: varianceColor,
      boldRow: true,
    },
    {
      label: isAr ? 'إجمالي الحضور المسجل' : 'Total des pointages',
      detail: isAr ? 'زيارات الأعضاء خلال الفترة' : 'Présences enregistrées',
      value: checkinsCount,
      numFmt: INT_NUM_FMT,
      valueColor: '0F172A',
    },
  ];

  const summaryMeasureRows: Array<Array<string | number>> = [summaryHeaders];
  kpiRows.forEach((row, i) => {
    const r = 4 + i;
    const bgRgb = row.fillRgb ?? (i % 2 === 0 ? 'FFFFFF' : 'F8FAFC');
    summaryRowsHeight.push({ hpt: 25 });
    setCell(
      wsSummary,
      r,
      0,
      makeCell(row.label, {
        style: {
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
          fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
          alignment: { vertical: 'center', horizontal: isAr ? 'right' : 'left' },
          border: row.boldRow ? { ...THIN_BORDER, top: { style: 'thin' as const, color: { rgb: '0F172A' } } } : THIN_BORDER,
        },
      })
    );
    setCell(
      wsSummary,
      r,
      1,
      makeCell(row.detail, {
        style: {
          font: { name: 'Calibri', sz: 10, color: { rgb: '475569' } },
          fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: THIN_BORDER,
        },
      })
    );
    setCell(
      wsSummary,
      r,
      2,
      makeCell(row.value, {
        type: 'n',
        numFmt: row.numFmt,
        style: {
          font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: row.valueColor } },
          fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
          alignment: { vertical: 'center', horizontal: 'right' },
          border: THIN_BORDER,
        },
      })
    );
    summaryMeasureRows.push([row.label, row.detail, `${row.value.toFixed(2)} MAD`]);
  });

  // Footer note
  const noteRowIdx = 4 + kpiRows.length + 1;
  setCell(
    wsSummary,
    noteRowIdx,
    0,
    makeCell('Douar Akhlij, Ourika 42450 — Export local hors ligne (Salle de sport Akhlij)', {
      style: {
        font: { name: 'Calibri', sz: 9, italic: true, color: { rgb: '64748B' } },
        alignment: { vertical: 'center', horizontal: 'center' },
      },
    })
  );
  wsSummary['!merges'].push({ s: { r: noteRowIdx, c: 0 }, e: { r: noteRowIdx, c: 2 } });

  wsSummary['!cols'] = computeColWidths(summaryMeasureRows, [38, 26, 22], 46);
  wsSummary['!rows'] = summaryRowsHeight;
  applySheetMeta(wsSummary, noteRowIdx + 1, 3, lang);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

  // =========================================================================
  // SHEET 2: Clôtures de caisse
  // =========================================================================
  const wsCloseouts: XLSX.WorkSheet = {};
  const closeoutHeaders = [
    'Date',
    'Fond ouv.',
    'Attendu',
    'Réel',
    'Écart',
    'Notes',
  ];
  const closeoutMeasureRows: Array<Array<string | number>> = [closeoutHeaders];
  const closeoutRowsHeight: XLSX.RowInfo[] = [{ hpt: 28 }, { hpt: 26 }];

  setCell(
    wsCloseouts,
    0,
    0,
    makeCell(
      isAr
        ? `إغلاقات الصندوق — ${periodText}`
        : `Clôtures de caisse — ${periodText}`,
      { style: TITLE_STYLE }
    )
  );
  wsCloseouts['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }];

  closeoutHeaders.forEach((h, idx) => {
    setCell(wsCloseouts, 1, idx, makeCell(h, { style: HEADER_STYLE }));
  });

  // Sort chronologically (oldest → newest) for audit sheets
  const sortedCloseouts = closeouts
    .slice()
    .sort((a, b) => a.closedAt.localeCompare(b.closedAt));

  let closeoutEndRow = 2;
  if (sortedCloseouts.length === 0) {
    setCell(
      wsCloseouts,
      2,
      0,
      makeCell(
        isAr
          ? 'لا توجد إغلاقات صندوق خلال هذه الفترة.'
          : 'Aucune clôture de caisse enregistrée pour cette période.',
        { style: EMPTY_NOTICE_STYLE }
      )
    );
    wsCloseouts['!merges'].push({ s: { r: 2, c: 0 }, e: { r: 2, c: 5 } });
    closeoutRowsHeight.push({ hpt: 28 });
    closeoutEndRow = 3;
  } else {
    sortedCloseouts.forEach((c, idx) => {
      const r = 2 + idx;
      const bgRgb = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
      const opening = Number(c.openingFloatMAD || 0);
      const expected = Number(c.expectedCashMAD || 0);
      const real = Number(c.realCashMAD || 0);
      const variance = real - expected;
      const dateStr = formatDateTime(c.closedAt, lang);
      const varColor = variance === 0 ? '059669' : variance < -20 ? 'E11D48' : 'B45309';

      closeoutRowsHeight.push({ hpt: 22 });

      const baseStyle: XLSX.CellStyle = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
        fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
        border: THIN_BORDER,
        alignment: { vertical: 'center', horizontal: 'right' },
      };

      setCell(
        wsCloseouts,
        r,
        0,
        makeCell(dateStr, {
          style: { ...baseStyle, alignment: { vertical: 'center', horizontal: 'center' } },
        })
      );
      setCell(wsCloseouts, r, 1, makeCell(opening, { type: 'n', numFmt: MAD_NUM_FMT, style: baseStyle }));
      setCell(wsCloseouts, r, 2, makeCell(expected, { type: 'n', numFmt: MAD_NUM_FMT, style: baseStyle }));
      setCell(
        wsCloseouts,
        r,
        3,
        makeCell(real, {
          type: 'n',
          numFmt: MAD_NUM_FMT,
          style: { ...baseStyle, font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } } },
        })
      );
      setCell(
        wsCloseouts,
        r,
        4,
        makeCell(variance, {
          type: 'n',
          numFmt: MAD_NUM_FMT,
          style: { ...baseStyle, font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: varColor } } },
        })
      );
      setCell(
        wsCloseouts,
        r,
        5,
        makeCell(c.note?.trim() || '', {
          style: {
            ...baseStyle,
            alignment: { vertical: 'center', horizontal: isAr ? 'right' : 'left', wrapText: true },
            font: { name: 'Calibri', sz: 10, color: { rgb: '475569' } },
          },
        })
      );

      closeoutMeasureRows.push([
        dateStr,
        `${opening.toFixed(2)} MAD`,
        `${expected.toFixed(2)} MAD`,
        `${real.toFixed(2)} MAD`,
        `${variance.toFixed(2)} MAD`,
        c.note?.trim() || '',
      ]);
    });

    // Totals row with real Excel SUM formula for Écart cumulé
    const totalRow = 2 + sortedCloseouts.length;
    const firstExcelRow = 3;
    const lastExcelRow = 2 + sortedCloseouts.length;
    closeoutRowsHeight.push({ hpt: 25 });

    const totalBaseStyle: XLSX.CellStyle = {
      font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
      fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
      border: TOTAL_BORDER,
      alignment: { vertical: 'center', horizontal: 'right' },
    };

    setCell(
      wsCloseouts,
      totalRow,
      0,
      makeCell(isAr ? `المجموع (${sortedCloseouts.length} إغلاق)` : `TOTAL (${sortedCloseouts.length})`, {
        style: { ...totalBaseStyle, alignment: { vertical: 'center', horizontal: 'center' } },
      })
    );
    setCell(wsCloseouts, totalRow, 1, makeCell('', { style: totalBaseStyle }));
    setCell(wsCloseouts, totalRow, 2, makeCell('', { style: totalBaseStyle }));
    setCell(
      wsCloseouts,
      totalRow,
      3,
      makeCell(isAr ? 'الفارق الإجمالي:' : 'Écart cumulé :', {
        style: totalBaseStyle,
      })
    );
    setCell(
      wsCloseouts,
      totalRow,
      4,
      makeCell(cumulativeVariance, {
        type: 'n',
        formula: `SUM(E${firstExcelRow}:E${lastExcelRow})`,
        numFmt: MAD_NUM_FMT,
        style: {
          ...totalBaseStyle,
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: varianceColor } },
        },
      })
    );
    setCell(wsCloseouts, totalRow, 5, makeCell('', { style: totalBaseStyle }));
    closeoutEndRow = totalRow + 1;
  }

  wsCloseouts['!cols'] = computeColWidths(closeoutMeasureRows, [20, 14, 14, 14, 15, 28], 42);
  wsCloseouts['!rows'] = closeoutRowsHeight;
  applySheetMeta(wsCloseouts, closeoutEndRow, 6, lang);
  XLSX.utils.book_append_sheet(wb, wsCloseouts, 'Clôtures de caisse');

  // =========================================================================
  // SHEET 3: Paiements & Dépenses
  // =========================================================================
  const wsLedger: XLSX.WorkSheet = {};
  const ledgerHeaders = [
    'Date',
    'Type',
    isAr ? 'المنخرط / البيان' : 'Adhérent / Libellé',
    isAr ? 'الرياضة / الفئة' : 'Sport / Catégorie',
    isAr ? 'التفاصيل' : 'Détail',
    isAr ? 'المبلغ' : 'Montant',
    'Notes',
  ];
  const ledgerMeasureRows: Array<Array<string | number>> = [ledgerHeaders];
  const ledgerRowsHeight: XLSX.RowInfo[] = [{ hpt: 28 }, { hpt: 26 }];

  setCell(
    wsLedger,
    0,
    0,
    makeCell(
      isAr
        ? `سجل المداخيل والمصاريف — ${periodText}`
        : `Paiements & Dépenses — ${periodText}`,
      { style: TITLE_STYLE }
    )
  );
  wsLedger['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }];

  ledgerHeaders.forEach((h, idx) => {
    setCell(wsLedger, 1, idx, makeCell(h, { style: HEADER_STYLE }));
  });

  // Chronological order (oldest → newest)
  const chronoLedger = ledgerRows
    .slice()
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  let ledgerEndRow = 2;
  if (chronoLedger.length === 0) {
    setCell(
      wsLedger,
      2,
      0,
      makeCell(
        isAr
          ? 'لا توجد مداخيل أو مصاريف خلال هذه الفترة.'
          : 'Aucun paiement ni dépense enregistré pour cette période.',
        { style: EMPTY_NOTICE_STYLE }
      )
    );
    wsLedger['!merges'].push({ s: { r: 2, c: 0 }, e: { r: 2, c: 6 } });
    ledgerRowsHeight.push({ hpt: 28 });
    ledgerEndRow = 3;
  } else {
    chronoLedger.forEach((row, idx) => {
      const r = 2 + idx;
      const bgRgb = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
      const signedAmount = row.kind === 'in' ? Number(row.amountMAD || 0) : -Number(row.amountMAD || 0);
      const dateStr = formatDateTime(row.timestamp, lang);
      const typeLabel = row.kind === 'in' ? (isAr ? 'مدخول' : 'Entrée') : (isAr ? 'مصروف' : 'Sortie');
      const amtColor = row.kind === 'in' ? '059669' : 'E11D48';

      ledgerRowsHeight.push({ hpt: 22 });

      const baseStyle: XLSX.CellStyle = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
        fill: { patternType: 'solid', fgColor: { rgb: bgRgb } },
        border: THIN_BORDER,
        alignment: { vertical: 'center', horizontal: isAr ? 'right' : 'left' },
      };

      setCell(
        wsLedger,
        r,
        0,
        makeCell(dateStr, {
          style: { ...baseStyle, alignment: { vertical: 'center', horizontal: 'center' } },
        })
      );
      setCell(
        wsLedger,
        r,
        1,
        makeCell(typeLabel, {
          style: {
            ...baseStyle,
            alignment: { vertical: 'center', horizontal: 'center' },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: amtColor } },
          },
        })
      );
      setCell(
        wsLedger,
        r,
        2,
        makeCell(row.description, {
          style: { ...baseStyle, font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '0F172A' } } },
        })
      );
      setCell(wsLedger, r, 3, makeCell(row.categoryLabel, { style: baseStyle }));
      setCell(
        wsLedger,
        r,
        4,
        makeCell(row.detailLabel, {
          style: { ...baseStyle, font: { name: 'Calibri', sz: 10, color: { rgb: '475569' } } },
        })
      );
      setCell(
        wsLedger,
        r,
        5,
        makeCell(signedAmount, {
          type: 'n',
          numFmt: MAD_NUM_FMT,
          style: {
            ...baseStyle,
            alignment: { vertical: 'center', horizontal: 'right' },
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: amtColor } },
          },
        })
      );
      setCell(
        wsLedger,
        r,
        6,
        makeCell(row.notes, {
          style: {
            ...baseStyle,
            font: { name: 'Calibri', sz: 10, color: { rgb: '475569' } },
            alignment: { vertical: 'center', horizontal: isAr ? 'right' : 'left', wrapText: true },
          },
        })
      );

      ledgerMeasureRows.push([
        dateStr,
        typeLabel,
        row.description,
        row.categoryLabel,
        row.detailLabel,
        `${signedAmount.toFixed(2)} MAD`,
        row.notes,
      ]);
    });

    const firstExcelRow = 3;
    const lastExcelRow = 2 + chronoLedger.length;
    const sumStartRow = 2 + chronoLedger.length + 1;

    const addSummaryRow = (
      rowIdx: number,
      label: string,
      value: number,
      colorRgb: string,
      formula?: string,
      isGrandTotal = false
    ) => {
      ledgerRowsHeight.push({ hpt: isGrandTotal ? 25 : 22 });
      const bg = isGrandTotal ? 'ECFDF5' : 'F1F5F9';
      const border = isGrandTotal ? TOTAL_BORDER : THIN_BORDER;
      for (let c = 0; c < 7; c++) {
        setCell(wsLedger, rowIdx, c, makeCell('', { style: { fill: { patternType: 'solid', fgColor: { rgb: bg } }, border } }));
      }
      setCell(
        wsLedger,
        rowIdx,
        4,
        makeCell(label, {
          style: {
            font: { name: 'Calibri', sz: isGrandTotal ? 11 : 10, bold: true, color: { rgb: '0F172A' } },
            fill: { patternType: 'solid', fgColor: { rgb: bg } },
            alignment: { vertical: 'center', horizontal: 'right' },
            border,
          },
        })
      );
      setCell(
        wsLedger,
        rowIdx,
        5,
        makeCell(value, {
          type: 'n',
          formula,
          numFmt: MAD_NUM_FMT,
          style: {
            font: { name: 'Calibri', sz: isGrandTotal ? 11 : 10, bold: true, color: { rgb: colorRgb } },
            fill: { patternType: 'solid', fgColor: { rgb: bg } },
            alignment: { vertical: 'center', horizontal: 'right' },
            border,
          },
        })
      );
    };

    addSummaryRow(sumStartRow, isAr ? 'مجموع المداخيل :' : 'Total Entrées :', totalRevenue, '059669');
    addSummaryRow(sumStartRow + 1, isAr ? 'مجموع المصاريف :' : 'Total Sorties :', -totalExpenses, 'E11D48');
    addSummaryRow(
      sumStartRow + 2,
      isAr ? 'الصافي :' : 'Solde Net :',
      netCash,
      netColor,
      `SUM(F${firstExcelRow}:F${lastExcelRow})`,
      true
    );

    ledgerEndRow = sumStartRow + 3;
  }

  wsLedger['!cols'] = computeColWidths(ledgerMeasureRows, [20, 10, 26, 20, 22, 16, 24], 42);
  wsLedger['!rows'] = ledgerRowsHeight;
  applySheetMeta(wsLedger, ledgerEndRow, 7, lang);
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Paiements & Dépenses');

  // Write binary XLSX workbook and trigger browser download
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `akhlij-rapport-${startDate}_${endDate}.xlsx`);
}
