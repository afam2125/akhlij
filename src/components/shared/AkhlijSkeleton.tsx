import React from 'react';
import { cn } from '@/lib/utils';

/**
 * Minimal single-line barbell pulse placeholder for KPI skeleton cards only.
 * Pure CSS hairline bars — never a logo, crest, or spinner.
 */
export const BarbellPulseBar: React.FC<{ className?: string }> = ({ className }) => (
  <span
    aria-hidden="true"
    className={cn(
      'inline-flex items-center gap-[2px] h-2.5 opacity-60',
      className
    )}
  >
    <span className="h-2.5 w-[2px] rounded-full bg-[#12153B]/35 dark:bg-[#D4AF37]/45" />
    <span className="h-1.5 w-[2px] rounded-full bg-[#D4AF37]/60" />
    <span className="h-[2px] w-4 rounded-full bg-[#12153B]/25 dark:bg-[#D4AF37]/35 akhlij-bar-pulse" />
    <span className="h-1.5 w-[2px] rounded-full bg-[#D4AF37]/60" />
    <span className="h-2.5 w-[2px] rounded-full bg-[#12153B]/35 dark:bg-[#D4AF37]/45" />
  </span>
);

/** 2x2 KPI + summary rounded-2xl skeleton matching OwnerTodayTab layout. */
export const OwnerKpiSkeletonGrid: React.FC = () => (
  <div className="space-y-4 w-full max-w-2xl mx-auto" aria-busy="true">
    <div className="grid grid-cols-2 gap-3 sm:gap-3.5 w-full">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="akhlij-skeleton h-3 w-20 rounded-full" />
            <div className="akhlij-skeleton h-8 w-8 rounded-xl shrink-0" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="akhlij-skeleton h-6 w-24 rounded-lg" />
              <BarbellPulseBar className="hidden sm:inline-flex" />
            </div>
            <div className="akhlij-skeleton h-2.5 w-16 rounded-full opacity-75" />
          </div>
        </div>
      ))}
    </div>

    <div className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="akhlij-skeleton h-3.5 w-32 rounded-full" />
        <div className="akhlij-skeleton h-5 w-16 rounded-full" />
      </div>
      <div className="akhlij-skeleton h-2.5 w-full rounded-full" />
      <div className="flex items-center justify-between pt-1">
        <div className="akhlij-skeleton h-3 w-24 rounded-full" />
        <div className="akhlij-skeleton h-3 w-20 rounded-full" />
      </div>
    </div>
  </div>
);

/** Responsive rounded-2xl card skeletons for Staff / People lists. */
export const StaffSkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-[var(--border-line)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="akhlij-skeleton h-4 w-32 rounded-full" />
            <div className="akhlij-skeleton h-3 w-20 rounded-full opacity-75" />
          </div>
          <div className="akhlij-skeleton h-7 w-16 rounded-lg shrink-0" />
        </div>
        <div className="akhlij-skeleton h-2 w-full rounded-full" />
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="akhlij-skeleton h-3 w-20 rounded-full" />
          <div className="akhlij-skeleton h-3 w-24 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);

/** Clean rounded-2xl accounting row skeletons for Caisse / Audit feed. */
export const AuditSkeletonRows: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="divide-y divide-[var(--border-line)]" aria-busy="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="akhlij-skeleton h-3.5 w-28 rounded-full" />
            <div className="akhlij-skeleton h-3 w-16 rounded-full" />
          </div>
          <div className="akhlij-skeleton h-2.5 w-32 rounded-full opacity-70" />
        </div>
        <div className="akhlij-skeleton h-5 w-14 rounded-md shrink-0" />
      </div>
    ))}
  </div>
);
