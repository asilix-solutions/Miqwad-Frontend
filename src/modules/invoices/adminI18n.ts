/**
 * Admin register split (dealers / general). Registered under `adminInvoices` in
 * `src/app/i18n.ts`; shared register strings stay under `invoices`. Keep `ar`
 * and `en` in parity (`en` is typed from `ar`).
 */
export const adminInvoicesAr = {
  tabsLabel: "أقسام الفواتير",
  tabs: { dealers: "فواتير التجار", general: "الفواتير العامة" },
  hint: {
    dealers: "الفواتير التي يكون التاجر هو البائع فيها.",
    general: "باقي فواتير النظام: طلبات العملاء، السطحات، واشتراكات مزودي الخدمة.",
  },
  dealer: "التاجر",
  allDealers: "كل التجار",
  dealerOption: "{{name}} ({{count}})",
  provider: "مقدم الخدمة",
  noProvider: "—",
  empty: {
    dealers: {
      title: "لا توجد فواتير تجار",
      description:
        "تصدر فاتورة التاجر تلقائيًا بعد دفع طلب يحتوي على منتجاته، بشرط أن يكون التاجر ومقود مسجلين في ضريبة القيمة المضافة.",
    },
    general: {
      title: "لا توجد فواتير عامة",
      description: "تظهر هنا فواتير العملاء والسطحات والاشتراكات عند صدورها.",
    },
    dealer: {
      title: "لا توجد فواتير لهذا التاجر",
      description: "اختر تاجرًا آخر أو اعرض فواتير كل التجار.",
    },
  },
  truncated: "تُعرض أحدث {{shown}} فاتورة من أصل {{total}}، والأقدم غير مشمولة في القسمين.",
};

export const adminInvoicesEn: typeof adminInvoicesAr = {
  tabsLabel: "Invoice sections",
  tabs: { dealers: "Dealer invoices", general: "General invoices" },
  hint: {
    dealers: "Invoices where the dealer is the seller.",
    general: "All other invoices: customer orders, tow trucks and provider subscriptions.",
  },
  dealer: "Dealer",
  allDealers: "All dealers",
  dealerOption: "{{name}} ({{count}})",
  provider: "Service provider",
  noProvider: "—",
  empty: {
    dealers: {
      title: "No dealer invoices",
      description:
        "A dealer invoice is issued automatically once an order with their products is paid, if both the dealer and Miqwad are VAT-registered.",
    },
    general: {
      title: "No general invoices",
      description: "Customer, tow truck and subscription invoices appear here once issued.",
    },
    dealer: {
      title: "No invoices for this dealer",
      description: "Pick another dealer or show all dealers.",
    },
  },
  truncated:
    "Showing the latest {{shown}} of {{total}} invoices; older ones are not included in either section.",
};
