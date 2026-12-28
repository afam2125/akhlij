import React from 'react';
import type {
  AgeGroup,
  BadgeColor,
  Language,
  MemberPaymentStatus,
  MemberStatus,
  PaymentType,
} from '@/types/gym';
import type { Translations } from '@/lib/i18n';
import { BADGE_COLOR_STYLES } from '@/lib/business-logic';
import { getInsuranceStatus } from '@/lib/insurance';
import { cn } from '@/lib/utils';

interface StatusTextProps {
  status: MemberStatus;
  t: Translations;
  pill?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusText: React.FC<StatusTextProps> = ({
  status,
  t,
  pill = false,
  size = 'sm',
  className,
}) => {
  const config: Record<MemberStatus, { text: string; pillBg: string; dot: string }> = {
    active: {
      text: 'text-[var(--accent-emerald)]',
      pillBg: 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]',
      dot: 'bg-[var(--accent-emerald)]',
    },
    expiring: {
      text: 'text-[var(--accent-amber)]',
      pillBg: 'bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--accent-amber)]',
      dot: 'bg-[var(--accent-amber)]',
    },
    expired: {
      text: 'text-[var(--accent-rose)]',
      pillBg: 'bg-[var(--accent-rose-soft)] border-[var(--accent-rose-border)] text-[var(--accent-rose)]',
      dot: 'bg-[var(--accent-rose)]',
    },
    none: {
      text: 'text-[var(--text-muted)]',
      pillBg: 'bg-[var(--bg-surface-2)] border-[var(--border-strong)] text-[var(--text-muted)]',
      dot: 'bg-[var(--text-muted)]',
    },
  };

  const { text, pillBg, dot } = config[status];

  if (pill) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border font-bold whitespace-nowrap',
          size === 'md' ? 'px-3.5 py-1 text-sm' : 'px-2.5 py-0.5 text-xs',
          pillBg,
          className
        )}
      >
        <span className={cn('h-2 w-2 rounded-full shrink-0', dot)} aria-hidden="true" />
        <span>{t.status[status]}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-sm font-bold whitespace-nowrap',
        text,
        className
      )}
    >
      <span className={cn('h-2 w-2 rounded-full shrink-0', dot)} aria-hidden="true" />
      <span>{t.status[status]}</span>
    </span>
  );
};

interface SportBadgeProps {
  label: string;
  colorBadge?: BadgeColor;
  className?: string;
}

export const SportBadge: React.FC<SportBadgeProps> = ({
  label,
  colorBadge = 'emerald',
  className,
}) => {
  const style = BADGE_COLOR_STYLES[colorBadge] ?? BADGE_COLOR_STYLES.emerald;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap max-w-[200px]',
        style.bg,
        style.text,
        style.border,
        className
      )}
    >
      <span className={cn('h-2 w-2 rounded-full shrink-0', style.dot)} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
};

interface AgeBadgeProps {
  ageGroup: AgeGroup;
  t: Translations;
  className?: string;
}

export const AgeBadge: React.FC<AgeBadgeProps> = ({ ageGroup, t, className }) => {
  const isKids = ageGroup === 'kids';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold whitespace-nowrap',
        isKids
          ? 'bg-[var(--accent-cyan-soft)] text-[var(--accent-cyan)] border-[var(--accent-cyan-border)]'
          : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-strong)]',
        className
      )}
    >
      {t.ageGroups[ageGroup]}
    </span>
  );
};

interface PaymentStatusBadgeProps {
  status: MemberPaymentStatus;
  balanceDueMAD?: number;
  lang: Language;
  className?: string;
}

export const PaymentStatusBadge: React.FC<PaymentStatusBadgeProps> = ({
  status,
  balanceDueMAD = 0,
  lang,
  className,
}) => {
  if (status === 'PAID' && balanceDueMAD <= 0) return null;
  const isUnpaid = status === 'UNPAID';
  const label = isUnpaid
    ? lang === 'ar'
      ? 'غير مدفوع'
      : 'Non payé'
    : lang === 'ar'
      ? 'دفع جزئي'
      : 'Partiel';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap tabular-nums',
        isUnpaid
          ? 'bg-[var(--accent-rose-soft)] border-[var(--accent-rose-border)] text-[var(--accent-rose)]'
          : 'bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--accent-amber)]',
        className
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full shrink-0',
          isUnpaid ? 'bg-[var(--accent-rose)]' : 'bg-[var(--accent-amber)]'
        )}
        aria-hidden="true"
      />
      <span>{label}</span>
      {balanceDueMAD > 0 && (
        <span dir="ltr" className="font-mono font-extrabold">
          · {Math.round(balanceDueMAD).toLocaleString('en-US')} DH
        </span>
      )}
    </span>
  );
};

interface PaymentTypeBadgeProps {
  paymentType?: PaymentType;
  lang: Language;
  className?: string;
}

export const PaymentTypeBadge: React.FC<PaymentTypeBadgeProps> = ({
  paymentType = 'FULL',
  lang,
  className,
}) => {
  const isSettlement = paymentType === 'BALANCE_SETTLEMENT';
  const isPartial = paymentType === 'PARTIAL';
  const label = isSettlement
    ? lang === 'ar'
      ? 'تسوية'
      : 'Règlement'
    : isPartial
      ? lang === 'ar'
        ? 'جزئي'
        : 'Partiel'
      : lang === 'ar'
        ? 'كامل'
        : 'Complet';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap',
        isSettlement
          ? 'bg-[var(--accent-cyan-soft)] border-[var(--accent-cyan-border)] text-[var(--accent-cyan)]'
          : isPartial
            ? 'bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--accent-amber)]'
            : 'bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]',
        className
      )}
    >
      {label}
    </span>
  );
};

interface InsuranceBadgeProps {
  insurancePaidUntil?: string | null;
  lang: Language;
  showDate?: boolean;
  className?: string;
}

export const InsuranceBadge: React.FC<InsuranceBadgeProps> = ({
  insurancePaidUntil,
  lang,
  showDate = false,
  className,
}) => {
  const info = getInsuranceStatus(insurancePaidUntil);
  const isAr = lang === "ar";

  const label =
    info.status === "valid"
      ? isAr
        ? "مؤمّن"
        : "Assuré"
      : info.status === "expiring"
        ? isAr
          ? "قريب الانتهاء"
          : "Expire bientôt"
        : isAr
          ? "غير مؤمّن"
          : "Expiré";

  const title = info.formattedDate
    ? isAr
      ? `التأمين السنوي: ${info.formattedDate}`
      : `Assurance annuelle : ${info.formattedDate}`
    : isAr
      ? "لم يتم تسجيل التأمين السنوي"
      : "Aucune assurance annuelle enregistrée";

  const styleClass =
    info.status === "valid"
      ? "bg-[var(--accent-emerald-soft)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
      : info.status === "expiring"
        ? "bg-[var(--accent-amber-soft)] border-[var(--accent-amber-border)] text-[var(--accent-amber)]"
        : "bg-[var(--accent-rose-soft)] border-[var(--accent-rose-border)] text-[var(--accent-rose)]";

  const dotClass =
    info.status === "valid"
      ? "bg-[var(--accent-emerald)]"
      : info.status === "expiring"
        ? "bg-[var(--accent-amber)]"
        : "bg-[var(--accent-rose)]";

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap",
        styleClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClass)} aria-hidden="true" />
      <span>{label}</span>
      {showDate && info.formattedDate && (
        <span dir="ltr" className="font-num tabular-nums opacity-90">
          · {info.formattedDate}
        </span>
      )}
    </span>
  );
};
