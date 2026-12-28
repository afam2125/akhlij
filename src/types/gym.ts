export type Language = 'ar' | 'fr';

export type AgeGroup = 'adults' | 'kids';

export type PlanDuration =
  | 'day_pass'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual';

export type PaymentMethod = 'cash' | 'transfer' | 'association_fee';

export type ExpenseCategory =
  | 'electricity'
  | 'water'
  | 'cleaning'
  | 'equipment'
  | 'other';

export type MemberStatus = 'active' | 'expiring' | 'expired' | 'none';

export type AppView =
  | 'dashboard'
  | 'members'
  | 'checkin'
  | 'payments'
  | 'reports'
  | 'staff'
  | 'audit'
  | 'settings';

export type MemberFilterPreset =
  | 'all'
  | 'active'
  | 'expiring'
  | 'expired'
  | 'attention'
  | 'unpaid_balance'
  | 'uninsured';

export type MemberPaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

export type PaymentType = 'FULL' | 'PARTIAL' | 'BALANCE_SETTLEMENT';

export type UserRole = 'gerant' | 'owner';

export type AutoLockMinutes = 0 | 5 | 15 | 30;

export interface LocalAuthConfig {
  configured: boolean;
  pilotSkipped: boolean;
  saltHex: string;
  gerantHashHex: string;
  ownerHashHex: string;
  recoveryHashHex: string;
  autoLockMinutes: AutoLockMinutes;
  updatedAt: string;
}

export type CloudSyncStatus = 'synced' | 'pending' | 'offline' | 'syncing' | 'error';

export interface CloudSyncMeta {
  gymId: string;
  gymRegistered: boolean;
  lastSyncedAt: string | null;
  lastSyncedCloseouts: number;
  lastSyncedTransactions: number;
  lastError: string | null;
  lastErrorCode?: string | null;
}

export interface CloudCloseoutRecord {
  id: string;
  date: string;
  openingFloatMAD: number;
  cashPaymentsMAD: number;
  expensesMAD: number;
  expectedCashMAD: number;
  realCashMAD: number;
  varianceMAD: number;
  note?: string;
  closedAt: string;
}

export interface CloudTransactionRecord {
  id: string;
  type: 'payment' | 'expense';
  date: string;
  amountMAD: number;
  category: string;
  description: string;
  paymentMethod?: string;
  notes?: string;
  createdAt: string;
}

export interface CloudSyncSnapshot {
  gymId: string;
  gymName?: string;
  from: string;
  to: string;
  fetchedAt: string;
  closeouts: CloudCloseoutRecord[];
  transactions: CloudTransactionRecord[];
}

export type BadgeColor =
  | 'emerald'
  | 'teal'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'sky';

export interface SportPlan {
  id?: number;
  nameAr: string;
  nameFr: string;
  category: AgeGroup;
  monthlyPriceMAD: number;
  quarterlyPriceMAD: number;
  semiannualPriceMAD: number;
  annualPriceMAD: number;
  dayPassPriceMAD: number;
  colorBadge: BadgeColor;
  isActive: boolean;
}

export type DataScopeFilter = 'all' | 'real' | 'demo';

export type AuditLogAction =
  | 'create'
  | 'update'
  | 'void'
  | 'unpaid'
  | 'partial'
  | 'balance_settlement'
  | 'price_override'
  | 'demo_purge'
  | 'closeout'
  | 'json_export'
  | 'excel_export'
  | 'csv_export';

export interface AuditLogEntry {
  id: number;
  createdAt: string;
  actorRole: UserRole;
  action: AuditLogAction | string;
  entityType: string;
  entityId: string | null;
  isDemo: boolean;
  summaryJson: string | null;
  ipOrUa: string | null;
}

export interface DemoCounts {
  members: number;
  payments: number;
  expenses: number;
  checkins: number;
  closeouts: number;
  total: number;
}

export interface Member {
  id?: number;
  memberCode: string; // e.g., AKH-001
  fullName: string;
  phone: string;
  ageGroup: AgeGroup;
  sportPlanId: number;
  photoBase64?: string;
  cinOrGuardianNote?: string; // CIN for adults / Guardian name & phone for kids
  status: MemberStatus; // synced snapshot; UI always computes live status from latest payment
  createdAt: string; // ISO string
  planPrice?: number;
  amountPaid?: number;
  balanceDue?: number;
  paymentStatus?: MemberPaymentStatus;
  activeSubscriptionId?: string | null;
  insurancePaidUntil?: string | null;
  isDemo?: boolean;
  demoBatch?: string | null;
}

export interface Payment {
  id?: number;
  cloudId?: string;
  memberId: number;
  sportPlanId: number;
  planDuration: PlanDuration;
  amountMAD: number;
  paymentMethod: PaymentMethod;
  paymentType?: PaymentType;
  subscriptionId?: string;
  planPriceMAD?: number;
  standardPlanPriceMAD?: number;
  priceOverrideReason?: string;
  startDate: string; // YYYY-MM-DD (local)
  endDate: string; // YYYY-MM-DD (local)
  paidAt: string; // ISO string
  notes?: string;
  isInsurance?: boolean;
  isDemo?: boolean;
  demoBatch?: string | null;
  voidedAt?: string | null;
  voidedByRole?: UserRole | null;
  voidReason?: string | null;
}

export interface CheckIn {
  id?: number;
  memberId: number;
  memberCode: string;
  fullName: string;
  sportName: string;
  ageGroup: AgeGroup;
  checkedInAt: string; // ISO string
  wasExpired: boolean;
  isDemo?: boolean;
  demoBatch?: string | null;
}

export interface Expense {
  id?: number;
  cloudId?: string;
  date: string; // YYYY-MM-DD (local)
  category: ExpenseCategory;
  amountMAD: number;
  note?: string;
  spentAt: string; // ISO string
  staffId?: number | string | null;
  isDemo?: boolean;
  demoBatch?: string | null;
  voidedAt?: string | null;
  voidedByRole?: UserRole | null;
  voidReason?: string | null;
}

export interface CashCloseout {
  id?: number;
  cloudId?: string;
  date: string; // YYYY-MM-DD (local)
  openingFloatMAD: number;
  cashPaymentsMAD: number;
  expensesMAD: number;
  expectedCashMAD: number;
  realCashMAD: number;
  varianceMAD: number;
  note?: string;
  closedAt: string; // ISO string
  isDemo?: boolean;
  demoBatch?: string | null;
  voidedAt?: string | null;
  voidedByRole?: UserRole | null;
  voidReason?: string | null;
}

export interface StaffMember {
  id: number | string;
  name: string;
  role: string;
  monthlySalary: number;
  isActive: boolean;
  paidThisMonth: number;
  remainingToPay: number;
}

export interface SettingEntry {
  key: string;
  value: unknown;
}

export interface MemberWithSummary extends Member {
  id: number;
  computedStatus: MemberStatus;
  daysRemaining: number | null;
  latestPayment: Payment | null;
  sportPlan: SportPlan | null;
  totalPaymentsMAD: number;
  activeSubscriptionId: string | null;
  activePlanPriceMAD: number;
  activeAmountPaidMAD: number;
  balanceDueMAD: number;
  paymentStatus: MemberPaymentStatus;
  checkInCount: number;
  lastCheckInAt: string | null;
}

export interface BackupPayload {
  app: 'salle-de-sport-akhlij';
  version: 3;
  exportedAt: string;
  data: {
    sportsPlans: SportPlan[];
    members: Member[];
    payments: Payment[];
    checkins: CheckIn[];
    expenses: Expense[];
    cashCloseouts: CashCloseout[];
    openingFloatMAD?: number;
  };
}
