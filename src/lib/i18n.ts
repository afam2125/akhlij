import type {
  AgeGroup,
  ExpenseCategory,
  Language,
  MemberStatus,
  PaymentMethod,
  PlanDuration,
} from '@/types/gym';

export interface Translations {
  brandName: string;
  brandSubtitle: string;
  location: string;
  nav: {
    dashboard: string;
    members: string;
    checkin: string;
    payments: string;
    reports: string;
    settings: string;
  };
  common: {
    addMember: string;
    save: string;
    cancel: string;
    close: string;
    delete: string;
    edit: string;
    print: string;
    renew: string;
    renewNow: string;
    whatsapp: string;
    qrCard: string;
    search: string;
    all: string;
    actions: string;
    confirm: string;
    yes: string;
    no: string;
    loading: string;
    date: string;
    notes: string;
    phone: string;
    memberCode: string;
    fullName: string;
    daysLeft: string;
    daysOverdue: string;
    endsToday: string;
    endsTomorrow: string;
    noSubscription: string;
    offlineBadge: string;
    localReady: string;
    offlineMode: string;
    installApp: string;
    installIOS: string;
    iosInstallTitle: string;
    iosInstallStep1: string;
    iosInstallStep2: string;
    currency: string;
    optional: string;
    today: string;
    sport: string;
    category: string;
    active: string;
    inactive: string;
    commandPlaceholder: string;
    noCommandMatches: string;
  };
  ageGroups: Record<AgeGroup, string>;
  status: Record<MemberStatus, string>;
  plans: Record<PlanDuration, string>;
  methods: Record<PaymentMethod, string>;
  expenseCategories: Record<ExpenseCategory, string>;
  dashboard: {
    title: string;
    subtitle: string;
    quickCheckIn: string;
    quickAddMember: string;
    quickRenew: string;
    quickExpense: string;
    quickCloseout: string;
    heroCashToday: string;
    heroPaidLabel: string;
    heroExpensesLabel: string;
    kpiDrawerExpected: string;
    kpiDrawerHint: string;
    kpiTodayCheckins: string;
    kpiActiveTarget: string;
    kpiExpiringOverdue: string;
    kpiExpiringClickHint: string;
    liveFeedTitle: string;
    liveFeedSubtitle: string;
    liveFeedFilterPlaceholder: string;
    liveFeedEmpty: string;
    priorityQueueTitle: string;
    priorityQueueSubtitle: string;
    priorityQueueEmpty: string;
    recentCheckinsTitle: string;
    recentCheckinsEmpty: string;
    checkedInShortToast: string;
    viewAllMembers: string;
  };
  cashDrawer: {
    expenseTitle: string;
    expenseSubtitle: string;
    expenseCategoryLabel: string;
    expenseAmountLabel: string;
    expenseNotePlaceholder: string;
    saveExpenseBtn: string;
    expenseSavedToast: string;
    expenseDeletedToast: string;
    closeoutTitle: string;
    closeoutSubtitle: string;
    expectedColumnTitle: string;
    realColumnTitle: string;
    openingFloatLabel: string;
    cashPaymentsTodayLabel: string;
    expensesTodayLabel: string;
    expectedCashLabel: string;
    realCashInputLabel: string;
    varianceLabel: string;
    varianceBalanced: string;
    varianceSurplus: string;
    varianceSmallDiff: string;
    varianceShortage: string;
    carryForwardLabel: string;
    confirmCloseoutBtn: string;
    closeoutSavedToast: string;
    closeoutNotePlaceholder: string;
    tabExpenses: string;
    emptyExpenses: string;
    emptyCloseouts: string;
    recentCloseoutsTitle: string;
    exportExpensesCsvBtn: string;
  };
  members: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyDescription: string;
    noMatches: string;
    resetFilters: string;
    addTitle: string;
    editTitle: string;
    photoLabel: string;
    uploadPhoto: string;
    removePhoto: string;
    cinLabelAdult: string;
    cinPlaceholderAdult: string;
    guardianLabelKids: string;
    guardianPlaceholderKids: string;
    initialPlanSection: string;
    includeInitialPlan: string;
    duplicatePhoneWarning: string;
    duplicatePhoneKidsHint: string;
    duplicatePhoneConfirm: string;
    detailTitle: string;
    paymentHistory: string;
    checkinHistory: string;
    noPayments: string;
    noCheckins: string;
    totalPaid: string;
    totalVisits: string;
    joinedAt: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    savedToast: string;
    updatedToast: string;
    deletedToast: string;
    phoneRequired: string;
    nameRequired: string;
    priceAutoFilled: string;
    allSports: string;
    allAges: string;
    filterAttention: string;
  };
  renewal: {
    title: string;
    subtitle: string;
    smartNoticeActive: string;
    smartNoticeExpired: string;
    sportLabel: string;
    planLabel: string;
    amountLabel: string;
    methodLabel: string;
    startDateLabel: string;
    endDateLabel: string;
    notesPlaceholder: string;
    confirmRenewal: string;
    renewedToast: string;
    selectMemberTitle: string;
    selectMemberDesc: string;
    resetToAutoPrice: string;
  };
  checkin: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    scannerHint: string;
    openCameraQr: string;
    stopCameraQr: string;
    cameraTitle: string;
    cameraError: string;
    cameraNotSupported: string;
    checkInBtn: string;
    todayLogTitle: string;
    todayLogEmpty: string;
    emptySearch: string;
    noMemberFound: string;
    successBannerTitle: string;
    successBannerSub: string;
    cooldownWarningTitle: string;
    cooldownWarningBody: string;
    alertExpiringTitle: string;
    alertExpiredTitle: string;
    alertExpiringBody: string;
    alertExpiredBody: string;
    alertNoPlanTitle: string;
    alertNoPlanBody: string;
    dismiss: string;
    checkedInToast: string;
    loggedWithWarning: string;
    qrInvalidCode: string;
  };
  payments: {
    title: string;
    subtitle: string;
    tabLedger: string;
    tabExpenses: string;
    tabBackup: string;
    addPaymentBtn: string;
    addPaymentTitle: string;
    selectMember: string;
    monthFilterAll: string;
    totalShown: string;
    paymentsCount: string;
    emptyLedger: string;
    receiptBtn: string;
    backupTitle: string;
    backupSubtitle: string;
    exportJsonBtn: string;
    importJsonBtn: string;
    exportMembersCsvBtn: string;
    exportPaymentsCsvBtn: string;
    jsonExportedToast: string;
    csvExportedToast: string;
    invalidBackupToast: string;
    restoreModalTitle: string;
    restoreModalBody: string;
    restoreSummaryLabel: string;
    restoreConfirmBtn: string;
    restoreSuccessToast: string;
    demoSectionTitle: string;
    demoSectionBody: string;
    clearDemoBtn: string;
    clearDemoConfirmTitle: string;
    clearDemoConfirmBody: string;
    clearDemoSuccessToast: string;
    loadDemoBtn: string;
    loadDemoSuccessToast: string;
  };
  settings: {
    title: string;
    subtitle: string;
    addSportBtn: string;
    editSportTitle: string;
    addSportTitle: string;
    nameArLabel: string;
    nameFrLabel: string;
    categoryLabel: string;
    colorLabel: string;
    isActiveLabel: string;
    pricesHeading: string;
    savedToast: string;
    createdToast: string;
    deletedToast: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    cannotDeleteLast: string;
    emptyTitle: string;
    restoreDefaultsBtn: string;
    restoreDefaultsToast: string;
  };
  receipt: {
    title: string;
    thermalLabel: string;
    a4Label: string;
    receiptNumber: string;
    paidAt: string;
    member: string;
    sport: string;
    category: string;
    plan: string;
    period: string;
    method: string;
    amountPaid: string;
    footerNote: string;
    signature: string;
    printNow: string;
  };
  card: {
    title: string;
    subtitle: string;
    memberIdLabel: string;
    validUntil: string;
    scanHint: string;
    printCard: string;
  };
  reports: {
    title: string;
    subtitle: string;
    presetToday: string;
    preset7Days: string;
    presetThisMonth: string;
    presetLastMonth: string;
    presetThisYear: string;
    presetCustom: string;
    fromDate: string;
    toDate: string;
    kpiRevenue: string;
    kpiExpenses: string;
    kpiNetCash: string;
    kpiVariance: string;
    kpiRevenueCount: string;
    kpiExpensesCount: string;
    kpiCloseoutsCount: string;
    kpiNetSubtitle: string;
    chartTitle: string;
    chartSubtitleDaily: string;
    chartSubtitleMonthly: string;
    chartRevenue: string;
    chartExpenses: string;
    chartEmpty: string;
    tabCloseouts: string;
    tabLedger: string;
    tabCheckins: string;
    colDate: string;
    colOpeningFloat: string;
    colExpected: string;
    colReal: string;
    colVariance: string;
    colNotes: string;
    colType: string;
    colDescription: string;
    colSportCategory: string;
    colAmount: string;
    typeIn: string;
    typeOut: string;
    emptyCloseouts: string;
    emptyLedger: string;
    emptyCheckins: string;
    totalVisits: string;
    searchCheckinsPlaceholder: string;
    exportCsvBtn: string;
    exportExcelBtn: string;
    exportJsonBtn: string;
    csvExportedToast: string;
    excelExportedToast: string;
    jsonExportedToast: string;
    emptyExportCloseouts: string;
    emptyExportLedger: string;
    emptyExportCheckins: string;
    emptyExportAll: string;
    emptyExportHint: string;
    switchExportLedgerBtn: string;
    switchExportExcelBtn: string;
    recordsCount: string;
    periodLabel: string;
  };
  auth: {
    lockDesk: string;
    setupPinsCta: string;
    pilotBadge: string;
    offlineBadge: string;
    screenTitle: string;
    screenSubtitle: string;
    roleGerant: string;
    roleGerantDesc: string;
    roleOwner: string;
    roleOwnerDesc: string;
    enterPinPrompt: string;
    pinHintLength: string;
    keyClear: string;
    keyBackspace: string;
    keySubmit: string;
    wrongPinError: string;
    attemptsLeft: string;
    lockoutBanner: string;
    unlockSuccess: string;
    forgotPinLink: string;
    ownerOnlyHint: string;
    restrictedViewNotice: string;
    setupTitle: string;
    setupSubtitle: string;
    setupStep1Title: string;
    setupStep1Desc: string;
    setupStep2Title: string;
    setupStep2Desc: string;
    setupConfirmPinLabel: string;
    setupNewPinLabel: string;
    setupPinInvalid: string;
    setupPinMismatch: string;
    setupSamePinWarning: string;
    setupNextStep: string;
    setupBackStep: string;
    setupSavePins: string;
    setupCancelBtn: string;
    recoveryDisplayTitle: string;
    recoveryDisplayDesc: string;
    recoveryDisplayWarning: string;
    copyCodeBtn: string;
    copiedCodeToast: string;
    recoveryContinueBtn: string;
    skipPilotLink: string;
    skipConfirmTitle: string;
    skipConfirmBody: string;
    skipConfirmCheckbox: string;
    skipConfirmBtn: string;
    forgotTitle: string;
    forgotSubtitle: string;
    forgotTabCode: string;
    forgotTabReset: string;
    recoveryCodeLabel: string;
    recoveryCodePlaceholder: string;
    verifyCodeBtn: string;
    invalidRecoveryCode: string;
    resetWarningBox: string;
    resetTypePrompt: string;
    resetTypePlaceholder: string;
    resetAckCheckbox: string;
    resetPinsBtn: string;
    resetSuccessToast: string;
    backToUnlock: string;
    settingsCardTitle: string;
    settingsCardSubtitle: string;
    statusActive: string;
    statusPilot: string;
    autoLockLabel: string;
    autoLockOff: string;
    autoLockMinutes: string;
    autoLockSavedToast: string;
    changeGerantPinTitle: string;
    changeOwnerPinTitle: string;
    currentOwnerPinLabel: string;
    newPinInputLabel: string;
    confirmNewPinLabel: string;
    updatePinBtn: string;
    pinUpdatedToast: string;
    wrongOwnerPinError: string;
    regenRecoveryTitle: string;
    regenRecoveryDesc: string;
    regenRecoveryBtn: string;
    regenRecoveryToast: string;
    managePinsBtn: string;
    enableLockBtn: string;
    dataSafeNote: string;
  };
  cloudSync: {
    statusSynced: string;
    statusPending: string;
    statusOffline: string;
    statusSyncing: string;
    syncNowBtn: string;
    syncToCloudBtn: string;
    refreshCloudBtn: string;
    syncedToast: string;
    syncedCountsToast: string;
    lastSyncedCountsLabel: string;
    cloudRefreshedToast: string;
    pendingCountHint: string;
    neverSynced: string;
    lastSyncedAt: string;
    cardTitle: string;
    cardSubtitle: string;
    gymIdLabel: string;
    recordsSummary: string;
    sourceLocal: string;
    sourceCloud: string;
    cloudBannerTitle: string;
    cloudBannerSubtitle: string;
    cloudEmptyHint: string;
    pinDialogPushTitle: string;
    pinDialogPushDesc: string;
    pinDialogFirstRegHint: string;
    pinDialogPullTitle: string;
    pinDialogPullDesc: string;
    ownerPinLabel: string;
    gerantPinLabel: string;
    currentPinLabel: string;
    firstRegToggle: string;
    confirmSyncBtn: string;
    confirmRefreshBtn: string;
    pinMemoryNote: string;
  };
}

export const translations: Record<Language, Translations> = {
  ar: {
    brandName: 'الجمعية الرياضية اخليج',
    brandSubtitle: 'Salle de sport Akhlij',
    location: 'دوار اخليج، أوريكا 42450',
    nav: {
      dashboard: 'لوحة القيادة',
      members: 'المنخرطون',
      checkin: 'تسجيل الحضور',
      payments: 'المداخيل والصندوق',
      reports: 'السجل والتقارير',
      settings: 'الرياضات والأثمنة',
    },
    common: {
      addMember: 'منخرط جديد',
      save: 'حفظ',
      cancel: 'إلغاء',
      close: 'إغلاق',
      delete: 'حذف',
      edit: 'تعديل',
      print: 'طباعة',
      renew: 'تجديد',
      renewNow: 'جدد الآن',
      whatsapp: 'واتساب',
      qrCard: 'بطاقة QR',
      search: 'بحث',
      all: 'الكل',
      actions: 'إجراءات',
      confirm: 'تأكيد',
      yes: 'نعم',
      no: 'لا',
      loading: 'جاري التحميل...',
      date: 'التاريخ',
      notes: 'ملاحظات',
      phone: 'الهاتف',
      memberCode: 'رقم البطاقة',
      fullName: 'الاسم الكامل',
      daysLeft: 'باقي {n} أيام',
      daysOverdue: 'منتهي منذ {n} أيام',
      endsToday: 'ينتهي اليوم',
      endsTomorrow: 'ينتهي غداً',
      noSubscription: 'بدون اشتراك',
      offlineBadge: 'وضع بدون إنترنت — البيانات محفوظة محلياً',
      localReady: 'محلي · جاهز بدون إنترنت',
      offlineMode: 'بدون إنترنت · محفوظ محلياً',
      installApp: 'تثبيت التطبيق',
      installIOS: 'تثبيت على iOS',
      iosInstallTitle: 'التثبيت على iPhone / iPad',
      iosInstallStep1: '1. اضغط على زر المشاركة (Share) في متصفح Safari.',
      iosInstallStep2: '2. اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).',
      currency: 'درهم',
      optional: 'اختياري',
      today: 'اليوم',
      sport: 'الرياضة',
      category: 'الفئة',
      active: 'مفعل',
      inactive: 'متوقف',
      commandPlaceholder: 'بحث فوري عن منخرط (Ctrl+K أو /)...',
      noCommandMatches: 'لا يوجد منخرط مطابق للبحث.',
    },
    ageGroups: {
      adults: 'كبار',
      kids: 'صغار',
    },
    status: {
      active: 'نشط',
      expiring: 'قريب الانتهاء',
      expired: 'منتهي',
      none: 'بدون اشتراك',
    },
    plans: {
      day_pass: 'حصة يومية',
      monthly: 'شهري (1 شهر)',
      quarterly: 'ربع سنوي (3 أشهر)',
      semiannual: 'نصف سنوي (6 أشهر)',
      annual: 'سنوي (12 شهراً)',
    },
    methods: {
      cash: 'نقداً (Espèces)',
      transfer: 'تحويل بنكي',
      association_fee: 'واجب الانخراط',
    },
    expenseCategories: {
      electricity: 'الكهرباء',
      water: 'الماء',
      cleaning: 'النظافة',
      equipment: 'التجهيزات والإصلاح',
      other: 'مصاريف أخرى',
    },
    dashboard: {
      title: 'لوحة القيادة',
      subtitle: 'نظرة سريعة على الصندوق والحضور والمنخرطين',
      quickCheckIn: 'تسجيل حضور',
      quickAddMember: 'منخرط جديد',
      quickRenew: 'تجديد اشتراك',
      quickExpense: 'مصروف يومي',
      quickCloseout: 'إغلاق الصندوق',
      heroCashToday: 'مداخيل اليوم النقدية',
      heroPaidLabel: 'الاشتراكات',
      heroExpensesLabel: 'المصاريف',
      kpiDrawerExpected: 'الصندوق المتوقع',
      kpiDrawerHint: 'الرصيد الافتتاحي + النقدي − المصاريف',
      kpiTodayCheckins: 'حضور اليوم',
      kpiActiveTarget: 'من أصل {n} نشط',
      kpiExpiringOverdue: 'قريب الانتهاء ومنتهي',
      kpiExpiringClickHint: 'اضغط للتصفية وإرسال تذكير واتساب',
      liveFeedTitle: 'تسجيل الحضور السريع والنشاط',
      liveFeedSubtitle: 'سجل الحضور أو أرسل تذكير واتساب بنقرة واحدة',
      liveFeedFilterPlaceholder: 'تصفية سريعة بالاسم أو الرمز...',
      liveFeedEmpty: 'لا يوجد منخرطون حالياً. أضف أول منخرط للبدء.',
      priorityQueueTitle: 'أولوية المتابعة اليوم',
      priorityQueueSubtitle: '5 أيام أو أقل / منتهي',
      priorityQueueEmpty: 'ممتاز! جميع الاشتراكات نشطة.',
      recentCheckinsTitle: 'آخر حضور اليوم',
      recentCheckinsEmpty: 'لم يُسجل أي حضور اليوم بعد.',
      checkedInShortToast: '✓ تم تسجيل الحضور — {info}',
      viewAllMembers: 'عرض الكل',
    },
    cashDrawer: {
      expenseTitle: 'تسجيل مصروف يومي',
      expenseSubtitle: 'يُخصم تلقائياً من الصندوق المتوقع لليوم',
      expenseCategoryLabel: 'فئة المصروف',
      expenseAmountLabel: 'المبلغ (درهم)',
      expenseNotePlaceholder: 'مثال: فاتورة ماء أو شراء مواد تنظيف...',
      saveExpenseBtn: 'حفظ المصروف',
      expenseSavedToast: 'تم تسجيل المصروف وخصمه من الصندوق',
      expenseDeletedToast: 'تم حذف المصروف',
      closeoutTitle: 'إغلاق الصندوق اليومي',
      closeoutSubtitle: 'مقارنة المبلغ المتوقع مع المبلغ الفعلي في الصندوق',
      expectedColumnTitle: 'الصندوق المتوقع',
      realColumnTitle: 'المبلغ الفعلي المحسوب',
      openingFloatLabel: 'الرصيد الافتتاحي (Fond de caisse)',
      cashPaymentsTodayLabel: 'الأداءات النقدية اليوم',
      expensesTodayLabel: 'مصاريف اليوم',
      expectedCashLabel: 'الإجمالي المتوقع',
      realCashInputLabel: 'أدخل المبلغ الفعلي (درهم)',
      varianceLabel: 'الفارق',
      varianceBalanced: 'متوازن تماماً',
      varianceSurplus: 'فائض في الصندوق',
      varianceSmallDiff: 'فارق بسيط للمراجعة',
      varianceShortage: 'عجز في الصندوق',
      carryForwardLabel: 'اعتماد المبلغ الفعلي كرصيد افتتاحي للغد',
      confirmCloseoutBtn: 'تأكيد إغلاق الصندوق',
      closeoutSavedToast: 'تم حفظ إغلاق الصندوق بنجاح',
      closeoutNotePlaceholder: 'ملاحظة اختيارية حول الإغلاق...',
      tabExpenses: 'المصاريف والصندوق',
      emptyExpenses: 'لا توجد مصاريف مسجلة بعد.',
      emptyCloseouts: 'لم يتم تسجيل أي إغلاق صندوق بعد.',
      recentCloseoutsTitle: 'سجل إغلاقات الصندوق',
      exportExpensesCsvBtn: 'تصدير المصاريف (CSV)',
    },
    members: {
      title: 'المنخرطون',
      subtitle: 'إدارة ملفات الكبار والصغار، الرياضات، بطاقات QR، والاشتراكات',
      searchPlaceholder: 'ابحث بالاسم، الهاتف، أو رقم البطاقة (AKH-001)...',
      emptyTitle: 'لا يوجد منخرطون حالياً',
      emptyDescription: 'أضف أول منخرط لبدء تتبع الرياضات والاشتراكات وتسجيل الحضور.',
      noMatches: 'لا توجد نتائج مطابقة للبحث أو التصفية.',
      resetFilters: 'إعادة ضبط البحث',
      addTitle: 'إضافة منخرط جديد',
      editTitle: 'تعديل بيانات المنخرط',
      photoLabel: 'صورة المنخرط',
      uploadPhoto: 'اختيار صورة',
      removePhoto: 'حذف الصورة',
      cinLabelAdult: 'رقم البطاقة الوطنية أو ملاحظات',
      cinPlaceholderAdult: 'مثال: EE123456 · دوار اخليج',
      guardianLabelKids: 'اسم ولي الأمر ورقم هاتفه / ملاحظات',
      guardianPlaceholderKids: 'مثال: ولي الأمر: محمد أوحسين · 0661...',
      initialPlanSection: 'الاشتراك الأولي',
      includeInitialPlan: 'تسجيل أول اشتراك مع الدفع الآن',
      duplicatePhoneWarning: 'تنبيه: رقم الهاتف مسجل مسبقاً للمنخرط',
      duplicatePhoneKidsHint: 'إذا كان هذا المنخرط من فئة الصغار ويستعمل رقم ولي الأمر، يمكنك التأكيد والمتابعة.',
      duplicatePhoneConfirm: 'السماح بحفظ هذا المنخرط رغم تكرار رقم الهاتف',
      detailTitle: 'ملف المنخرط',
      paymentHistory: 'سجل الأداءات والاشتراكات',
      checkinHistory: 'سجل الحضور الأخير',
      noPayments: 'لا توجد أداءات مسجلة بعد.',
      noCheckins: 'لا يوجد سجل حضور بعد.',
      totalPaid: 'مجموع الأداءات',
      totalVisits: 'عدد الحصص المسجلة',
      joinedAt: 'تاريخ التسجيل',
      deleteConfirmTitle: 'حذف المنخرط نهائياً؟',
      deleteConfirmBody: 'سيتم حذف بيانات المنخرط وجميع أداءاته وسجل حضوره من هذا الجهاز.',
      savedToast: 'تم تسجيل المنخرط بنجاح',
      updatedToast: 'تم تحديث بيانات المنخرط',
      deletedToast: 'تم حذف المنخرط بنجاح',
      phoneRequired: 'المرجو إدخال رقم هاتف صحيح',
      nameRequired: 'المرجو إدخال الاسم الكامل',
      priceAutoFilled: 'ثمن تلقائي من الإعدادات',
      allSports: 'كل الرياضات',
      allAges: 'الكل (كبار وصغار)',
      filterAttention: 'للمتابعة',
    },
    renewal: {
      title: 'تجديد الاشتراك',
      subtitle: 'تعبئة تلقائية للثمن حسب الرياضة والمدة وحساب ذكي للتاريخ',
      smartNoticeActive: 'الاشتراك الحالي ما زال سارياً — سيبدأ التجديد تلقائياً غداً بعد نهاية الاشتراك الحالي ({date}).',
      smartNoticeExpired: 'الاشتراك منتهي أو غير مسجل — سيبدأ الاشتراك الجديد من تاريخ اليوم.',
      sportLabel: 'الرياضة / الصيغة',
      planLabel: 'المدة',
      amountLabel: 'المبلغ (درهم)',
      methodLabel: 'طريقة الدفع',
      startDateLabel: 'تاريخ البداية',
      endDateLabel: 'تاريخ الانتهاء (تلقائي)',
      notesPlaceholder: 'ملاحظة اختيارية (مثلاً: تخفيض أخوة)...',
      confirmRenewal: 'تأكيد التجديد وحفظ الأداء',
      renewedToast: 'تم تجديد الاشتراك وتسجيل الأداء بنجاح',
      selectMemberTitle: 'تجديد اشتراك',
      selectMemberDesc: 'اختر المنخرط لحساب المبلغ والتاريخ تلقائياً',
      resetToAutoPrice: 'الثمن الرسمي',
    },
    checkin: {
      title: 'تسجيل الحضور السريع',
      subtitle: 'ابحث بالاسم أو الهاتف أو امسح بطاقة QR لتسجيل الدخول فوراً',
      searchPlaceholder: 'امسح رمز QR أو اكتب الاسم / الهاتف / AKH-001...',
      scannerHint: 'يدعم قارئ الباركود USB (Enter تلقائي) أو كاميرا الحاسوب.',
      openCameraQr: 'مسح بالكاميرا',
      stopCameraQr: 'إيقاف الكاميرا',
      cameraTitle: 'مسح بطاقة المنخرط (QR)',
      cameraError: 'تعذر تشغيل الكاميرا. تأكد من منح الإذن أو استخدم البحث المباشر.',
      cameraNotSupported: 'الكاميرا غير متوفرة في هذا المتصفح.',
      checkInBtn: 'تسجيل الحضور',
      todayLogTitle: 'حضور اليوم',
      todayLogEmpty: 'لم يتم تسجيل أي حضور اليوم بعد.',
      emptySearch: 'ابدأ بكتابة اسم المنخرط أو امسح رمز QR الموجود على بطاقته.',
      noMemberFound: 'لم يتم العثور على منخرط بهذا البحث.',
      successBannerTitle: 'تم تسجيل الحضور بنجاح',
      successBannerSub: 'اشتراك نشط · ينتهي في {date}',
      cooldownWarningTitle: 'تم التسجيل مسبقاً',
      cooldownWarningBody: 'سُجل حضور {name} قبل {m} دقيقة. لحماية السجل من التكرار بالخطأ، يرجى الانتظار 30 دقيقة بين كل تسجيلين.',
      alertExpiringTitle: 'تنبيه: اشتراك قريب الانتهاء',
      alertExpiredTitle: 'تحذير: اشتراك منتهي الصلاحية',
      alertExpiringBody: 'تم تسجيل حضور {name}، لكن اشتراكه قريب من الانتهاء ({date}). يمكنك تجديده الآن بنقرة واحدة.',
      alertExpiredBody: 'تم تسجيل حضور {name} رغم أن اشتراكه منتهي ({date}). يرجى تذكيره أو تجديد الاشتراك الآن.',
      alertNoPlanTitle: 'تحذير: بدون اشتراك نشط',
      alertNoPlanBody: 'تم تسجيل حضور {name} ولا يوجد أي اشتراك نشط مسجل له.',
      dismiss: 'حسناً، متابعة',
      checkedInToast: 'تم تسجيل حضور {name}',
      loggedWithWarning: 'حضور بتنبيه',
      qrInvalidCode: 'رمز QR غير معروف: {code}',
    },
    payments: {
      title: 'المداخيل والصندوق',
      subtitle: 'سجل الأداءات، المصاريف، إغلاق الصندوق، والنسخ الاحتياطي',
      tabLedger: 'الأداءات',
      tabExpenses: 'المصاريف والصندوق',
      tabBackup: 'النسخ الاحتياطي',
      addPaymentBtn: 'تسجيل أداء',
      addPaymentTitle: 'تسجيل أداء / اشتراك',
      selectMember: 'اختر المنخرط',
      monthFilterAll: 'كل الأشهر',
      totalShown: 'مجموع المعروض',
      paymentsCount: 'عدد الأداءات',
      emptyLedger: 'لا توجد أداءات مطابقة حالياً.',
      receiptBtn: 'وصل',
      backupTitle: 'النسخ الاحتياطي واستعادة البيانات',
      backupSubtitle: 'البيانات محفوظة على هذا الحاسوب فقط. احتفظ بنسخة JSON أسبوعياً على فلاشة USB أو هاتفك.',
      exportJsonBtn: 'تحميل نسخة JSON كاملة',
      importJsonBtn: 'استعادة نسخة JSON',
      exportMembersCsvBtn: 'تصدير المنخرطين (CSV)',
      exportPaymentsCsvBtn: 'تصدير المداخيل (CSV)',
      jsonExportedToast: 'تم تحميل النسخة الاحتياطية بنجاح',
      csvExportedToast: 'تم تصدير ملف CSV (متوافق مع Excel)',
      invalidBackupToast: 'ملف النسخة الاحتياطية غير صالح',
      restoreModalTitle: 'تأكيد استعادة النسخة الاحتياطية',
      restoreModalBody: 'تحذير: سيتم استبدال جميع البيانات الحالية الموجودة في هذا الجهاز بالبيانات الموجودة في الملف.',
      restoreSummaryLabel: 'محتوى الملف: {s} رياضات · {m} منخرط · {p} أداء · {e} مصاريف · {c} حضور',
      restoreConfirmBtn: 'استبدال واستعادة الآن',
      restoreSuccessToast: 'تمت استعادة البيانات بنجاح',
      demoSectionTitle: 'البيانات التجريبية',
      demoSectionBody: 'لا يتم تحميل أي بيانات وهمية تلقائياً. يمكنك تحميل 8 أسماء تجريبية للاختبار فقط أو مسحها لبدء الإدخال الفعلي.',
      clearDemoBtn: 'مسح البيانات التجريبية',
      clearDemoConfirmTitle: 'مسح جميع البيانات؟',
      clearDemoConfirmBody: 'سيتم حذف المنخرطين والأداءات والمصاريف وسجل الحضور وإغلاقات الصندوق. ستبقى إعدادات الرياضات والأثمنة محفوظة.',
      clearDemoSuccessToast: 'تم مسح البيانات بنجاح، القاعة جاهزة للإدخال الفعلي',
      loadDemoBtn: 'تحميل بيانات تجريبية',
      loadDemoSuccessToast: 'تم تحميل البيانات التجريبية بنجاح',
    },
    settings: {
      title: 'الرياضات والأثمنة',
      subtitle: 'تحكم كامل في أصناف الرياضات، فئة الكبار/الصغار، والأثمنة بالدرهم',
      addSportBtn: 'إضافة رياضة',
      editSportTitle: 'تعديل الرياضة والأثمنة',
      addSportTitle: 'إضافة رياضة / حصة جديدة',
      nameArLabel: 'الاسم بالعربية',
      nameFrLabel: 'الاسم بالفرنسية',
      categoryLabel: 'الفئة العمرية',
      colorLabel: 'لون الشارة',
      isActiveLabel: 'متاحة للتسجيل الجديد',
      pricesHeading: 'جدول الأثمنة (درهم)',
      savedToast: 'تم تحديث الرياضة والأثمنة بنجاح',
      createdToast: 'تمت إضافة الرياضة الجديدة بنجاح',
      deletedToast: 'تم حذف الرياضة',
      deleteConfirmTitle: 'حذف هذه الرياضة؟',
      deleteConfirmBody: 'ستُحذف من قائمة الاختيارات الجديدة. السجلات التاريخية لن تُفقد.',
      cannotDeleteLast: 'يجب الاحتفاظ برياضة واحدة على الأقل.',
      emptyTitle: 'لا توجد رياضات مضافة بعد',
      restoreDefaultsBtn: 'استرجاع الرياضات الافتراضية',
      restoreDefaultsToast: 'تمت إضافة الرياضات الافتراضية',
    },
    receipt: {
      title: 'وصل الأداء',
      thermalLabel: 'حراري 80mm',
      a4Label: 'ورقة A4',
      receiptNumber: 'رقم الوصل',
      paidAt: 'تاريخ الأداء',
      member: 'المنخرط',
      sport: 'الرياضة',
      category: 'الفئة',
      plan: 'المدة',
      period: 'المدة الصالحة',
      method: 'طريقة الدفع',
      amountPaid: 'المبلغ المؤدى',
      footerNote: 'شكراً لانخراطكم في الجمعية الرياضية اخليج · دوار اخليج، أوريكا 42450',
      signature: 'توقيع وختم الجمعية',
      printNow: 'طباعة / حفظ PDF',
    },
    card: {
      title: 'بطاقة الانخراط (QR)',
      subtitle: 'بطاقة جاهزة للطباعة لمسح الحضور السريع عند المدخل',
      memberIdLabel: 'رقم المنخرط',
      validUntil: 'صالحة إلى',
      scanHint: 'امسح الرمز عند مكتب الاستقبال لتسجيل الحضور',
      printCard: 'طباعة البطاقة',
    },
    reports: {
      title: 'السجل والتقارير',
      subtitle: 'تدقيق المداخيل، المصاريف، إغلاقات الصندوق، وسجل الحضور حسب الفترة',
      presetToday: 'اليوم',
      preset7Days: '7 أيام',
      presetThisMonth: 'هذا الشهر',
      presetLastMonth: 'الشهر الماضي',
      presetThisYear: 'هذه السنة',
      presetCustom: 'فترة مخصصة',
      fromDate: 'من',
      toDate: 'إلى',
      kpiRevenue: 'إجمالي المداخيل',
      kpiExpenses: 'إجمالي المصاريف',
      kpiNetCash: 'صافي السيولة',
      kpiVariance: 'الفارق الإجمالي',
      kpiRevenueCount: '{n} عملية أداء',
      kpiExpensesCount: '{n} مصروف',
      kpiCloseoutsCount: '{n} إغلاق صندوق',
      kpiNetSubtitle: 'المداخيل ناقص المصاريف',
      chartTitle: 'المداخيل مقابل المصاريف',
      chartSubtitleDaily: 'توزيع يومي للفترة المحددة (درهم)',
      chartSubtitleMonthly: 'توزيع شهري للفترة المحددة (درهم)',
      chartRevenue: 'المداخيل',
      chartExpenses: 'المصاريف',
      chartEmpty: 'لا توجد معاملات مالية خلال هذه الفترة.',
      tabCloseouts: 'إغلاق الصندوق',
      tabLedger: 'سجل المداخيل والمصاريف',
      tabCheckins: 'سجل الحضور',
      colDate: 'التاريخ',
      colOpeningFloat: 'الرصيد الافتتاحي',
      colExpected: 'المتوقع',
      colReal: 'الفعلي',
      colVariance: 'الفارق',
      colNotes: 'ملاحظات',
      colType: 'النوع',
      colDescription: 'المنخرط / البيان',
      colSportCategory: 'الرياضة / الفئة',
      colAmount: 'المبلغ',
      typeIn: 'مدخول',
      typeOut: 'مصروف',
      emptyCloseouts: 'لا توجد إغلاقات صندوق خلال هذه الفترة.',
      emptyLedger: 'لا توجد مداخيل أو مصاريف خلال هذه الفترة.',
      emptyCheckins: 'لا يوجد سجل حضور خلال هذه الفترة.',
      totalVisits: 'إجمالي الزيارات',
      searchCheckinsPlaceholder: 'بحث بالاسم، الرمز، أو الرياضة...',
      exportCsvBtn: 'CSV (;)',
      exportExcelBtn: 'تقرير Excel (.xlsx)',
      exportJsonBtn: 'نسخة JSON',
      csvExportedToast: 'تم تصدير ملف CSV (فاصل ; متوافق مع Excel الفرنسي/المغربي)',
      excelExportedToast: 'تم تحميل تقرير Excel المنسق (3 صفحات)',
      jsonExportedToast: 'تم تحميل النسخة الاحتياطية الكاملة بنجاح',
      emptyExportCloseouts: 'لا توجد إغلاقات صندوق خلال هذه الفترة',
      emptyExportLedger: 'لا توجد مداخيل أو مصاريف خلال هذه الفترة',
      emptyExportCheckins: 'لا يوجد سجل حضور خلال هذه الفترة',
      emptyExportAll: 'لا توجد أي بيانات للتصدير خلال هذه الفترة',
      emptyExportHint: 'غيّر الفترة الزمنية أو صدّر البيانات المتاحة.',
      switchExportLedgerBtn: 'تصدير المداخيل والمصاريف',
      switchExportExcelBtn: 'تصدير ملخص الفترة (.xlsx)',
      recordsCount: '{n} سجل',
      periodLabel: 'الفترة المحددة',
    },
    auth: {
      lockDesk: 'قفل المكتب',
      setupPinsCta: 'تفعيل رمز القفل',
      pilotBadge: 'وضع تجريبي بدون قفل',
      offlineBadge: 'محلي · بدون إنترنت',
      screenTitle: 'قفل مكتب الاستقبال',
      screenSubtitle: 'اختر الدور وأدخل الرمز السري (4 إلى 6 أرقام)',
      roleGerant: 'المسيّر (Gérant)',
      roleGerantDesc: 'الحضور، المنخرطون، التجديد، المصاريف وإغلاق الصندوق',
      roleOwner: 'المالك (Owner)',
      roleOwnerDesc: 'صلاحيات كاملة: الأثمنة، التقارير، النسخ الاحتياطي والرموز',
      enterPinPrompt: 'أدخل الرمز السري لـ {role}',
      pinHintLength: 'من 4 إلى 6 أرقام (أو لوحة المفاتيح)',
      keyClear: 'مسح',
      keyBackspace: 'رجوع',
      keySubmit: 'دخول',
      wrongPinError: 'الرمز السري غير صحيح',
      attemptsLeft: 'تبقّت {n} محاولات قبل الإيقاف المؤقت',
      lockoutBanner: 'محاولات متعددة خاطئة. أعد المحاولة بعد {s} ثانية',
      unlockSuccess: 'تم فتح الجلسة بنجاح',
      forgotPinLink: 'نسيت الرمز السري؟',
      ownerOnlyHint: 'خاص بالمالك فقط',
      restrictedViewNotice: 'هذا الإجراء متاح لحساب المالك (Owner) فقط.',
      setupTitle: 'إعداد الحماية المحلية',
      setupSubtitle: 'خطوتان سريعتان لحماية القاعة برمزين مشفرين محلياً على هذا الجهاز',
      setupStep1Title: 'الخطوة 1: رمز المسيّر (Gérant)',
      setupStep1Desc: 'للاستعمال اليومي في مكتب الاستقبال (الحضور، المنخرطون، المصاريف)',
      setupStep2Title: 'الخطوة 2: رمز المالك (Owner)',
      setupStep2Desc: 'للوصول إلى الإعدادات، الأثمنة، التقارير، النسخ الاحتياطي وحذف السجلات',
      setupConfirmPinLabel: 'تأكيد الرمز السري',
      setupNewPinLabel: 'الرمز السري (4 إلى 6 أرقام)',
      setupPinInvalid: 'المرجو إدخال رمز مكون من 4 إلى 6 أرقام.',
      setupPinMismatch: 'الرمزان غير متطابقين.',
      setupSamePinWarning: 'يُفضل اختيار رمز مختلف للمالك عن رمز المسيّر.',
      setupNextStep: 'التالي: رمز المالك',
      setupBackStep: 'الرجوع',
      setupSavePins: 'حفظ وتشفير الرموز',
      setupCancelBtn: 'إلغاء',
      recoveryDisplayTitle: 'احفظ رمز الاسترداد الآن',
      recoveryDisplayDesc: 'يُعرض هذا الرمز مرة واحدة فقط. احتفظ به في مكان آمن لاستعادة الدخول إذا نسيت الرمز السري.',
      recoveryDisplayWarning: 'يتم تخزين الرمز بشكل مشفر (SHA-256) ولا يمكن قراءته لاحقاً.',
      copyCodeBtn: 'نسخ الرمز',
      copiedCodeToast: 'تم نسخ رمز الاسترداد',
      recoveryContinueBtn: 'حفظت الرمز، الدخول إلى لوحة القيادة',
      skipPilotLink: 'تخطي مؤقتاً للتجربة (قفل لاحقاً)',
      skipConfirmTitle: 'متابعة بدون قفل مؤقتاً؟',
      skipConfirmBody: 'سيعمل التطبيق مؤقتاً بصلاحيات كاملة بدون رمز سري. يمكنك تفعيل الرموز في أي وقت من الإعدادات أو الزر العلوي.',
      skipConfirmCheckbox: 'أؤكد أنني أرغب في تخطي القفل مؤقتاً للتجربة',
      skipConfirmBtn: 'متابعة في الوضع التجريبي',
      forgotTitle: 'استعادة / إعادة تعيين الرمز السري',
      forgotSubtitle: 'لن يتم مسح أي منخرطين أو أداءات أو مصاريف أو سجل حضور.',
      forgotTabCode: 'برمز الاسترداد',
      forgotTabReset: 'إعادة ضبط محلية',
      recoveryCodeLabel: 'أدخل رمز الاسترداد',
      recoveryCodePlaceholder: 'AKH-XXXX-XXXX',
      verifyCodeBtn: 'تحقق وأعد إعداد الرموز',
      invalidRecoveryCode: 'رمز الاسترداد غير صحيح.',
      resetWarningBox: 'سيؤدي هذا الإجراء إلى حذف رموز الدخول فقط وفتح شاشة إعداد رموز جديدة. جميع بيانات القاعة تبقى محفوظة 100%.',
      resetTypePrompt: 'اكتب كلمة AKHLIJ للتأكيد',
      resetTypePlaceholder: 'AKHLIJ',
      resetAckCheckbox: 'أفهم أنه سيتم تصفير رموز الدخول فقط دون مسح بيانات المنخرطين أو الصندوق',
      resetPinsBtn: 'تصفير الرموز وإعادة الإعداد',
      resetSuccessToast: 'تم تصفير الرموز. اختر رموزاً جديدة الآن.',
      backToUnlock: 'العودة إلى شاشة الدخول',
      settingsCardTitle: 'الحماية المحلية ورموز الدخول (PIN)',
      settingsCardSubtitle: 'إدارة رموز المسيّر والمالك، القفل التلقائي، ورمز الاسترداد',
      statusActive: 'الحماية مفعّلة (SHA-256)',
      statusPilot: 'غير مفعّلة (وضع تجريبي)',
      autoLockLabel: 'القفل التلقائي عند عدم النشاط',
      autoLockOff: 'معطل',
      autoLockMinutes: '{m} دقيقة',
      autoLockSavedToast: 'تم تحديث مؤقت القفل التلقائي',
      changeGerantPinTitle: 'تغيير رمز المسيّر (Gérant)',
      changeOwnerPinTitle: 'تغيير رمز المالك (Owner)',
      currentOwnerPinLabel: 'رمز المالك الحالي',
      newPinInputLabel: 'الرمز الجديد (4-6 أرقام)',
      confirmNewPinLabel: 'تأكيد الرمز الجديد',
      updatePinBtn: 'تحديث الرمز',
      pinUpdatedToast: 'تم تحديث الرمز السري بنجاح',
      wrongOwnerPinError: 'رمز المالك الحالي غير صحيح.',
      regenRecoveryTitle: 'إنشاء رمز استرداد جديد',
      regenRecoveryDesc: 'يُلغي رمز الاسترداد القديم ويُنشئ رمزاً جديداً يُعرض مرة واحدة.',
      regenRecoveryBtn: 'إنشاء رمز جديد',
      regenRecoveryToast: 'تم إنشاء رمز استرداد جديد',
      managePinsBtn: 'إدارة الرموز',
      enableLockBtn: 'تفعيل رموز الدخول الآن',
      dataSafeNote: 'تُخزن الرموز مشفرة بـ SHA-256 مع ملح عشوائي (Salt) داخل هذا الجهاز فقط.',
    },
    cloudSync: {
      statusSynced: 'متزامن',
      statusPending: 'بانتظار المزامنة',
      statusOffline: 'بدون إنترنت',
      statusSyncing: 'جاري المزامنة...',
      syncNowBtn: 'مزامنة الآن',
      syncToCloudBtn: 'مزامنة إلى السحابة',
      refreshCloudBtn: 'تحديث من السحابة',
      syncedToast: 'تمت مزامنة السجلات مع السحابة بنجاح',
      syncedCountsToast: 'تمت المزامنة: {c} إغلاق و {t} عملية مالية',
      lastSyncedCountsLabel: 'آخر مزامنة: {c} إغلاق · {t} عملية مالية',
      cloudRefreshedToast: 'تم تحديث الأرقام الحية من السحابة',
      pendingCountHint: '{n} سجل بانتظار الرفع',
      neverSynced: 'لم تتم المزامنة بعد',
      lastSyncedAt: 'آخر مزامنة: {time}',
      cardTitle: 'المزامنة السحابية (Cloudflare D1)',
      cardSubtitle: 'تبقى قاعدة البيانات المحلية (Dexie) هي الأساس للعمل السريع بدون إنترنت، وترفع المداخيل وإغلاقات الصندوق للسحابة عند الضغط على مزامنة.',
      gymIdLabel: 'معرّف القاعة',
      recordsSummary: '{c} إغلاق · {t} عملية مالية',
      sourceLocal: 'محلي (PC المكتب)',
      sourceCloud: 'السحابة (مباشر للهاتف)',
      cloudBannerTitle: 'عرض بيانات السحابة المباشرة',
      cloudBannerSubtitle: 'آخر تحديث من السحابة: {time} · للقراءة فقط',
      cloudEmptyHint: 'اضغط على "تحديث من السحابة" لجلب إغلاقات الصندوق والمداخيل المسجلة عن بُعد.',
      pinDialogPushTitle: 'مزامنة السحابة الآن',
      pinDialogPushDesc: 'أدخل رمز PIN للتحقق قبل رفع إغلاقات الصندوق والمداخيل إلى D1.',
      pinDialogFirstRegHint: 'في أول مزامنة: أدخل رمز المالك ورمز المسيّر لتسجيلهما مشفرين تلقائياً في السحابة.',
      pinDialogPullTitle: 'تحديث أرقام السحابة (المالك)',
      pinDialogPullDesc: 'أدخل رمز المالك (Owner PIN) لعرض إغلاقات الصندوق والعمليات المالية من هاتفك.',
      ownerPinLabel: 'رمز المالك (Owner PIN)',
      gerantPinLabel: 'رمز المسيّر (Gérant PIN)',
      currentPinLabel: 'رمز الدخول (PIN)',
      firstRegToggle: 'أول تسجيل للقاعة في السحابة (إرسال رمزي المالك والمسيّر)',
      confirmSyncBtn: 'رفع ومزامنة الآن',
      confirmRefreshBtn: 'جلب البيانات الحية',
      pinMemoryNote: 'يُحتفظ بالرمز في ذاكرة الجلسة المؤقتة فقط ولا يُخزّن أبداً كنص واضح.',
    },
  },
  fr: {
    brandName: 'Salle de sport Akhlij',
    brandSubtitle: 'الجمعية الرياضية اخليج',
    location: 'Douar Akhlij, Ourika 42450',
    nav: {
      dashboard: 'Tableau de bord',
      members: 'Adhérents',
      checkin: 'Pointage rapide',
      payments: 'Caisse & Sauvegarde',
      reports: 'Historique & Rapports',
      settings: 'Sports & Tarifs',
    },
    common: {
      addMember: 'Nouvel adhérent',
      save: 'Enregistrer',
      cancel: 'Annuler',
      close: 'Fermer',
      delete: 'Supprimer',
      edit: 'Modifier',
      print: 'Imprimer',
      renew: 'Renouveler',
      renewNow: 'Renouveler',
      whatsapp: 'WhatsApp',
      qrCard: 'Carte QR',
      search: 'Rechercher',
      all: 'Tous',
      actions: 'Actions',
      confirm: 'Confirmer',
      yes: 'Oui',
      no: 'Non',
      loading: 'Chargement...',
      date: 'Date',
      notes: 'Notes',
      phone: 'Téléphone',
      memberCode: 'Code',
      fullName: 'Nom complet',
      daysLeft: '{n} j restants',
      daysOverdue: 'Expiré depuis {n} j',
      endsToday: 'Expire aujourd’hui',
      endsTomorrow: 'Expire demain',
      noSubscription: 'Sans abonnement',
      offlineBadge: 'Mode hors ligne — Données stockées localement',
      localReady: 'Local / Offline Ready',
      offlineMode: 'Hors ligne · Stocké localement',
      installApp: 'Installer l’app',
      installIOS: 'Installer sur iOS',
      iosInstallTitle: 'Installer sur iPhone / iPad',
      iosInstallStep1: '1. Appuyez sur Partager dans la barre Safari.',
      iosInstallStep2: '2. Choisissez « Sur l’écran d’accueil ».',
      currency: 'MAD',
      optional: 'Optionnel',
      today: 'Aujourd’hui',
      sport: 'Sport',
      category: 'Catégorie',
      active: 'Actif',
      inactive: 'Inactif',
      commandPlaceholder: 'Rechercher un adhérent (Ctrl+K ou /)...',
      noCommandMatches: 'Aucun adhérent trouvé.',
    },
    ageGroups: {
      adults: 'Adultes',
      kids: 'Enfants',
    },
    status: {
      active: 'Actif',
      expiring: 'Expire bientôt',
      expired: 'Expiré',
      none: 'Aucun',
    },
    plans: {
      day_pass: 'Séance (1 jour)',
      monthly: 'Mensuel (1 mois)',
      quarterly: 'Trimestriel (3 mois)',
      semiannual: 'Semestriel (6 mois)',
      annual: 'Annuel (12 mois)',
    },
    methods: {
      cash: 'Espèces',
      transfer: 'Virement',
      association_fee: 'Cotisation assoc.',
    },
    expenseCategories: {
      electricity: 'Électricité',
      water: 'Eau',
      cleaning: 'Entretien / Nettoyage',
      equipment: 'Équipement',
      other: 'Autre',
    },
    dashboard: {
      title: 'Tableau de bord',
      subtitle: 'Pilotage quotidien de la caisse, des entrées et des relances',
      quickCheckIn: 'Pointage rapide',
      quickAddMember: 'Nouvel adhérent',
      quickRenew: 'Renouveler',
      quickExpense: 'Dépense du jour',
      quickCloseout: 'Clôture caisse',
      heroCashToday: 'Espèces encaissées aujourd’hui',
      heroPaidLabel: 'Abonnements',
      heroExpensesLabel: 'Dépenses',
      kpiDrawerExpected: 'Caisse théorique',
      kpiDrawerHint: 'Fond de caisse + Espèces − Dépenses',
      kpiTodayCheckins: 'Pointages du jour',
      kpiActiveTarget: 'sur {n} actifs',
      kpiExpiringOverdue: 'Expirant (≤5j) & expirés',
      kpiExpiringClickHint: 'Cliquez pour filtrer et relancer sur WhatsApp',
      liveFeedTitle: 'Pointage direct & activité récente',
      liveFeedSubtitle: 'Pointez une entrée ou relancez sur WhatsApp en 1 clic',
      liveFeedFilterPlaceholder: 'Filtrer par nom, téléphone ou code...',
      liveFeedEmpty: 'Aucun adhérent enregistré. Ajoutez votre premier adhérent.',
      priorityQueueTitle: 'Priorité relances',
      priorityQueueSubtitle: '≤ 5 jours / expirés',
      priorityQueueEmpty: 'Parfait ! Aucune relance urgente.',
      recentCheckinsTitle: 'Derniers pointages',
      recentCheckinsEmpty: 'Aucun pointage aujourd’hui.',
      checkedInShortToast: '✓ Pointé — {info}',
      viewAllMembers: 'Voir tous',
    },
    cashDrawer: {
      expenseTitle: 'Ajouter une dépense',
      expenseSubtitle: 'Déduite automatiquement de la caisse théorique du jour',
      expenseCategoryLabel: 'Catégorie',
      expenseAmountLabel: 'Montant (MAD)',
      expenseNotePlaceholder: 'Ex: Facture eau ou produits d’entretien...',
      saveExpenseBtn: 'Enregistrer la dépense',
      expenseSavedToast: 'Dépense enregistrée et déduite de la caisse',
      expenseDeletedToast: 'Dépense supprimée',
      closeoutTitle: 'Clôture de caisse',
      closeoutSubtitle: 'Comparez la caisse théorique avec les espèces réelles comptées',
      expectedColumnTitle: 'Caisse théorique',
      realColumnTitle: 'Espèces comptées',
      openingFloatLabel: 'Fond de caisse (ouverture)',
      cashPaymentsTodayLabel: 'Encaissements espèces',
      expensesTodayLabel: 'Dépenses du jour',
      expectedCashLabel: 'Total attendu',
      realCashInputLabel: 'Montant réel compté (MAD)',
      varianceLabel: 'Écart',
      varianceBalanced: 'Caisse équilibrée',
      varianceSurplus: 'Excédent de caisse',
      varianceSmallDiff: 'Léger écart à vérifier',
      varianceShortage: 'Manque en caisse',
      carryForwardLabel: 'Reporter le montant réel comme fond de caisse de demain',
      confirmCloseoutBtn: 'Valider la clôture',
      closeoutSavedToast: 'Clôture de caisse enregistrée',
      closeoutNotePlaceholder: 'Note facultative sur la clôture...',
      tabExpenses: 'Dépenses & Clôtures',
      emptyExpenses: 'Aucune dépense enregistrée.',
      emptyCloseouts: 'Aucune clôture enregistrée.',
      recentCloseoutsTitle: 'Historique des clôtures',
      exportExpensesCsvBtn: 'Export Dépenses (CSV)',
    },
    members: {
      title: 'Adhérents',
      subtitle: 'Gestion des fiches Adultes/Enfants, disciplines, cartes QR et abonnements',
      searchPlaceholder: 'Nom, téléphone ou code (AKH-001)...',
      emptyTitle: 'Aucun adhérent enregistré',
      emptyDescription: 'Ajoutez votre premier adhérent pour suivre les disciplines et présences.',
      noMatches: 'Aucun adhérent ne correspond à votre filtre.',
      resetFilters: 'Réinitialiser',
      addTitle: 'Ajouter un adhérent',
      editTitle: 'Modifier l’adhérent',
      photoLabel: 'Photo',
      uploadPhoto: 'Choisir une photo',
      removePhoto: 'Retirer',
      cinLabelAdult: 'CIN ou notes',
      cinPlaceholderAdult: 'Ex: EE123456 · Douar Akhlij',
      guardianLabelKids: 'Nom & téléphone du tuteur / notes',
      guardianPlaceholderKids: 'Ex: Tuteur : Mohamed Ouhssain · 0661...',
      initialPlanSection: 'Abonnement initial',
      includeInitialPlan: 'Enregistrer le premier abonnement maintenant',
      duplicatePhoneWarning: 'Attention : ce numéro existe déjà pour',
      duplicatePhoneKidsHint: 'Pour un enfant partageant le numéro du parent/tuteur, vous pouvez autoriser le doublon ci-dessous.',
      duplicatePhoneConfirm: 'Autoriser l’enregistrement avec ce numéro',
      detailTitle: 'Fiche adhérent',
      paymentHistory: 'Historique des paiements',
      checkinHistory: 'Historique des pointages',
      noPayments: 'Aucun paiement enregistré.',
      noCheckins: 'Aucun pointage enregistré.',
      totalPaid: 'Total payé',
      totalVisits: 'Séances pointées',
      joinedAt: 'Inscrit le',
      deleteConfirmTitle: 'Supprimer définitivement ?',
      deleteConfirmBody: 'La fiche, les paiements et les pointages associés seront supprimés de ce PC.',
      savedToast: 'Adhérent ajouté avec succès',
      updatedToast: 'Fiche mise à jour',
      deletedToast: 'Adhérent supprimé',
      phoneRequired: 'Veuillez saisir un numéro valide',
      nameRequired: 'Veuillez saisir le nom complet',
      priceAutoFilled: 'Tarif auto depuis Réglages',
      allSports: 'Tous les sports',
      allAges: 'Tous (Adultes & Enfants)',
      filterAttention: 'À relancer',
    },
    renewal: {
      title: 'Renouveler l’abonnement',
      subtitle: 'Tarif auto-rempli selon le sport et calcul intelligent des dates',
      smartNoticeActive: 'Abonnement actif — le renouvellement démarrera le lendemain de la fin actuelle ({date}).',
      smartNoticeExpired: 'Abonnement expiré ou inexistant — la nouvelle période démarre aujourd’hui.',
      sportLabel: 'Discipline / Formule',
      planLabel: 'Durée',
      amountLabel: 'Montant (MAD)',
      methodLabel: 'Mode de paiement',
      startDateLabel: 'Date de début',
      endDateLabel: 'Date de fin (auto)',
      notesPlaceholder: 'Note facultative (ex: remise fratrie)...',
      confirmRenewal: 'Valider le renouvellement',
      renewedToast: 'Abonnement renouvelé et encaissé',
      selectMemberTitle: 'Renouveler un abonnement',
      selectMemberDesc: 'Choisissez l’adhérent à renouveler',
      resetToAutoPrice: 'Tarif officiel',
    },
    checkin: {
      title: 'Pointage rapide',
      subtitle: 'Recherchez ou scannez une carte QR pour enregistrer l’entrée',
      searchPlaceholder: 'Scanner QR ou taper nom / téléphone / AKH-001...',
      scannerHint: 'Compatible douchette USB (Entrée auto) ou webcam.',
      openCameraQr: 'Scanner par caméra',
      stopCameraQr: 'Arrêter caméra',
      cameraTitle: 'Scan carte QR',
      cameraError: 'Impossible d’ouvrir la caméra. Vérifiez les permissions.',
      cameraNotSupported: 'Caméra indisponible sur ce navigateur.',
      checkInBtn: 'Pointer',
      todayLogTitle: 'Présences du jour',
      todayLogEmpty: 'Aucun pointage aujourd’hui.',
      emptySearch: 'Tapez un nom, un numéro ou scannez la carte QR de l’adhérent.',
      noMemberFound: 'Aucun adhérent trouvé.',
      successBannerTitle: 'Entrée enregistrée',
      successBannerSub: 'Abonnement actif · Valable jusqu’au {date}',
      cooldownWarningTitle: 'Double pointage bloqué',
      cooldownWarningBody: '{name} a déjà été pointé il y a {m} min. Patientez 30 minutes pour éviter les doublons.',
      alertExpiringTitle: 'Alerte : expire bientôt',
      alertExpiredTitle: 'Attention : abonnement expiré',
      alertExpiringBody: 'Entrée de {name} enregistrée, mais son abonnement arrive à échéance ({date}).',
      alertExpiredBody: 'Entrée de {name} enregistrée malgré un abonnement expiré ({date}).',
      alertNoPlanTitle: 'Attention : aucun abonnement',
      alertNoPlanBody: 'Entrée de {name} enregistrée sans abonnement actif.',
      dismiss: 'Compris',
      checkedInToast: '{name} pointé',
      loggedWithWarning: 'Avec alerte',
      qrInvalidCode: 'Code QR inconnu : {code}',
    },
    payments: {
      title: 'Caisse & Sauvegarde',
      subtitle: 'Journal de caisse, dépenses, clôtures et sauvegardes JSON/CSV',
      tabLedger: 'Paiements',
      tabExpenses: 'Dépenses & Clôtures',
      tabBackup: 'Sauvegarde',
      addPaymentBtn: 'Nouveau paiement',
      addPaymentTitle: 'Enregistrer un paiement',
      selectMember: 'Sélectionner l’adhérent',
      monthFilterAll: 'Tous les mois',
      totalShown: 'Total affiché',
      paymentsCount: 'Paiements',
      emptyLedger: 'Aucun paiement trouvé.',
      receiptBtn: 'Reçu',
      backupTitle: 'Sauvegarde & Restauration',
      backupSubtitle: 'Données 100% locales sur ce PC. Exportez un fichier JSON chaque semaine par sécurité.',
      exportJsonBtn: 'Exporter sauvegarde JSON',
      importJsonBtn: 'Importer JSON',
      exportMembersCsvBtn: 'Export Adhérents (CSV)',
      exportPaymentsCsvBtn: 'Export Paiements (CSV)',
      jsonExportedToast: 'Sauvegarde JSON téléchargée',
      csvExportedToast: 'Fichier CSV exporté (Excel UTF-8)',
      invalidBackupToast: 'Fichier de sauvegarde invalide',
      restoreModalTitle: 'Confirmer la restauration',
      restoreModalBody: 'Attention : toutes les données actuelles seront remplacées par celles du fichier sélectionné.',
      restoreSummaryLabel: 'Contenu : {s} sports · {m} adhérents · {p} paiements · {e} dépenses · {c} pointages',
      restoreConfirmBtn: 'Remplacer et restaurer',
      restoreSuccessToast: 'Base restaurée avec succès',
      demoSectionTitle: 'Données de démonstration',
      demoSectionBody: 'Aucune donnée fictive n’est chargée automatiquement au démarrage. Vous pouvez charger des exemples manuellement pour tester.',
      clearDemoBtn: 'Effacer les données démo',
      clearDemoConfirmTitle: 'Vider toutes les données ?',
      clearDemoConfirmBody: 'Adhérents, paiements, dépenses, clôtures et pointages seront effacés. Vos sports et tarifs resteront conservés.',
      clearDemoSuccessToast: 'Données effacées, prêt pour la saisie réelle',
      loadDemoBtn: 'Charger données démo',
      loadDemoSuccessToast: 'Données de démonstration ajoutées',
    },
    settings: {
      title: 'Sports & Tarifs',
      subtitle: 'Ajoutez, modifiez ou désactivez les disciplines et tarifs en MAD',
      addSportBtn: 'Ajouter',
      editSportTitle: 'Modifier sport & tarifs',
      addSportTitle: 'Nouvelle discipline / formule',
      nameArLabel: 'Nom en arabe',
      nameFrLabel: 'Nom en français',
      categoryLabel: 'Catégorie d’âge',
      colorLabel: 'Couleur du badge',
      isActiveLabel: 'Disponible à l’inscription',
      pricesHeading: 'Grille tarifaire (MAD)',
      savedToast: 'Discipline et tarifs mis à jour',
      createdToast: 'Nouvelle discipline ajoutée',
      deletedToast: 'Discipline supprimée',
      deleteConfirmTitle: 'Supprimer cette discipline ?',
      deleteConfirmBody: 'Elle ne sera plus proposée pour les nouvelles inscriptions. L’historique reste intact.',
      cannotDeleteLast: 'Au moins une discipline doit rester active.',
      emptyTitle: 'Aucune discipline configurée',
      restoreDefaultsBtn: 'Restaurer les formules par défaut',
      restoreDefaultsToast: 'Formules par défaut ajoutées',
    },
    receipt: {
      title: 'Reçu de paiement',
      thermalLabel: 'Thermique 80mm',
      a4Label: 'Format A4',
      receiptNumber: 'N° Reçu',
      paidAt: 'Payé le',
      member: 'Adhérent',
      sport: 'Sport',
      category: 'Catégorie',
      plan: 'Durée',
      period: 'Période valide',
      method: 'Paiement',
      amountPaid: 'Montant payé',
      footerNote: 'Merci pour votre confiance · Salle de sport Akhlij, Douar Akhlij, Ourika 42450',
      signature: 'Cachet & signature',
      printNow: 'Imprimer / PDF',
    },
    card: {
      title: 'Carte d’adhérent (QR)',
      subtitle: 'Carte imprimable pour pointage instantané à l’accueil',
      memberIdLabel: 'Code adhérent',
      validUntil: 'Valable jusqu’au',
      scanHint: 'Présentez ce code QR à l’accueil pour pointer',
      printCard: 'Imprimer la carte',
    },
    reports: {
      title: 'Historique & Rapports',
      subtitle: 'Audit financier, clôtures de caisse et historique des présences par période',
      presetToday: 'Aujourd’hui',
      preset7Days: '7 jours',
      presetThisMonth: 'Ce mois',
      presetLastMonth: 'Mois dernier',
      presetThisYear: 'Cette année',
      presetCustom: 'Personnalisé',
      fromDate: 'Du',
      toDate: 'Au',
      kpiRevenue: 'Revenus totaux',
      kpiExpenses: 'Dépenses totales',
      kpiNetCash: 'Trésorerie nette',
      kpiVariance: 'Écart cumulé',
      kpiRevenueCount: '{n} paiements',
      kpiExpensesCount: '{n} dépenses',
      kpiCloseoutsCount: '{n} clôtures',
      kpiNetSubtitle: 'Revenus moins dépenses',
      chartTitle: 'Revenus vs. Dépenses',
      chartSubtitleDaily: 'Répartition journalière (MAD)',
      chartSubtitleMonthly: 'Répartition mensuelle (MAD)',
      chartRevenue: 'Revenus',
      chartExpenses: 'Dépenses',
      chartEmpty: 'Aucune opération financière sur cette période.',
      tabCloseouts: 'Clôtures de caisse',
      tabLedger: 'Journal Entrées / Sorties',
      tabCheckins: 'Historique présences',
      colDate: 'Date',
      colOpeningFloat: 'Fond ouv.',
      colExpected: 'Attendu',
      colReal: 'Réel',
      colVariance: 'Écart',
      colNotes: 'Notes',
      colType: 'Type',
      colDescription: 'Adhérent / Libellé',
      colSportCategory: 'Sport / Catégorie',
      colAmount: 'Montant',
      typeIn: 'Entrée',
      typeOut: 'Sortie',
      emptyCloseouts: 'Aucune clôture de caisse sur cette période.',
      emptyLedger: 'Aucune entrée ou sortie sur cette période.',
      emptyCheckins: 'Aucun pointage sur cette période.',
      totalVisits: 'Total des visites',
      searchCheckinsPlaceholder: 'Filtrer par nom, code ou sport...',
      exportCsvBtn: 'CSV (;)',
      exportExcelBtn: 'Rapport Excel (.xlsx)',
      exportJsonBtn: 'Sauvegarde JSON',
      csvExportedToast: 'Fichier CSV exporté (séparateur ; compatible Excel FR/MA)',
      excelExportedToast: 'Rapport Excel formaté téléchargé (3 feuilles)',
      jsonExportedToast: 'Sauvegarde JSON complète téléchargée',
      emptyExportCloseouts: 'Aucune clôture de caisse pour cette période',
      emptyExportLedger: 'Aucun paiement ni dépense pour cette période',
      emptyExportCheckins: 'Aucun pointage trouvé pour cette période',
      emptyExportAll: 'Aucune donnée à exporter pour cette période',
      emptyExportHint: 'Modifiez la période ou exportez les données disponibles.',
      switchExportLedgerBtn: 'Exporter Paiements & Dépenses',
      switchExportExcelBtn: 'Exporter le résumé (.xlsx)',
      recordsCount: '{n} lignes',
      periodLabel: 'Période sélectionnée',
    },
    auth: {
      lockDesk: 'Verrouiller',
      setupPinsCta: 'Activer PIN',
      pilotBadge: 'Mode pilote sans PIN',
      offlineBadge: 'Local · Hors ligne',
      screenTitle: 'Accès Poste d’Accueil',
      screenSubtitle: 'Choisissez votre rôle et saisissez votre code PIN (4 à 6 chiffres)',
      roleGerant: 'Gérant (Accueil)',
      roleGerantDesc: 'Pointage, adhérents, renouvellements, dépenses et clôture caisse',
      roleOwner: 'Owner (Propriétaire)',
      roleOwnerDesc: 'Accès complet : tarifs, rapports, sauvegardes, suppressions et PIN',
      enterPinPrompt: 'Code PIN — {role}',
      pinHintLength: '4 à 6 chiffres (tactile ou clavier)',
      keyClear: 'Effacer',
      keyBackspace: 'Retour',
      keySubmit: 'Valider',
      wrongPinError: 'Code PIN incorrect',
      attemptsLeft: '{n} essais restants avant pause',
      lockoutBanner: 'Trop de tentatives. Réessayez dans {s} s',
      unlockSuccess: 'Session ouverte',
      forgotPinLink: 'Code PIN oublié ?',
      ownerOnlyHint: 'Propriétaire uniquement',
      restrictedViewNotice: 'Action réservée au profil Owner (Propriétaire).',
      setupTitle: 'Configuration sécurité locale',
      setupSubtitle: '2 étapes rapides pour protéger la salle avec des codes PIN hachés localement',
      setupStep1Title: 'Étape 1 : Code PIN Gérant',
      setupStep1Desc: 'Pour l’accueil quotidien (pointage, adhérents, dépenses, clôture)',
      setupStep2Title: 'Étape 2 : Code PIN Owner',
      setupStep2Desc: 'Pour les tarifs, rapports, sauvegardes, suppressions et gestion PIN',
      setupConfirmPinLabel: 'Confirmer le code PIN',
      setupNewPinLabel: 'Code PIN (4 à 6 chiffres)',
      setupPinInvalid: 'Saisissez un code PIN de 4 à 6 chiffres.',
      setupPinMismatch: 'Les deux codes ne correspondent pas.',
      setupSamePinWarning: 'Conseil : choisissez un code Owner différent du code Gérant.',
      setupNextStep: 'Suivant : Code Owner',
      setupBackStep: 'Retour',
      setupSavePins: 'Enregistrer et chiffrer',
      setupCancelBtn: 'Annuler',
      recoveryDisplayTitle: 'Notez votre code de secours',
      recoveryDisplayDesc: 'Ce code ne sera affiché qu’une seule fois. Conservez-le en lieu sûr pour réinitialiser les PIN en cas d’oubli.',
      recoveryDisplayWarning: 'Stocké uniquement sous forme de hash SHA-256 local.',
      copyCodeBtn: 'Copier le code',
      copiedCodeToast: 'Code de secours copié',
      recoveryContinueBtn: 'Code sauvegardé, ouvrir le tableau de bord',
      skipPilotLink: 'Passer pour pilote (verrouiller plus tard)',
      skipConfirmTitle: 'Continuer sans code PIN ?',
      skipConfirmBody: 'L’application ouvrira temporairement en accès complet. Vous pourrez activer le verrouillage à tout moment depuis l’en-tête ou les réglages.',
      skipConfirmCheckbox: 'Je confirme vouloir reporter le verrouillage PIN pour le pilote',
      skipConfirmBtn: 'Continuer en mode pilote',
      forgotTitle: 'Récupération / Réinitialisation PIN',
      forgotSubtitle: 'Aucun adhérent, paiement, dépense ou pointage ne sera effacé.',
      forgotTabCode: 'Code de secours',
      forgotTabReset: 'Réinitialisation locale',
      recoveryCodeLabel: 'Entrez le code de secours',
      recoveryCodePlaceholder: 'AKH-XXXX-XXXX',
      verifyCodeBtn: 'Vérifier et reconfigurer',
      invalidRecoveryCode: 'Code de secours invalide.',
      resetWarningBox: 'Cette action supprime uniquement les codes PIN et relance l’assistant. Toutes vos données de salle restent 100% intactes.',
      resetTypePrompt: 'Tapez AKHLIJ pour confirmer',
      resetTypePlaceholder: 'AKHLIJ',
      resetAckCheckbox: 'Je comprends que seuls les codes PIN sont réinitialisés, sans perte de données',
      resetPinsBtn: 'Réinitialiser les PIN',
      resetSuccessToast: 'PIN réinitialisés. Choisissez vos nouveaux codes.',
      backToUnlock: 'Retour à l’écran de verrouillage',
      settingsCardTitle: 'Sécurité locale & codes PIN',
      settingsCardSubtitle: 'Gérez les codes Gérant/Owner, le verrouillage auto et le code de secours',
      statusActive: 'Verrouillage actif (SHA-256)',
      statusPilot: 'Non configuré (mode pilote)',
      autoLockLabel: 'Verrouillage auto (inactivité)',
      autoLockOff: 'Désactivé',
      autoLockMinutes: '{m} min',
      autoLockSavedToast: 'Délai de verrouillage mis à jour',
      changeGerantPinTitle: 'Modifier le PIN Gérant',
      changeOwnerPinTitle: 'Modifier le PIN Owner',
      currentOwnerPinLabel: 'PIN Owner actuel',
      newPinInputLabel: 'Nouveau PIN (4–6 chiffres)',
      confirmNewPinLabel: 'Confirmer le nouveau PIN',
      updatePinBtn: 'Mettre à jour',
      pinUpdatedToast: 'Code PIN mis à jour',
      wrongOwnerPinError: 'PIN Owner actuel incorrect.',
      regenRecoveryTitle: 'Nouveau code de secours',
      regenRecoveryDesc: 'Remplace l’ancien code par un nouveau code affiché une seule fois.',
      regenRecoveryBtn: 'Régénérer',
      regenRecoveryToast: 'Nouveau code de secours généré',
      managePinsBtn: 'Gérer les PIN',
      enableLockBtn: 'Activer les codes PIN',
      dataSafeNote: 'Codes hachés en SHA-256 avec sel aléatoire local, jamais stockés en clair.',
    },
    cloudSync: {
      statusSynced: 'Synced',
      statusPending: 'Pending',
      statusOffline: 'Offline',
      statusSyncing: 'Sync...',
      syncNowBtn: 'Sync Now',
      syncToCloudBtn: 'Synchroniser vers le Cloud',
      refreshCloudBtn: 'Refresh from Cloud',
      syncedToast: 'Données synchronisées avec le cloud D1',
      syncedCountsToast: 'Synchronisé : {c} clôture(s) et {t} transaction(s)',
      lastSyncedCountsLabel: 'Dernière sync : {c} clôture(s) · {t} transaction(s)',
      cloudRefreshedToast: 'Données live récupérées depuis le cloud',
      pendingCountHint: '{n} élément(s) en attente',
      neverSynced: 'Jamais synchronisé',
      lastSyncedAt: 'Dernière sync : {time}',
      cardTitle: 'Synchronisation Cloud (Cloudflare D1)',
      cardSubtitle: 'Dexie.js reste la base locale principale hors ligne. Synchronisez vers /api/sync pour permettre au propriétaire de suivre les chiffres depuis son téléphone.',
      gymIdLabel: 'ID Salle',
      recordsSummary: '{c} clôture(s) · {t} transaction(s)',
      sourceLocal: 'Local (PC Accueil)',
      sourceCloud: 'Cloud (Live Mobile)',
      cloudBannerTitle: 'Vue Cloud en direct (D1)',
      cloudBannerSubtitle: 'Récupéré à : {time} · Lecture seule',
      cloudEmptyHint: 'Appuyez sur « Refresh from Cloud » pour charger les clôtures et transactions depuis D1.',
      pinDialogPushTitle: 'Synchroniser vers le Cloud',
      pinDialogPushDesc: 'Saisissez votre code PIN pour envoyer les clôtures et paiements/dépenses vers /api/sync.',
      pinDialogFirstRegHint: 'Première sync : renseignez le PIN Owner et le PIN Gérant pour enregistrer leurs empreintes dans D1.',
      pinDialogPullTitle: 'Actualiser depuis le Cloud (Owner)',
      pinDialogPullDesc: 'Saisissez le code Owner PIN pour consulter les chiffres live de la salle sur votre mobile.',
      ownerPinLabel: 'PIN Owner',
      gerantPinLabel: 'PIN Gérant',
      currentPinLabel: 'Code PIN actif',
      firstRegToggle: 'Première inscription de la salle dans D1 (envoyer Owner + Gérant PIN)',
      confirmSyncBtn: 'Synchroniser maintenant',
      confirmRefreshBtn: 'Charger depuis le cloud',
      pinMemoryNote: 'Le PIN reste uniquement en mémoire vive de session, jamais stocké en clair.',
    },
  },
};

export function formatRemainingLabel(
  daysRemaining: number | null,
  t: Translations
): string {
  if (daysRemaining === null) return t.common.noSubscription;
  if (daysRemaining === 0) return t.common.endsToday;
  if (daysRemaining === 1) return t.common.endsTomorrow;
  if (daysRemaining > 1) return t.common.daysLeft.replace('{n}', String(daysRemaining));
  return t.common.daysOverdue.replace('{n}', String(Math.abs(daysRemaining)));
}
