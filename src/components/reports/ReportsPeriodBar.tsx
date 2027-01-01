import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  MoreVertical,
} from 'lucide-react';
import type { Language } from '@/types/gym';
import { formatDisplayDate, formatLocalDate } from '@/lib/business-logic';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type ReportsDatePreset =
  | 'today'
  | 'yesterday'
  | '7days'
  | 'thisMonth'
  | 'month'
  | 'all'
  | 'custom';

export const AR_MONTH_NAMES = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ماي',
  'يونيو',
  'يوليوز',
  'غشت',
  'شتنبر',
  'أكتوبر',
  'نونبر',
  'دجنبر',
];

export const FR_MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export function formatMonthYear(year: number, monthIndex: number, lang: Language): string {
  const names = lang === 'ar' ? AR_MONTH_NAMES : FR_MONTH_NAMES;
  const safeIdx = ((monthIndex % 12) + 12) % 12;
  return `${names[safeIdx]} ${year}`;
}

export function getMonthBounds(year: number, monthIndex: number): { start: string; end: string } {
  return {
    start: formatLocalDate(new Date(year, monthIndex, 1)),
    end: formatLocalDate(new Date(year, monthIndex + 1, 0)),
  };
}

interface ReportsPeriodBarProps {
  preset: ReportsDatePreset;
  selectedYear: number;
  selectedMonth: number; // 0..11
  startDate: string;
  endDate: string;
  safeStart: string;
  safeEnd: string;
  rangeSpanDays: number;
  lang: Language;
  readOnly: boolean;
  labels: {
    today: string;
    yesterday: string;
    last7Days: string;
    thisMonth: string;
    all: string;
    custom: string;
    fromDate: string;
    toDate: string;
    apply: string;
    readOnly: string;
    exportJson: string;
    exportCsv: string;
    exportExcel: string;
  };
  onSelectPreset: (preset: Exclude<ReportsDatePreset, 'custom' | 'month'>) => void;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onApplyCustomRange: (start: string, end: string) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
  children?: React.ReactNode;
}

export const ReportsPeriodBar: React.FC<ReportsPeriodBarProps> = ({
  preset,
  selectedYear,
  selectedMonth,
  startDate,
  endDate,
  safeStart,
  safeEnd,
  rangeSpanDays,
  lang,
  readOnly,
  labels,
  onSelectPreset,
  onSelectMonth,
  onApplyCustomRange,
  onExportJson,
  onExportCsv,
  onExportExcel,
  children,
}) => {
  const isAr = lang === 'ar';
  const [monthPopoverOpen, setMonthPopoverOpen] = useState(false);
  const [popoverYear, setPopoverYear] = useState(selectedYear);
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);

  const monthPopoverRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPopoverYear(selectedYear);
  }, [selectedYear, monthPopoverOpen]);

  useEffect(() => {
    if (customPopoverOpen || exportMenuOpen) {
      setDraftStart(startDate);
      setDraftEnd(endDate);
    }
  }, [customPopoverOpen, exportMenuOpen, startDate, endDate]);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (monthPopoverRef.current && !monthPopoverRef.current.contains(e.target as Node)) {
        setMonthPopoverOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMonthPopoverOpen(false);
        setCustomPopoverOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const isMonthActive = preset === 'month' || preset === 'thisMonth';
  const displayMonthLabel = formatMonthYear(selectedYear, selectedMonth, lang);
  const monthNames = isAr ? AR_MONTH_NAMES : FR_MONTH_NAMES;

  const stepMonth = (delta: number) => {
    let nextMonth = selectedMonth + delta;
    let nextYear = selectedYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    onSelectMonth(nextYear, nextMonth);
  };

  const presetItems: Array<{
    key: Exclude<ReportsDatePreset, 'custom' | 'month'>;
    label: string;
  }> = [
    { key: 'today', label: labels.today },
    { key: 'yesterday', label: labels.yesterday },
    { key: '7days', label: labels.last7Days },
    { key: 'thisMonth', label: labels.thisMonth },
    { key: 'all', label: labels.all },
  ];

  const PrevIcon = isAr ? ChevronRight : ChevronLeft;
  const NextIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-3">
      {/* Main Period Navigation & Export Bar */}
      <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3 shadow-sm">
        <div className="flex flex-col gap-3">
          {/* Row 1: Non-scrolling preset pills + Month/Year stepper + Custom popover + Export menu */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
              {/* Wrapped non-scrolling preset pill group */}
              <div
                role="group"
                aria-label={isAr ? 'الفترة الزمنية' : 'Période'}
                className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-line)] p-1 w-full sm:w-auto"
              >
                {presetItems.map((item) => {
                  const active = preset === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setMonthPopoverOpen(false);
                        setCustomPopoverOpen(false);
                        setExportMenuOpen(false);
                        onSelectPreset(item.key);
                      }}
                      className={cn(
                        'relative min-h-[40px] sm:min-h-[38px] flex-1 sm:flex-none rounded-lg px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer',
                        active
                          ? 'text-[var(--accent-volt-ink)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="reports-range-pill"
                          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                          className="absolute inset-0 rounded-lg bg-[var(--accent-volt)]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Month/Year Stepper (< دجنبر 2026 >) with easy mobile tap targets */}
              <div ref={monthPopoverRef} className="relative w-full sm:w-auto">
                <div
                  className={cn(
                    'flex sm:inline-flex w-full sm:w-auto items-center justify-between rounded-xl border bg-[var(--bg-surface-2)] p-0.5 transition-colors',
                    isMonthActive
                      ? 'border-[var(--accent-volt-border)]'
                      : 'border-[var(--border-line)]'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => stepMonth(-1)}
                    aria-label={isAr ? 'الشهر السابق' : 'Mois précédent'}
                    className="h-11 w-11 sm:h-9 sm:w-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                  >
                    <PrevIcon className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCustomPopoverOpen(false);
                      setExportMenuOpen(false);
                      setMonthPopoverOpen((o) => !o);
                    }}
                    className={cn(
                      'flex-1 sm:flex-none sm:min-w-[116px] h-11 sm:h-9 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-extrabold whitespace-nowrap transition-colors cursor-pointer font-num',
                      isMonthActive
                        ? 'text-[var(--accent-volt)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                    )}
                  >
                    <Calendar className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0 opacity-80" />
                    <span>{displayMonthLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => stepMonth(1)}
                    aria-label={isAr ? 'الشهر التالي' : 'Mois suivant'}
                    className="h-11 w-11 sm:h-9 sm:w-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                  >
                    <NextIcon className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
                  </button>
                </div>

                <AnimatePresence>
                  {monthPopoverOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute top-full mt-2 start-0 z-40 w-[min(280px,calc(100vw-2.5rem))] sm:w-[268px] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-popover)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between px-1">
                        <button
                          type="button"
                          onClick={() => setPopoverYear((y) => y - 1)}
                          aria-label={isAr ? 'السنة السابقة' : 'Année précédente'}
                          className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <PrevIcon className="h-4 w-4" />
                        </button>
                        <span className="font-num tabular-nums text-sm font-extrabold text-[var(--text-primary)]">
                          {popoverYear}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPopoverYear((y) => y + 1)}
                          aria-label={isAr ? 'السنة التالية' : 'Année suivante'}
                          className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <NextIcon className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        {monthNames.map((mName, idx) => {
                          const isSelected =
                            isMonthActive && popoverYear === selectedYear && idx === selectedMonth;
                          const isCurrent = popoverYear === currentYear && idx === currentMonth;
                          return (
                            <button
                              key={mName}
                              type="button"
                              onClick={() => {
                                onSelectMonth(popoverYear, idx);
                                setMonthPopoverOpen(false);
                              }}
                              className={cn(
                                'h-10 sm:h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer border',
                                isSelected
                                  ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] border-[var(--accent-volt)]'
                                  : isCurrent
                                    ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] border-[var(--accent-cyan-border)]'
                                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-transparent hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                              )}
                            >
                              {mName}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Compact ⋮ / خيارات Popover (tucks custom range + Excel/CSV/JSON exports on desktop & mobile) */}
              <div ref={exportMenuRef} className="relative self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setMonthPopoverOpen(false);
                    setCustomPopoverOpen(false);
                    setExportMenuOpen((o) => !o);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={exportMenuOpen}
                  aria-label={isAr ? 'خيارات' : 'Options'}
                  className={cn(
                    'min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer',
                    exportMenuOpen || preset === 'custom'
                      ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  )}
                >
                  <MoreVertical className="h-4 w-4 shrink-0" />
                  <span>{isAr ? 'خيارات' : 'Options'}</span>
                </button>

                <AnimatePresence>
                  {exportMenuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute top-full mt-2 end-0 z-40 w-[min(284px,calc(100vw-2rem))] rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 shadow-[var(--shadow-popover)] space-y-2"
                    >
                      {/* Custom Date Range toggle & inline picker */}
                      <div className="space-y-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setCustomPopoverOpen((o) => !o)}
                          className={cn(
                            'w-full min-h-[42px] flex items-center justify-between gap-2 rounded-xl px-3 text-xs font-extrabold transition-colors cursor-pointer',
                            customPopoverOpen || preset === 'custom'
                              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <CalendarRange className="h-4 w-4 shrink-0" />
                            <span>{labels.custom}</span>
                          </span>
                          <span className="text-[11px] font-bold opacity-70">
                            {customPopoverOpen ? (isAr ? 'إخفاء' : '−') : (isAr ? 'تحديد' : '+')}
                          </span>
                        </button>

                        {customPopoverOpen && (
                          <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] p-3 space-y-2.5">
                            <div className="space-y-1">
                              <label
                                htmlFor="popover-from-date"
                                className="text-[11px] font-bold text-[var(--text-muted)]"
                              >
                                {labels.fromDate}
                              </label>
                              <Input
                                id="popover-from-date"
                                type="date"
                                dir="ltr"
                                value={draftStart}
                                onChange={(e) => setDraftStart(e.target.value)}
                                className="h-10 font-num tabular-nums rounded-xl"
                              />
                            </div>
                            <div className="space-y-1">
                              <label
                                htmlFor="popover-to-date"
                                className="text-[11px] font-bold text-[var(--text-muted)]"
                              >
                                {labels.toDate}
                              </label>
                              <Input
                                id="popover-to-date"
                                type="date"
                                dir="ltr"
                                value={draftEnd}
                                onChange={(e) => setDraftEnd(e.target.value)}
                                className="h-10 font-num tabular-nums rounded-xl"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setCustomPopoverOpen(false)}
                              >
                                {isAr ? 'إلغاء' : 'Annuler'}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                  if (draftStart && draftEnd) {
                                    onApplyCustomRange(draftStart, draftEnd);
                                    setCustomPopoverOpen(false);
                                    setExportMenuOpen(false);
                                  }
                                }}
                              >
                                {labels.apply}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Exports Section (Excel, CSV, JSON) */}
                      <div className="border-t border-[var(--border-line)] pt-2 space-y-1">
                        <p className="px-2 pb-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                          {isAr ? 'التصدير والنسخ الاحتياطي' : 'Exports & sauvegarde'}
                        </p>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportExcel();
                          }}
                          className="w-full min-h-[40px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-extrabold bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] hover:brightness-105 transition-all cursor-pointer"
                        >
                          <FileSpreadsheet className="h-4 w-4 shrink-0" />
                          <span>{labels.exportExcel}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportCsv();
                          }}
                          className="w-full min-h-[40px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Download className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                          <span>{labels.exportCsv}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportJson();
                          }}
                          className="w-full min-h-[40px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Database className="h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
                          <span>{labels.exportJson}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {readOnly && (
              <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent-cyan)] whitespace-nowrap shrink-0">
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>{labels.readOnly}</span>
              </span>
            )}
          </div>

          {children}
        </div>
      </div>

      {/* Active Date-Range Context Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)]/80 px-4 py-2.5 text-xs sm:text-sm">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex h-2 w-2 rounded-full bg-[var(--accent-volt)] shrink-0" aria-hidden="true" />
          <span className="font-extrabold text-[var(--text-primary)]">
            {preset === 'today'
              ? labels.today
              : preset === 'yesterday'
                ? labels.yesterday
                : preset === '7days'
                  ? labels.last7Days
                  : preset === 'all'
                    ? labels.all
                    : preset === 'custom'
                      ? labels.custom
                      : displayMonthLabel}
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
          <span className="font-num tabular-nums font-semibold text-[var(--text-secondary)]">
            {formatDisplayDate(safeStart, lang)}{' '}
            <span aria-hidden="true">{isAr ? '←' : '→'}</span>
            {' '}{formatDisplayDate(safeEnd, lang)}
          </span>
        </div>

        <span className="font-num tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
          {preset === 'all'
            ? isAr
              ? 'السجل الكامل'
              : 'Historique complet'
            : rangeSpanDays === 1
              ? isAr
                ? 'يوم واحد'
                : '1 jour'
              : isAr
                ? `${rangeSpanDays} يوم`
                : `${rangeSpanDays} jours`}
        </span>
      </div>
    </div>
  );
};
