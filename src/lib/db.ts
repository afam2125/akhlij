import Dexie, { type Table } from 'dexie';
import type {
  AgeGroup,
  BackupPayload,
  CashCloseout,
  CheckIn,
  Expense,
  ExpenseCategory,
  Language,
  Member,
  Payment,
  PlanDuration,
  SettingEntry,
  SportPlan,
} from '@/types/gym';
import {
  DOUBLE_CHECKIN_COOLDOWN_MS,
  addDays,
  computeMemberStatus,
  todayISO,
} from './business-logic';

export const SETTING_KEYS = {
  HAS_SEEDED_V2: 'hasSeededDemoDataV2',
  LANGUAGE: 'language',
  OPENING_FLOAT: 'openingFloatMAD',
  LOCAL_AUTH: 'localAuthConfigV1',
  CLOUD_SYNC_META: 'cloudSyncMetaV1',
} as const;

export const DEFAULT_SPORTS_PLANS: Array<Omit<SportPlan, 'id'>> = [
  {
    nameAr: 'كمال الأجسام - كبار',
    nameFr: 'Musculation - Adultes',
    category: 'adults',
    dayPassPriceMAD: 20,
    monthlyPriceMAD: 150,
    quarterlyPriceMAD: 400,
    semiannualPriceMAD: 750,
    annualPriceMAD: 1400,
    colorBadge: 'emerald',
    isActive: true,
  },
  {
    nameAr: 'فنون القتال - كبار',
    nameFr: 'Arts Martiaux - Adultes',
    category: 'adults',
    dayPassPriceMAD: 25,
    monthlyPriceMAD: 160,
    quarterlyPriceMAD: 430,
    semiannualPriceMAD: 800,
    annualPriceMAD: 1500,
    colorBadge: 'indigo',
    isActive: true,
  },
  {
    nameAr: 'فنون القتال - صغار',
    nameFr: 'Arts Martiaux - Enfants',
    category: 'kids',
    dayPassPriceMAD: 15,
    monthlyPriceMAD: 100,
    quarterlyPriceMAD: 270,
    semiannualPriceMAD: 500,
    annualPriceMAD: 950,
    colorBadge: 'amber',
    isActive: true,
  },
  {
    nameAr: 'اشتراك شامل: كمال الأجسام + فنون القتال',
    nameFr: 'Accès Complet : Musculation + Arts Martiaux',
    category: 'adults',
    dayPassPriceMAD: 35,
    monthlyPriceMAD: 240,
    quarterlyPriceMAD: 650,
    semiannualPriceMAD: 1200,
    annualPriceMAD: 2200,
    colorBadge: 'violet',
    isActive: true,
  },
];

export class AkhlijGymDB extends Dexie {
  sportsPlans!: Table<SportPlan, number>;
  members!: Table<Member, number>;
  payments!: Table<Payment, number>;
  checkins!: Table<CheckIn, number>;
  expenses!: Table<Expense, number>;
  cashCloseouts!: Table<CashCloseout, number>;
  settings!: Table<SettingEntry, string>;

  constructor() {
    super('AkhlijGymDB');

    this.version(1).stores({
      members: '++id, &memberCode, fullName, phone, status, createdAt',
      payments: '++id, memberId, planType, paymentMethod, startDate, endDate, paidAt',
      checkins: '++id, memberId, memberCode, checkedInAt, wasExpired',
      settings: '&key',
    });

    this.version(2)
      .stores({
        sportsPlans: '++id, category, colorBadge, isActive',
        members: '++id, &memberCode, fullName, phone, ageGroup, sportPlanId, status, createdAt',
        payments: '++id, memberId, sportPlanId, planDuration, paymentMethod, startDate, endDate, paidAt',
        checkins: '++id, memberId, memberCode, sportName, ageGroup, checkedInAt, wasExpired',
        settings: '&key',
      })
      .upgrade(async (tx) => {
        const plansTable = tx.table<SportPlan, number>('sportsPlans');
        const membersTable = tx.table<Record<string, unknown>, number>('members');
        const paymentsTable = tx.table<Record<string, unknown>, number>('payments');
        const checkinsTable = tx.table<Record<string, unknown>, number>('checkins');

        let firstPlanId = 1;
        const planCount = await plansTable.count();
        if (planCount === 0) {
          const ids = await plansTable.bulkAdd(DEFAULT_SPORTS_PLANS, { allKeys: true });
          firstPlanId = ids[0] ?? 1;
        } else {
          const first = await plansTable.toCollection().first();
          firstPlanId = first?.id ?? 1;
        }

        await membersTable.toCollection().modify((m) => {
          if (!m.ageGroup) m.ageGroup = 'adults';
          if (typeof m.sportPlanId !== 'number') m.sportPlanId = firstPlanId;
          if (!m.cinOrGuardianNote && m.cinOrNotes) {
            m.cinOrGuardianNote = m.cinOrNotes;
          }
        });

        await paymentsTable.toCollection().modify((p) => {
          if (typeof p.sportPlanId !== 'number') p.sportPlanId = firstPlanId;
          if (!p.planDuration) {
            p.planDuration = (p.planType as PlanDuration) || 'monthly';
          }
        });

        await checkinsTable.toCollection().modify((c) => {
          if (!c.sportName) c.sportName = 'كمال الأجسام - كبار';
          if (!c.ageGroup) c.ageGroup = 'adults';
        });
      });

    // Additive v3 schema introducing expenses & cashCloseouts (preserves all existing data)
    this.version(3).stores({
      sportsPlans: '++id, category, colorBadge, isActive',
      members: '++id, &memberCode, fullName, phone, ageGroup, sportPlanId, status, createdAt',
      payments: '++id, memberId, sportPlanId, planDuration, paymentMethod, startDate, endDate, paidAt',
      checkins: '++id, memberId, memberCode, sportName, ageGroup, checkedInAt, wasExpired',
      expenses: '++id, date, category, spentAt',
      cashCloseouts: '++id, date, closedAt',
      settings: '&key',
    });
  }
}

export const db = new AkhlijGymDB();

/** Ensure default sports plans & opening float setting exist. NEVER auto-seeds demo members, transactions, or closeouts. */
export async function ensureSeeded(): Promise<void> {
  const planCount = await db.sportsPlans.count();
  if (planCount === 0) {
    await db.sportsPlans.bulkAdd(DEFAULT_SPORTS_PLANS);
  }

  const openingEntry = await db.settings.get(SETTING_KEYS.OPENING_FLOAT);
  if (!openingEntry) {
    await db.settings.put({ key: SETTING_KEYS.OPENING_FLOAT, value: 0 });
  }
}

/** Check whether any operational records already exist locally in Dexie. */
export async function hasAnyLocalRecords(): Promise<boolean> {
  const [members, payments, checkins, expenses, closeouts] = await Promise.all([
    db.members.count(),
    db.payments.count(),
    db.checkins.count(),
    db.expenses.count(),
    db.cashCloseouts.count(),
  ]);
  return members + payments + checkins + expenses + closeouts > 0;
}

/** Seed 8 realistic Moroccan members (mix of Adults/Kids, sports, statuses) + sample today cash activity. */
export async function seedDemoData(): Promise<void> {
  let plans = await db.sportsPlans.toArray();
  if (plans.length === 0) {
    await db.sportsPlans.bulkAdd(DEFAULT_SPORTS_PLANS);
    plans = await db.sportsPlans.toArray();
  }

  const bodybuildingId =
    plans.find((p) => p.nameFr.toLowerCase().includes('musculation') && !p.nameFr.includes('+'))?.id ??
    plans[0].id!;
  const martialAdultsId =
    plans.find((p) => p.category === 'adults' && p.nameFr.toLowerCase().includes('martiaux') && !p.nameFr.includes('+'))?.id ??
    plans[0].id!;
  const martialKidsId =
    plans.find((p) => p.category === 'kids')?.id ?? plans[0].id!;
  const comboId =
    plans.find((p) => p.nameFr.includes('+'))?.id ?? plans[0].id!;

  const today = todayISO();
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
  const daysAgoIso = (days: number) =>
    new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

  await db.transaction(
    'rw',
    [db.sportsPlans, db.members, db.payments, db.checkins, db.expenses, db.settings],
    async () => {
      const sample: Array<{
        member: Omit<Member, 'id'>;
        payment: Omit<Payment, 'id' | 'memberId'>;
      }> = [
        {
          member: {
            memberCode: 'AKH-001',
            fullName: 'يوسف أيت بنعلي',
            phone: '0661248590',
            ageGroup: 'adults',
            sportPlanId: comboId,
            cinOrGuardianNote: 'EE412890 · حصة مسائية',
            status: 'active',
            createdAt: daysAgoIso(180),
          },
          payment: {
            sportPlanId: comboId,
            planDuration: 'quarterly',
            amountMAD: 650,
            paymentMethod: 'cash',
            startDate: addDays(today, -12),
            endDate: addDays(today, 78),
            paidAt: hoursAgo(2.5),
            notes: 'اشتراك شامل · 3 أشهر',
          },
        },
        {
          member: {
            memberCode: 'AKH-002',
            fullName: 'حمزة العمراني',
            phone: '0708452319',
            ageGroup: 'adults',
            sportPlanId: bodybuildingId,
            cinOrGuardianNote: 'EE598211 · تمارين القوة',
            status: 'active',
            createdAt: daysAgoIso(95),
          },
          payment: {
            sportPlanId: bodybuildingId,
            planDuration: 'annual',
            amountMAD: 1400,
            paymentMethod: 'association_fee',
            startDate: addDays(today, -30),
            endDate: addDays(today, 335),
            paidAt: daysAgoIso(4),
          },
        },
        {
          member: {
            memberCode: 'AKH-003',
            fullName: 'أمين أيت الطالب',
            phone: '0668913402',
            ageGroup: 'kids',
            sportPlanId: martialKidsId,
            cinOrGuardianNote: 'ولي الأمر: حسن أيت الطالب · 0668913402',
            status: 'active',
            createdAt: daysAgoIso(60),
          },
          payment: {
            sportPlanId: martialKidsId,
            planDuration: 'quarterly',
            amountMAD: 270,
            paymentMethod: 'cash',
            startDate: addDays(today, -18),
            endDate: addDays(today, 72),
            paidAt: hoursAgo(1.4),
          },
        },
        {
          member: {
            memberCode: 'AKH-004',
            fullName: 'رشيد أوحسين',
            phone: '0654781236',
            ageGroup: 'adults',
            sportPlanId: martialAdultsId,
            cinOrGuardianNote: 'EE334102 · دوار اخليج',
            status: 'active',
            createdAt: daysAgoIso(48),
          },
          payment: {
            sportPlanId: martialAdultsId,
            planDuration: 'monthly',
            amountMAD: 160,
            paymentMethod: 'transfer',
            startDate: addDays(today, -9),
            endDate: addDays(today, 21),
            paidAt: daysAgoIso(9),
          },
        },
        {
          member: {
            memberCode: 'AKH-005',
            fullName: 'ريان بوجمعة',
            phone: '0642198735',
            ageGroup: 'kids',
            sportPlanId: martialKidsId,
            cinOrGuardianNote: 'ولي الأمر: لحسن بوجمعة · 0642198735',
            status: 'expiring',
            createdAt: daysAgoIso(32),
          },
          payment: {
            sportPlanId: martialKidsId,
            planDuration: 'monthly',
            amountMAD: 100,
            paymentMethod: 'cash',
            startDate: addDays(today, -27),
            endDate: addDays(today, 3),
            paidAt: daysAgoIso(27),
          },
        },
        {
          member: {
            memberCode: 'AKH-006',
            fullName: 'كريم بوزيان',
            phone: '0612904471',
            ageGroup: 'adults',
            sportPlanId: bodybuildingId,
            cinOrGuardianNote: 'EE771034 · أربع مرات في الأسبوع',
            status: 'expiring',
            createdAt: daysAgoIso(92),
          },
          payment: {
            sportPlanId: bodybuildingId,
            planDuration: 'quarterly',
            amountMAD: 400,
            paymentMethod: 'transfer',
            startDate: addDays(today, -89),
            endDate: addDays(today, 1),
            paidAt: daysAgoIso(2),
          },
        },
        {
          member: {
            memberCode: 'AKH-007',
            fullName: 'عبد الإله الطاهري',
            phone: '0771630928',
            ageGroup: 'adults',
            sportPlanId: martialAdultsId,
            cinOrGuardianNote: 'EE289455 · كيك بوكسينغ',
            status: 'expired',
            createdAt: daysAgoIso(75),
          },
          payment: {
            sportPlanId: martialAdultsId,
            planDuration: 'monthly',
            amountMAD: 160,
            paymentMethod: 'cash',
            startDate: addDays(today, -35),
            endDate: addDays(today, -5),
            paidAt: daysAgoIso(35),
          },
        },
        {
          member: {
            memberCode: 'AKH-008',
            fullName: 'آدم المنصوري',
            phone: '0698312054',
            ageGroup: 'kids',
            sportPlanId: martialKidsId,
            cinOrGuardianNote: 'ولي الأمر: سفيان المنصوري · 0698312054',
            status: 'expired',
            createdAt: daysAgoIso(110),
          },
          payment: {
            sportPlanId: martialKidsId,
            planDuration: 'monthly',
            amountMAD: 100,
            paymentMethod: 'cash',
            startDate: addDays(today, -42),
            endDate: addDays(today, -12),
            paidAt: daysAgoIso(42),
          },
        },
      ];

      const inserted: Array<{
        id: number;
        code: string;
        name: string;
        sportPlanId: number;
        ageGroup: AgeGroup;
      }> = [];

      for (const item of sample) {
        const id = await db.members.add(item.member);
        await db.payments.add({
          ...item.payment,
          memberId: id,
        });
        inserted.push({
          id,
          code: item.member.memberCode,
          name: item.member.fullName,
          sportPlanId: item.member.sportPlanId,
          ageGroup: item.member.ageGroup,
        });
      }

      const planNameById = new Map(plans.map((p) => [p.id!, p.nameAr]));

      await db.checkins.bulkAdd([
        {
          memberId: inserted[0].id,
          memberCode: inserted[0].code,
          fullName: inserted[0].name,
          sportName: planNameById.get(inserted[0].sportPlanId) ?? 'اشتراك شامل',
          ageGroup: inserted[0].ageGroup,
          checkedInAt: hoursAgo(3),
          wasExpired: false,
        },
        {
          memberId: inserted[1].id,
          memberCode: inserted[1].code,
          fullName: inserted[1].name,
          sportName: planNameById.get(inserted[1].sportPlanId) ?? 'كمال الأجسام - كبار',
          ageGroup: inserted[1].ageGroup,
          checkedInAt: hoursAgo(2),
          wasExpired: false,
        },
        {
          memberId: inserted[2].id,
          memberCode: inserted[2].code,
          fullName: inserted[2].name,
          sportName: planNameById.get(inserted[2].sportPlanId) ?? 'فنون القتال - صغار',
          ageGroup: inserted[2].ageGroup,
          checkedInAt: hoursAgo(1.2),
          wasExpired: false,
        },
      ]);

      await db.expenses.add({
        date: today,
        category: 'cleaning',
        amountMAD: 45,
        note: 'مواد النظافة اليومية',
        spentAt: hoursAgo(4),
      });

      await db.settings.put({ key: SETTING_KEYS.OPENING_FLOAT, value: 200 });
      await db.settings.put({ key: SETTING_KEYS.HAS_SEEDED_V2, value: true });
    }
  );
}

/** Clear all operational records while preserving configured sportsPlans & language. */
export async function clearAllMemberData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.members, db.payments, db.checkins, db.expenses, db.cashCloseouts, db.settings],
    async () => {
      await db.checkins.clear();
      await db.payments.clear();
      await db.members.clear();
      await db.expenses.clear();
      await db.cashCloseouts.clear();
      await db.settings.put({ key: SETTING_KEYS.OPENING_FLOAT, value: 0 });
      await db.settings.put({ key: SETTING_KEYS.HAS_SEEDED_V2, value: true });
    }
  );
}

export async function getSavedLanguage(): Promise<Language> {
  const entry = await db.settings.get(SETTING_KEYS.LANGUAGE);
  return entry?.value === 'fr' ? 'fr' : 'ar';
}

export async function saveLanguage(lang: Language): Promise<void> {
  await db.settings.put({ key: SETTING_KEYS.LANGUAGE, value: lang });
}

export async function getOpeningFloat(): Promise<number> {
  const entry = await db.settings.get(SETTING_KEYS.OPENING_FLOAT);
  const val = Number(entry?.value);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

export async function saveOpeningFloat(amount: number): Promise<void> {
  await db.settings.put({
    key: SETTING_KEYS.OPENING_FLOAT,
    value: Math.max(0, Number(amount) || 0),
  });
}

/** Keep member.status snapshot synced whenever payments change. */
export async function syncMemberStatusSnapshot(memberId: number): Promise<void> {
  const memberPayments = await db.payments.where('memberId').equals(memberId).toArray();
  const latest = memberPayments.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  const { status } = computeMemberStatus(latest?.endDate);
  await db.members.update(memberId, { status });
}

export interface CheckInAttemptResult {
  ok: boolean;
  reason?: 'duplicate_cooldown';
  minutesSinceLast?: number;
  checkIn?: CheckIn;
}

/** Log a check-in with a strict 30-minute duplicate guard for the same member. */
export async function logCheckInWithGuard(
  member: Member & { id: number },
  sportName: string,
  wasExpired: boolean
): Promise<CheckInAttemptResult> {
  const recent = await db.checkins.where('memberId').equals(member.id).toArray();
  recent.sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));

  const last = recent[0];
  if (last) {
    const elapsedMs = Date.now() - new Date(last.checkedInAt).getTime();
    if (elapsedMs >= 0 && elapsedMs < DOUBLE_CHECKIN_COOLDOWN_MS) {
      return {
        ok: false,
        reason: 'duplicate_cooldown',
        minutesSinceLast: Math.max(1, Math.floor(elapsedMs / 60000)),
      };
    }
  }

  const entry: CheckIn = {
    memberId: member.id,
    memberCode: member.memberCode,
    fullName: member.fullName,
    sportName,
    ageGroup: member.ageGroup,
    checkedInAt: new Date().toISOString(),
    wasExpired,
  };
  const id = await db.checkins.add(entry);
  return { ok: true, checkIn: { ...entry, id } };
}

/** Build a full v3 JSON backup payload including expenses & cashCloseouts. */
export async function createFullBackupPayload(): Promise<BackupPayload> {
  const [sportsPlans, members, payments, checkins, expenses, cashCloseouts, openingFloatMAD] =
    await Promise.all([
      db.sportsPlans.toArray(),
      db.members.toArray(),
      db.payments.toArray(),
      db.checkins.toArray(),
      db.expenses.toArray(),
      db.cashCloseouts.toArray(),
      getOpeningFloat(),
    ]);
  return {
    app: 'salle-de-sport-akhlij',
    version: 3,
    exportedAt: new Date().toISOString(),
    data: {
      sportsPlans,
      members,
      payments,
      checkins,
      expenses,
      cashCloseouts,
      openingFloatMAD,
    },
  };
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: BackupPayload;
  summary?: {
    sportsPlans: number;
    members: number;
    payments: number;
    checkins: number;
    expenses: number;
    cashCloseouts: number;
    exportedAt: string;
  };
}

const VALID_DURATIONS = new Set<PlanDuration>([
  'day_pass',
  'monthly',
  'quarterly',
  'semiannual',
  'annual',
]);

const VALID_EXPENSE_CATEGORIES = new Set<ExpenseCategory>([
  'electricity',
  'water',
  'cleaning',
  'equipment',
  'other',
]);

/** Strictly validate an imported JSON backup file (supports v3, v2, and legacy v1). */
export function validateBackupJson(rawText: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(rawText) as {
      exportedAt?: string;
      data?: {
        sportsPlans?: SportPlan[];
        members?: Array<Record<string, unknown>>;
        payments?: Array<Record<string, unknown>>;
        checkins?: Array<Record<string, unknown>>;
        expenses?: Array<Record<string, unknown>>;
        cashCloseouts?: Array<Record<string, unknown>>;
        openingFloatMAD?: number;
      };
    };
    const data = parsed?.data;
    if (
      !data ||
      !Array.isArray(data.members) ||
      !Array.isArray(data.payments) ||
      !Array.isArray(data.checkins)
    ) {
      return { valid: false, error: 'Missing required tables (members, payments, checkins)' };
    }

    const plans: SportPlan[] =
      Array.isArray(data.sportsPlans) && data.sportsPlans.length > 0
        ? data.sportsPlans
        : DEFAULT_SPORTS_PLANS.map((p, idx) => ({ ...p, id: idx + 1 }));

    const fallbackPlanId = plans[0]?.id ?? 1;

    const normalizedMembers: Member[] = data.members.map((raw) => {
      if (!raw || typeof raw.memberCode !== 'string' || typeof raw.fullName !== 'string') {
        throw new Error('Malformed member record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberCode: raw.memberCode,
        fullName: raw.fullName,
        phone: typeof raw.phone === 'string' ? raw.phone : '',
        ageGroup: raw.ageGroup === 'kids' ? 'kids' : 'adults',
        sportPlanId: typeof raw.sportPlanId === 'number' ? raw.sportPlanId : fallbackPlanId,
        photoBase64: typeof raw.photoBase64 === 'string' ? raw.photoBase64 : undefined,
        cinOrGuardianNote:
          typeof raw.cinOrGuardianNote === 'string'
            ? raw.cinOrGuardianNote
            : typeof raw.cinOrNotes === 'string'
              ? raw.cinOrNotes
              : undefined,
        status:
          raw.status === 'active' ||
          raw.status === 'expiring' ||
          raw.status === 'expired' ||
          raw.status === 'none'
            ? raw.status
            : 'none',
        createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      };
    });

    const normalizedPayments: Payment[] = data.payments.map((raw) => {
      const duration = (raw.planDuration ?? raw.planType) as PlanDuration;
      if (
        !raw ||
        typeof raw.memberId !== 'number' ||
        typeof raw.amountMAD !== 'number' ||
        !VALID_DURATIONS.has(duration) ||
        typeof raw.startDate !== 'string' ||
        typeof raw.endDate !== 'string'
      ) {
        throw new Error('Malformed payment record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberId: raw.memberId,
        sportPlanId: typeof raw.sportPlanId === 'number' ? raw.sportPlanId : fallbackPlanId,
        planDuration: duration,
        amountMAD: raw.amountMAD,
        paymentMethod:
          raw.paymentMethod === 'transfer' || raw.paymentMethod === 'association_fee'
            ? raw.paymentMethod
            : 'cash',
        startDate: raw.startDate,
        endDate: raw.endDate,
        paidAt: typeof raw.paidAt === 'string' ? raw.paidAt : new Date().toISOString(),
        notes: typeof raw.notes === 'string' ? raw.notes : undefined,
      };
    });

    const normalizedCheckins: CheckIn[] = data.checkins.map((raw) => {
      if (!raw || typeof raw.memberId !== 'number' || typeof raw.checkedInAt !== 'string') {
        throw new Error('Malformed check-in record');
      }
      return {
        id: typeof raw.id === 'number' ? raw.id : undefined,
        memberId: raw.memberId,
        memberCode: typeof raw.memberCode === 'string' ? raw.memberCode : '',
        fullName: typeof raw.fullName === 'string' ? raw.fullName : '',
        sportName: typeof raw.sportName === 'string' ? raw.sportName : plans[0].nameAr,
        ageGroup: raw.ageGroup === 'kids' ? 'kids' : 'adults',
        checkedInAt: raw.checkedInAt,
        wasExpired: Boolean(raw.wasExpired),
      };
    });

    const normalizedExpenses: Expense[] = Array.isArray(data.expenses)
      ? data.expenses
          .filter((raw) => raw && typeof raw.amountMAD === 'number')
          .map((raw) => ({
            id: typeof raw.id === 'number' ? raw.id : undefined,
            date: typeof raw.date === 'string' ? raw.date : todayISO(),
            category: VALID_EXPENSE_CATEGORIES.has(raw.category as ExpenseCategory)
              ? (raw.category as ExpenseCategory)
              : 'other',
            amountMAD: Number(raw.amountMAD),
            note: typeof raw.note === 'string' ? raw.note : undefined,
            spentAt: typeof raw.spentAt === 'string' ? raw.spentAt : new Date().toISOString(),
          }))
      : [];

    const normalizedCloseouts: CashCloseout[] = Array.isArray(data.cashCloseouts)
      ? data.cashCloseouts
          .filter((raw) => raw && typeof raw.expectedCashMAD === 'number')
          .map((raw) => ({
            id: typeof raw.id === 'number' ? raw.id : undefined,
            date: typeof raw.date === 'string' ? raw.date : todayISO(),
            openingFloatMAD: Number(raw.openingFloatMAD) || 0,
            cashPaymentsMAD: Number(raw.cashPaymentsMAD) || 0,
            expensesMAD: Number(raw.expensesMAD) || 0,
            expectedCashMAD: Number(raw.expectedCashMAD) || 0,
            realCashMAD: Number(raw.realCashMAD) || 0,
            varianceMAD: Number(raw.varianceMAD) || 0,
            note: typeof raw.note === 'string' ? raw.note : undefined,
            closedAt: typeof raw.closedAt === 'string' ? raw.closedAt : new Date().toISOString(),
          }))
      : [];

    const payload: BackupPayload = {
      app: 'salle-de-sport-akhlij',
      version: 3,
      exportedAt:
        typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      data: {
        sportsPlans: plans,
        members: normalizedMembers,
        payments: normalizedPayments,
        checkins: normalizedCheckins,
        expenses: normalizedExpenses,
        cashCloseouts: normalizedCloseouts,
        openingFloatMAD:
          typeof data.openingFloatMAD === 'number' && data.openingFloatMAD >= 0
            ? data.openingFloatMAD
            : 0,
      },
    };

    return {
      valid: true,
      payload,
      summary: {
        sportsPlans: plans.length,
        members: normalizedMembers.length,
        payments: normalizedPayments.length,
        checkins: normalizedCheckins.length,
        expenses: normalizedExpenses.length,
        cashCloseouts: normalizedCloseouts.length,
        exportedAt: payload.exportedAt,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'File is not valid JSON',
    };
  }
}

/** Overwrite the entire local database with a validated backup payload atomically. */
export async function restoreFullBackup(payload: BackupPayload): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.sportsPlans,
      db.members,
      db.payments,
      db.checkins,
      db.expenses,
      db.cashCloseouts,
      db.settings,
    ],
    async () => {
      await db.checkins.clear();
      await db.payments.clear();
      await db.members.clear();
      await db.sportsPlans.clear();
      await db.expenses.clear();
      await db.cashCloseouts.clear();

      if (payload.data.sportsPlans.length > 0) {
        await db.sportsPlans.bulkPut(payload.data.sportsPlans);
      }
      if (payload.data.members.length > 0) {
        await db.members.bulkPut(payload.data.members);
      }
      if (payload.data.payments.length > 0) {
        await db.payments.bulkPut(payload.data.payments);
      }
      if (payload.data.checkins.length > 0) {
        await db.checkins.bulkPut(payload.data.checkins);
      }
      if (payload.data.expenses.length > 0) {
        await db.expenses.bulkPut(payload.data.expenses);
      }
      if (payload.data.cashCloseouts.length > 0) {
        await db.cashCloseouts.bulkPut(payload.data.cashCloseouts);
      }
      await db.settings.put({
        key: SETTING_KEYS.OPENING_FLOAT,
        value: payload.data.openingFloatMAD ?? 0,
      });
      await db.settings.put({ key: SETTING_KEYS.HAS_SEEDED_V2, value: true });
    }
  );
}
