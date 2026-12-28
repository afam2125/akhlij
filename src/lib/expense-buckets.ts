import type { Expense, Language, Payment } from '@/types/gym';

export type ExpenseBucket = 'operating' | 'staff' | 'owner_withdrawal';
export type ExpenseQuickChip = 'operating' | 'salary' | 'advance' | 'owner_withdrawal';

const OWNER_WITHDRAWAL_PATTERNS = [
  'سحب المالك',
  'سحب خاص',
  'سحب شخصي',
  'retrait propriétaire',
  'retrait proprietaire',
  'retrait owner',
  'owner withdrawal',
];

const STAFF_PATTERNS = [
  'راتب',
  'رواتب',
  'تسبيق',
  'تسبيقات',
  'أجر',
  'أجور',
  'salaire',
  'salaires',
  'avance',
  'avances',
  'acompte',
];

export function classifyExpenseBucket(
  expense: Pick<Expense, 'note' | 'staffId'>
): ExpenseBucket {
  if (
    expense.staffId !== null &&
    expense.staffId !== undefined &&
    String(expense.staffId).trim() !== ''
  ) {
    return 'staff';
  }
  const normalized = (expense.note || '').trim().toLowerCase();
  if (!normalized) return 'operating';

  for (const token of OWNER_WITHDRAWAL_PATTERNS) {
    if (normalized.includes(token.toLowerCase())) {
      return 'owner_withdrawal';
    }
  }

  for (const token of STAFF_PATTERNS) {
    if (normalized.includes(token.toLowerCase())) {
      return 'staff';
    }
  }

  return 'operating';
}

export function getExpenseBucketMeta(bucket: ExpenseBucket, lang: Language) {
  const isAr = lang === 'ar';
  switch (bucket) {
    case 'staff':
      return {
        label: isAr ? 'رواتب وتسبيقات الطاقم' : 'Salaires & avances',
        shortLabel: isAr ? 'طاقم / راتب' : 'Salaire / Avance',
        badgeClass:
          'border-[var(--accent-cyan-border)] bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)]',
        dotClass: 'bg-[var(--accent-cyan)]',
        printBadgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'owner_withdrawal':
      return {
        label: isAr ? 'سحب المالك' : 'Retraits propriétaire',
        shortLabel: isAr ? 'سحب المالك' : 'Retrait prop.',
        badgeClass:
          'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]',
        dotClass: 'bg-[var(--accent-amber)]',
        printBadgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'operating':
    default:
      return {
        label: isAr ? 'مصاريف التسيير' : 'Charges d’exploitation',
        shortLabel: isAr ? 'مصاريف التسيير' : 'Exploitation',
        badgeClass:
          'border-[var(--border-strong)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]',
        dotClass: 'bg-[var(--accent-rose)]',
        printBadgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export interface ExpenseBucketsSummary {
  collectedCashMAD: number;
  operatingMAD: number;
  staffMAD: number;
  ownerWithdrawalMAD: number;
  totalExpensesMAD: number;
  realProfitMAD: number;
  cashRemainingInDrawerMAD: number;
  grouped: {
    operating: Expense[];
    staff: Expense[];
    owner_withdrawal: Expense[];
  };
}

export function computeExpenseBucketsSummary(
  payments: Pick<Payment, 'amountMAD' | 'voidedAt'>[],
  expenses: Expense[]
): ExpenseBucketsSummary {
  const collectedCashMAD = payments
    .filter((p) => !p.voidedAt)
    .reduce((sum, p) => sum + Number(p.amountMAD || 0), 0);

  const grouped: ExpenseBucketsSummary['grouped'] = {
    operating: [],
    staff: [],
    owner_withdrawal: [],
  };

  let operatingMAD = 0;
  let staffMAD = 0;
  let ownerWithdrawalMAD = 0;

  for (const exp of expenses) {
    if (exp.voidedAt) continue;
    const bucket = classifyExpenseBucket(exp);
    const amount = Number(exp.amountMAD || 0);
    grouped[bucket].push(exp);
    if (bucket === 'staff') {
      staffMAD += amount;
    } else if (bucket === 'owner_withdrawal') {
      ownerWithdrawalMAD += amount;
    } else {
      operatingMAD += amount;
    }
  }

  const totalExpensesMAD = operatingMAD + staffMAD + ownerWithdrawalMAD;
  const realProfitMAD = collectedCashMAD - operatingMAD - staffMAD;
  const cashRemainingInDrawerMAD = realProfitMAD - ownerWithdrawalMAD;

  return {
    collectedCashMAD,
    operatingMAD,
    staffMAD,
    ownerWithdrawalMAD,
    totalExpensesMAD,
    realProfitMAD,
    cashRemainingInDrawerMAD,
    grouped,
  };
}
