/**
 * @file check-admin-dashboard.cjs
 * @description Offline checks for the admin dashboard's data: figures from
 * `GET /Dashboard/admin`, waiting-order counts, the monthly revenue periods and
 * the quick-access list. Transpiles the real TS modules, no network.
 */
process.env.TZ = "Asia/Riyadh";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const cache = new Map();

function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = fs
    .readFileSync(file, "utf8")
    .replaceAll("import.meta.env", "({ DEV: false, PROD: true })");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name === "@shared/lib/axios") return { apiClient: {} };
    if (name === "@shared/config/mockMode") return { mockModeEnabled: false };
    for (const alias of ["modules", "shared"]) {
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    }
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return require(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

let passed = 0;
function test(name, run) {
  run();
  passed += 1;
  console.log(`PASS ${name}`);
}

const { adaptDashboardStats } = load("src/modules/admin/api/dashboard.adapter.ts");
const { countMatchingOrders } = load("src/modules/admin/lib/dashboardCounts.ts");
const view = load("src/modules/revenues/lib/revenuesView.ts");
const { ADMIN_NAV_ITEMS } = load("src/modules/admin/config/adminNavigation.ts");
const features = load("src/modules/admin/config/featureCapabilities.ts");

const stats = {
  totalUsers: 10,
  activeUsers: 8,
  inactiveUsers: 2,
  totalCustomers: 6,
  inactiveCustomers: 1,
  totalProviders: 3,
  inactiveProviders: 1,
};
const envelope = (data) => ({ success: true, message: "", data, errors: null });

test("dashboard figures are read from the envelope", () =>
  assert.deepEqual(adaptDashboardStats(envelope(stats)), stats));

test("a missing figure is an error, not a zero", () => {
  const { totalProviders: _omitted, ...partial } = stats;
  assert.throws(() => adaptDashboardStats(envelope(partial)));
});

const page = (items, total, serverPaginated = true) => ({ items, total, serverPaginated });

test("waiting orders use the server total", () => {
  assert.equal(countMatchingOrders(page([{ orderType: 3, status: 1 }], 42), 3, 1), 42);
  assert.equal(countMatchingOrders(page([], 0), 3, 1), 0);
});

test("an ignored order filter is an error, not a count", () => {
  assert.throws(() => countMatchingOrders(page([{ orderType: 1, status: 1 }], 42), 3, 1));
  assert.throws(() => countMatchingOrders(page([{ orderType: 3, status: 4 }], 42), 3, 1));
  assert.throws(() => countMatchingOrders(page([{ orderType: 3, status: 1 }], 1, false), 3, 1));
});

test("revenue months are whole, cross the year, and end today", () =>
  assert.deepEqual(view.recentMonths(3, new Date(2027, 1, 10, 9)), [
    { month: "2026-12", from: "2026-12-01", to: "2026-12-31" },
    { month: "2027-01", from: "2027-01-01", to: "2027-01-31" },
    { month: "2027-02", from: "2027-02-01", to: "2027-02-10" },
  ]));

test("the 31st does not skip a short month", () =>
  assert.deepEqual(
    view.recentMonths(3, new Date(2026, 2, 31)).map((entry) => entry.month),
    ["2026-01", "2026-02", "2026-03"],
  ));

test("dashboard figures are live and coming-soon sections stay out of quick access", () => {
  assert.equal(features.isAdminFeatureAvailable("dashboardMetrics"), true);
  const open = ADMIN_NAV_ITEMS.filter((item) =>
    features.isAdminFeatureAvailable(features.getAdminRoute(item.path).feature),
  ).map((item) => item.key);
  for (const key of [
    "users",
    "orders",
    "invoices",
    "transactions",
    "inventory",
    "revenues",
    "settings",
  ])
    assert.ok(open.includes(key), key);
  for (const key of ["providers", "notifications", "complaints"])
    assert.ok(!open.includes(key), key);
});

const { auditEntityLabel, auditTableLabel, auditTableTechnicalName } = load(
  "src/modules/admin/lib/auditEntityLabel.ts",
);
const entities = {
  other: "Record",
  linkedData: "Linked data",
  ProviderService: "Provider product or service",
  Category: "Category",
  Address: "Address",
};
const translate = (key, options) => entities[key.split(".").pop()] ?? options?.defaultValue ?? key;

test("activity never shows a technical record name", () => {
  assert.equal(auditEntityLabel("ProviderService", translate), "Provider product or service");
  assert.equal(auditEntityLabel("Dictionary`2", translate), "Linked data");
  assert.equal(auditEntityLabel("SomethingNew", translate), "Record");
  assert.equal(auditEntityLabel(undefined, translate), "Record");
});

test("the log's plural table names find their singular labels", () => {
  assert.equal(auditEntityLabel("ProviderServices", translate), "Provider product or service");
  assert.equal(auditEntityLabel("Categories", translate), "Category");
  assert.equal(auditEntityLabel("Addresses", translate), "Address");
  assert.equal(auditTableLabel("SomethingNew", translate), "SomethingNew");
  assert.equal(auditTableTechnicalName("Categories", translate), "Categories");
  assert.equal(auditTableTechnicalName("SomethingNew", translate), null);
  assert.equal(auditTableTechnicalName("Dictionary`2", translate), null);
});

// Entities of the backend's data model, read from Swagger on 2026-12-31, plus the
// product link tables seen in the live log. Add new ones here and in i18n.ts.
const BACKEND_TABLES =
  "Addresses Advertisements Attachments BasketItems BlockedUsers Brands Categories Cities CommercialRates Conversations Coupons DealerPayoutAllocations DealerPayouts DeliveryCompanies DiscountItems Discounts Favorites IntercityTowTruckDetails InvoiceItems Invoices Messages Models Notifications OrderItems Orders PaymentAttempts Payments ProviderServiceBrands ProviderServiceModels ProviderServiceYears ProviderServices ProviderSubscriptions Ratings RequestQuotations Roads Roles Services SubscriptionPlans SystemSettings TowTruckTrips Transactions UserDevices Users Vehicles".split(
    " ",
  );

test("every known backend table has an Arabic and an English name", () => {
  const source = fs.readFileSync(path.join(root, "src/app/i18n.ts"), "utf8");
  const blocks = [...source.matchAll(/^ {6}entities: \{\n {8}other:[\s\S]*?^ {6}\},/gm)];
  assert.equal(blocks.length, 2);
  for (const [block] of blocks) {
    const labels = Object.fromEntries(
      [...block.matchAll(/^ {8}(\w+): "(.+)",$/gm)].map((match) => [match[1], match[2]]),
    );
    const t = (key, options) => labels[key.split(".").pop()] ?? options?.defaultValue ?? key;
    for (const table of BACKEND_TABLES)
      assert.notEqual(auditTableLabel(table, t), table, `${table} has no name`);
  }
});

console.log(`${passed} admin dashboard checks passed.`);
