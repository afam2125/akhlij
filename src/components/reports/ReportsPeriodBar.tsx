import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  SlidersHorizontal,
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
  const customPopoverRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPopoverYear(selectedYear);
  }, [selectedYear, monthPopoverOpen]);

  useEffect(() => {
    if (customPopoverOpen) {
      setDraftStart(startDate);
      setDraftEnd(endDate);
    }
  }, [customPopoverOpen, startDate, endDate]);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (monthPopoverRef.current && !monthPopoverRef.current.contains(e.target as Node)) {
        setMonthPopoverOpen(false);
      }
      if (customPopoverRef.current && !customPopoverRef.current.contains(e.target as Node)) {
        setCustomPopoverOpen(false);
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
                      className="absolute top-full mt-2 start-0 z-40 w-[min(280px,calc(100vw-2.5rem))] sm:w-[268px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-2xl space-y-2.5"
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

              {/* Mobile row: Custom range popover + compact Exports menu */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Compact Custom Range Calendar Popover Button */}
                <div ref={customPopoverRef} className="relative flex-1 sm:flex-none">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthPopoverOpen(false);
                      setExportMenuOpen(false);
                      setCustomPopoverOpen((o) => !o);
                    }}
                    className={cn(
                      'w-full sm:w-auto min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer',
                      preset === 'custom'
                        ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <CalendarRange className="h-4 w-4 shrink-0" />
                    <span>{labels.custom}</span>
                    <SlidersHorizontal className="h-3.5 w-3.5 opacity-60 shrink-0" />
                  </button>

                  <AnimatePresence>
                    {customPopoverOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute top-full mt-2 start-0 z-40 w-[min(280px,calc(100vw-2.5rem))] sm:w-[280px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl space-y-3"
                      >
                        <p className="text-xs font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                          <CalendarRange className="h-4 w-4 text-[var(--accent-volt)]" />
                          <span>{labels.custom}</span>
                        </p>
                        <div className="space-y-2.5">
                          <div className="space-y-1">
                            <label
                              htmlFor="popover-from-date"
                              className="text-xs font-bold text-[var(--text-muted)]"
                            >
                              {labels.fromDate}
                            </label>
                            <Input
                              id="popover-from-date"
                              type="date"
                              dir="ltr"
                              value={draftStart}
                              onChange={(e) => setDraftStart(e.target.value)}
                              className="h-11 sm:h-10 font-num tabular-nums rounded-xl"
                            />
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="popover-to-date"
                              className="text-xs font-bold text-[var(--text-muted)]"
                            >
                              {labels.toDate}
                            </label>
                            <Input
                              id="popover-to-date"
                              type="date"
                              dir="ltr"
                              value={draftEnd}
                              onChange={(e) => setDraftEnd(e.target.value)}
                              className="h-11 sm:h-10 font-num tabular-nums rounded-xl"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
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
                              }
                            }}
                          >
                            {labels.apply}
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Compact Export Menu (mobile <= 640px only) */}
                <div ref={exportMenuRef} className="relative sm:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setMonthPopoverOpen(false);
                      setCustomPopoverOpen(false);
                      setExportMenuOpen((o) => !o);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-extrabold text-[var(--text-primary)] whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-[var(--accent-volt)] shrink-0" />
                    <span>{isAr ? 'تصدير' : 'Export'}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 opacity-70 transition-transform',
                        exportMenuOpen && 'rotate-180'
                      )}
                    />
                  </button>

                  <AnimatePresence>
                    {exportMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute top-full mt-2 end-0 z-40 w-[210px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl space-y-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportExcel();
                          }}
                          className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-extrabold bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] cursor-pointer"
                        >
                          <FileSpreadsheet className="h-4 w-4 shrink-0" />
                          <span>{labels.exportExcel}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportCsv();
                          }}
                          className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <Download className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                          <span>{labels.exportCsv}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            onExportJson();
                          }}
                          className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        >
                          <Database className="h-4 w-4 shrink-0 text-[var(--accent-cyan)]" />
                          <span>{labels.exportJson}</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Desktop Inline Export Controls (hidden on mobile <= 640px) */}
            <div className="hidden sm:flex flex-wrap items-center gap-2 shrink-0">
              {readOnly && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--accent-cyan)]">
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span>{labels.readOnly}</span>
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={onExportJson}
                className="min-h-[40px] h-10 rounded-xl"
              >
                <Database className="h-4 w-4 text-[var(--accent-cyan)]" />
                <span>{labels.exportJson}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onExportCsv}
                className="min-h-[40px] h-10 rounded-xl"
              >
                <Download className="h-4 w-4" />
                <span>{labels.exportCsv}</span>
              </Button>
              <Button
                size="sm"
                onClick={onExportExcel}
                className="min-h-[40px] h-10 rounded-xl"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{labels.exportExcel}</span>
              </Button>
            </div>

            {/* Mobile read-only pill when tucked exports are used */}
            {readOnly && (
              <span className="sm:hidden inline-flex items-center gap-1.5 self-start rounded-lg border border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--accent-cyan)]">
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
