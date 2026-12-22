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
  searchDealer: "ابحث باسم التاجر",
  noDealerMatch: "لا يوجد تاجر بهذا الاسم",
  allBuyers: "كل العملاء / المشترين",
  searchBuyer: "ابحث باسم العميل",
  noBuyerMatch: "لا يوجد عميل بهذا الاسم",
  unnamedBuyer: "عميل #{{id}}",
  invoiceCount: "عدد الفواتير: {{count}}",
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
    buyer: {
      title: "لا توجد فواتير عامة لهذا العميل",
      description: "اختر عميلًا آخر أو اعرض فواتير كل العملاء.",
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
  searchDealer: "Search by dealer name",
  noDealerMatch: "No dealer with this name",
  allBuyers: "All customers / buyers",
  searchBuyer: "Search by customer name",
  noBuyerMatch: "No customer with this name",
  unnamedBuyer: "Customer #{{id}}",
  invoiceCount: "Invoices: {{count}}",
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
    buyer: {
      title: "No general invoices for this customer",
      description: "Pick another customer or show all customers.",
    },
  },
  truncated:
    "Showing the latest {{shown}} of {{total}} invoices; older ones are not included in either section.",
};
