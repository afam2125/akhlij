import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Flame, Pencil, Target, X } from 'lucide-react';
import type { DataScopeFilter, Language } from '@/types/gym';
import { formatMAD } from '@/lib/business-logic';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AnimatedNumber } from '@/components/shared/AnimatedNumber';
import { cn } from '@/lib/utils';

const DEFAULT_GYM_SCOPE_ID = 'salle-akhlij';
const DEFAULT_MONTHLY_GOAL_MAD = 15000;
const MILESTONES = [25, 50, 75, 100];

export function buildGoalStorageKey(
  gymId: string = DEFAULT_GYM_SCOPE_ID,
  scope: DataScopeFilter = 'all'
): string {
  const safeGym =
    (gymId || DEFAULT_GYM_SCOPE_ID)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-') || DEFAULT_GYM_SCOPE_ID;
  return `akhlij_goal_${safeGym}_${scope}`;
}

export function getSavedMonthlyCashGoal(
  gymId: string = DEFAULT_GYM_SCOPE_ID,
  scope: DataScopeFilter = 'all'
): number {
  try {
    const raw = window.localStorage.getItem(buildGoalStorageKey(gymId, scope));
    if (!raw) return DEFAULT_MONTHLY_GOAL_MAD;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : DEFAULT_MONTHLY_GOAL_MAD;
  } catch {
    return DEFAULT_MONTHLY_GOAL_MAD;
  }
}

export function saveMonthlyCashGoal(
  amount: number,
  gymId: string = DEFAULT_GYM_SCOPE_ID,
  scope: DataScopeFilter = 'all'
): void {
  try {
    const safe = Math.max(100, Math.round(amount));
    window.localStorage.setItem(buildGoalStorageKey(gymId, scope), String(safe));
  } catch {
    // ignore storage errors
  }
}

interface ReportsGamificationStripProps {
  gymId?: string;
  scope?: DataScopeFilter;
  monthLabel: string;
  collectedCashMAD: number;
  closeoutStreakDays: number;
  closedToday: boolean;
  lang: Language;
  currencyLabel: string;
}

export const ReportsGamificationStrip: React.FC<ReportsGamificationStripProps> = ({
  gymId = DEFAULT_GYM_SCOPE_ID,
  scope = 'all',
  monthLabel,
  collectedCashMAD,
  closeoutStreakDays,
  closedToday,
  lang,
  currencyLabel,
}) => {
  const isAr = lang === 'ar';
  const [goalMAD, setGoalMAD] = useState<number>(() => getSavedMonthlyCashGoal(gymId, scope));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string>(() => String(getSavedMonthlyCashGoal(gymId, scope)));

  // Reload isolated target when gym or data scope (all / real / demo) changes
  useEffect(() => {
    const scopedGoal = getSavedMonthlyCashGoal(gymId, scope);
    setGoalMAD(scopedGoal);
    setDraft(String(scopedGoal));
    setEditing(false);
  }, [gymId, scope]);

  useEffect(() => {
    if (editing) setDraft(String(goalMAD));
  }, [editing, goalMAD]);

  const safeGoal = Math.max(1, goalMAD);
  const rawPct = Math.round((Math.max(0, collectedCashMAD) / safeGoal) * 100);
  const barPct = Math.min(100, Math.max(0, rawPct));
  const reached100 = rawPct >= 100;

  const commitGoal = () => {
    const parsed = Number(draft);
    if (Number.isFinite(parsed) && parsed >= 100) {
      const next = Math.round(parsed);
      setGoalMAD(next);
      saveMonthlyCashGoal(next, gymId, scope);
    }
    setEditing(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4">
      {/* Monthly Collected Cash Goal Bar (25/50/75/100 markers, local-only target) */}
      <Card className="lg:col-span-8 p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 transition-all duration-200 hover:border-[var(--border-strong)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                reached100
                  ? 'bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] border-[var(--accent-volt)]'
                  : 'bg-[var(--accent-volt-soft)] text-[var(--accent-volt)] border-[var(--accent-volt-border)]'
              )}
            >
              <Target className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                  {isAr ? 'هدف التحصيل الشهري (السيولة المقبوضة)' : 'Objectif mensuel encaissé'}
                </h3>
                <span className="rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-line)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-muted)] font-num">
                  {monthLabel}
                </span>
                {scope === 'demo' && (
                  <span className="rounded-md bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--accent-amber)]">
                    TEST
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 font-num tabular-nums">
                <AnimatedNumber
                  value={collectedCashMAD}
                  className="font-extrabold text-[var(--accent-volt)]"
                />{' '}
                <span>/ {formatMAD(goalMAD)}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>
                  {isAr ? 'دون احتساب الباقي في الذمة' : 'hors reste à payer'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {editing ? (
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={100}
                  step={500}
                  dir="ltr"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitGoal();
                    if (e.key === 'Escape') setEditing(false);
                  }}
                  className="h-8 w-28 text-xs font-num tabular-nums rounded-lg"
                  aria-label={isAr ? 'قيمة الهدف بالدرهم' : 'Objectif en MAD'}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={commitGoal}
                  aria-label={isAr ? 'حفظ' : 'Enregistrer'}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[var(--accent-volt)] text-[var(--accent-volt-ink)] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label={isAr ? 'إلغاء' : 'Annuler'}
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
                <span
                  className={cn(
                    'font-num tabular-nums rounded-full border px-2.5 py-0.5 text-xs font-extrabold',
                    reached100
                      ? 'border-[var(--accent-volt-border)] bg-[var(--accent-volt-soft)] text-[var(--accent-volt)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-primary)]'
                  )}
                >
                  <AnimatedNumber value={rawPct} format={(n) => `${Math.round(n)}%`} />
                </span>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  title={isAr ? 'تعديل الهدف الشهري (محلي)' : 'Modifier l’objectif (local)'}
                  aria-label={isAr ? 'تعديل الهدف الشهري' : 'Modifier l’objectif'}
                  className="h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-lg border border-[var(--border-line)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--accent-volt)] hover:border-[var(--accent-volt-border)] transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Progress track with 25% / 50% / 75% / 100% milestone markers */}
        <div className="space-y-1.5 pt-1">
          <div className="relative h-3 w-full rounded-full bg-[var(--bg-input)] border border-[var(--border-line)] overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${barPct}%` }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full"
              style={{
                background: reached100
                  ? `linear-gradient(${isAr ? '270deg' : '90deg'}, var(--accent-primary) 0%, var(--accent-primary-hover) 100%)`
                  : `linear-gradient(${isAr ? '270deg' : '90deg'}, var(--accent-primary) 0%, var(--accent-primary-hover) 100%)`,
              }}
            />
            {[25, 50, 75].map((mark) => (
              <span
                key={mark}
                aria-hidden="true"
                style={{ insetInlineStart: `${mark}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--bg-surface)]/80"
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-[10px] font-num tabular-nums font-bold">
            <span className="text-[var(--text-muted)]">0 {currencyLabel}</span>
            <div className="flex items-center gap-2 sm:gap-5">
              {MILESTONES.map((mark) => {
                const hit = rawPct >= mark;
                return (
                  <span
                    key={mark}
                    className={cn(
                      'inline-flex items-center gap-1 transition-colors',
                      hit ? 'text-[var(--accent-volt)]' : 'text-[var(--text-muted)]'
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        hit ? 'bg-[var(--accent-volt)]' : 'bg-[var(--border-strong)]'
                      )}
                      aria-hidden="true"
                    />
                    {mark}%
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* Closeout Streak Badge (client-side from non-demo, non-voided closeout dates) */}
      <Card className="lg:col-span-4 p-3.5 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)]">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
              closeoutStreakDays > 0
                ? 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber)] border-[var(--accent-amber-border)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-line)]'
            )}
          >
            <Flame className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[var(--text-primary)] truncate">
              {isAr ? 'سلسلة الإغلاق' : 'Série de clôtures'}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {closedToday
                ? isAr
                  ? 'صندوق اليوم مُغلق'
                  : 'Caisse du jour clôturée'
                : closeoutStreakDays > 0
                  ? isAr
                    ? 'مستمرة · بانتظار إغلاق اليوم'
                    : 'Active · en attente de clôture'
                  : isAr
                    ? 'لا توجد أيام متتالية بعد'
                    : 'Aucune série en cours'}
            </p>
          </div>
        </div>

        <div className="text-end shrink-0">
          <AnimatedNumber
            value={closeoutStreakDays}
            className={cn(
              'text-2xl sm:text-3xl font-extrabold leading-none',
              closeoutStreakDays > 0 ? 'text-[var(--accent-amber)]' : 'text-[var(--text-muted)]'
            )}
          />
          <p className="text-[11px] font-bold text-[var(--text-muted)] mt-1">
            {isAr
              ? closeoutStreakDays === 1
                ? 'يوم'
                : 'أيام متتالية'
              : closeoutStreakDays <= 1
                ? 'jour'
                : 'j consécutifs'}
          </p>
        </div>
      </Card>
    </div>
  );
};
