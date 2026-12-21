/**
 * @file check-admin-suppliers.cjs
 * @description Offline regression checks for the admin Suppliers page
 * (`/api/suppliers`). Transpiles the real TS modules in memory, stubs
 * transport, no network. Covers: only set filters reach the server, search
 * trimming/max length, envelope validation, negative balances kept as sent,
 * 404 surfaced with status, URL state <-> filters (page reset, defaults
 * dropped), aging shares, "Showing X–Y of N", page window, exclusive monthEnd,
 * and ar/en parity of the `suppliers` strings.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
const calls = [];
let respond = () => {
  throw new Error("Unexpected transport call");
};

function record(method, url, a, b) {
  const config = method === "POST" ? b : a;
  const body = method === "POST" ? a : undefined;
  calls.push({ method, url, config: config ?? {}, body });
  return Promise.resolve(respond(method, url, config ?? {}, body));
}

function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name === "@shared/lib/axios") {
      return {
        apiClient: {
          get: (url, config) => record("GET", url, config),
          post: (url, body, config) => record("POST", url, body, config),
          delete: (url, config) => record("DELETE", url, config),
        },
      };
    }
    for (const alias of ["modules", "shared"]) {
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    }
    if (name.startsWith(".")) {
      const base = path.resolve(path.dirname(file), name);
      return load(fs.existsSync(`${base}.ts`) ? `${base}.ts` : `${base}.tsx`);
    }
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { AppError } = load("src/shared/types/api.ts");
const { suppliersApi, supplierListParams } = load("src/modules/dealer-finance/api/suppliersApi.ts");
const list = load("src/modules/dealer-finance/lib/supplierList.ts");
const { dealerFinanceAr, dealerFinanceEn } = load("src/modules/dealer-finance/i18n.ts");

const ok = (data) => ({ status: 200, data: { success: true, message: "", data, errors: null } });
const row = {
  id: 10,
  name: "Alpha Parts",
  phoneNumber: "00966500000001",
  email: "dealer@example.com",
  isActive: true,
  totalPurchases: 20000,
  totalPaid: 15000,
  currency: "SAR",
  commercialRate: null,
};
// Balance + aging live only on GET /suppliers/{id} since 2026-12-15.
const detailsFigures = {
  outstandingBalance: 5000,
  unpaid0To30Days: 3000,
  unpaid31To60Days: 1500,
  unpaid61To90Days: 500,
  unpaidOver90Days: 0,
};
const page = (items) => ({ items, pageNumber: 1, pageSize: 10, totalCount: 37, totalPages: 4 });

let passed = 0;
let failed = 0;
async function test(name, fn) {
  calls.length = 0;
  try {
    await fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (error) {
    console.error(`  FAIL: ${name}`);
    console.error(error);
    failed++;
  }
}

(async () => {
  console.log("Admin suppliers offline checks");

  await test("list sends only the filters that are set", async () => {
    respond = () => ok(page([row]));
    await suppliersApi.list({ pageNumber: 1, pageSize: 10 });
    assert.equal(calls[0].url, "/suppliers");
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].config.params)), {
      pageNumber: 1,
      pageSize: 10,
    });
    await suppliersApi.list({
      search: "  alpha ",
      isActive: false,
      hasOutstandingBalance: true,
      hasCommercialRate: false,
      pageNumber: 2,
      pageSize: 25,
    });
    assert.deepEqual(calls[1].config.params, {
      search: "alpha",
      isActive: false,
      hasOutstandingBalance: true,
      hasCommercialRate: false,
      pageNumber: 2,
      pageSize: 25,
    });
  });

  await test("search is capped at 100 characters", () => {
    assert.equal(
      supplierListParams({ search: "x".repeat(150), pageNumber: 1, pageSize: 10 }).search.length,
      100,
    );
    assert.equal(
      supplierListParams({ search: "   ", pageNumber: 1, pageSize: 10 }).search,
      undefined,
    );
  });

  await test("list rows parse without balance/aging; numbers kept exactly", async () => {
    respond = () => ok(page([{ ...row, totalPaid: 20120.55 }]));
    const result = await suppliersApi.list({ pageNumber: 1, pageSize: 10 });
    assert.equal(result.items[0].totalPaid, 20120.55);
    assert.equal("outstandingBalance" in result.items[0], false);
    assert.equal(result.totalPages, 4);
    // An older build that still sends the removed fields must not break the list.
    respond = () => ok(page([{ ...row, ...detailsFigures }]));
    const legacy = await suppliersApi.list({ pageNumber: 1, pageSize: 10 });
    assert.equal(legacy.items[0].id, 10);
  });

  await test("an invalid payload is a contract error, not silent zeros", async () => {
    respond = () => ok(page([{ ...row, totalPaid: "5000" }]));
    await assert.rejects(() => suppliersApi.list({ pageNumber: 1, pageSize: 10 }), AppError);
    respond = () => ({
      status: 200,
      data: { success: false, message: "مرفوض", data: null, errors: ["x"] },
    });
    await assert.rejects(
      () => suppliersApi.summary(),
      (error) => error instanceof AppError && error.message === "مرفوض" && error.errors[0] === "x",
    );
  });

  await test("summary and details parse; null oldestUnpaidSince allowed", async () => {
    respond = () =>
      ok({
        totalOutstandingPayables: 12500.75,
        purchasesThisMonth: 8200,
        paymentsThisMonth: 5000,
        unpaidSales: 14,
        monthStart: "2026-12-01T00:00:00Z",
        monthEnd: "2027-01-01T00:00:00Z",
        currency: "SAR",
      });
    const summary = await suppliersApi.summary();
    assert.equal(calls[0].url, "/suppliers/summary");
    assert.equal(summary.totalOutstandingPayables, 12500.75);
    respond = () =>
      ok({
        ...row,
        ...detailsFigures,
        outstandingBalance: -120.55,
        fullName: "Dealer Owner",
        companyName: "Alpha Parts",
        vatNumber: "300000000000003",
        commercialRegister: "1010000000",
        address: null,
        city: "الرياض",
        pendingDelivery: 1200,
        oldestUnpaidSince: null,
      });
    const details = await suppliersApi.details(10);
    assert.equal(calls[1].url, "/suppliers/10");
    assert.equal(details.oldestUnpaidSince, null);
    assert.equal(details.outstandingBalance, -120.55);
    assert.equal(details.unpaid31To60Days, 1500);
    respond = () => ok({ ...row, pendingDelivery: 0, oldestUnpaidSince: null });
    await assert.rejects(() => suppliersApi.details(10), AppError);
    assert.equal(details.address, null);
  });

  await test("details carry the dealer's products (providerServices) through the shared adapter", async () => {
    const base = {
      ...row,
      ...detailsFigures,
      pendingDelivery: 0,
      oldestUnpaidSince: null,
    };
    respond = () =>
      ok({
        ...base,
        providerServices: [
          {
            id: 7,
            providerId: 10,
            serviceId: 3,
            serviceName: "فلتر زيت",
            orderId: null,
            quantity: 0,
            price: 45.5,
            notes: null,
            attachments: [{ filePath: "https://cdn.example/oil.jpg" }],
          },
        ],
      });
    const details = await suppliersApi.details(10);
    assert.equal(details.providerServices.length, 1);
    assert.equal(details.providerServices[0].id, "7");
    assert.equal(details.providerServices[0].quantity, 0);
    assert.equal(details.providerServices[0].price, 45.5);
    assert.deepEqual(details.providerServices[0].images, ["https://cdn.example/oil.jpg"]);
    respond = () => ok({ ...base, providerServices: [] });
    assert.deepEqual((await suppliersApi.details(10)).providerServices, []);
    // Older build without the field: null, never an invented empty list.
    respond = () => ok(base);
    assert.equal((await suppliersApi.details(10)).providerServices, null);
    respond = () => ok({ ...base, providerServices: [42] });
    await assert.rejects(() => suppliersApi.details(10), AppError);
  });

  await test("finance view only for dealers with a Miqwad rate (owner rule 2026-12-21)", () => {
    assert.equal(list.supplierShowsFinance(null), false);
    assert.equal(list.supplierShowsFinance(0), true);
    assert.equal(list.supplierShowsFinance(12.5), true);
    // Field not sent by an older build → keep the finance view.
    assert.equal(list.supplierShowsFinance(undefined), true);
    const sheet = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/components/SupplierDetailsSheet.tsx"),
      "utf8",
    );
    assert.match(sheet, /supplierShowsFinance\(supplier\.commercialRate\) \? \(/);
    assert.match(sheet, /<SupplierProductsSection/);
    assert.match(sheet, /supplier && supplierShowsFinance\(supplier\.commercialRate\) && \(/);
    const table = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/components/SuppliersTable.tsx"),
      "utf8",
    );
    assert.match(table, /supplierShowsFinance\(row\.commercialRate\) && \(/);
    // Row click → full dealer page (owner 2026-12-21); no rate → preview; eye → preview.
    assert.match(table, /if \(!isFromControl\(event\)\) openRow\(row, event\)/);
    assert.match(table, /if \(!supplierShowsFinance\(row\.commercialRate\)\) \{\s*onView\(row\);/);
    assert.match(table, /navigate\(href, \{ state: \{ dealerName: row\.name \} \}\)/);
    assert.match(table, /onClick=\{\(\) => onView\(row\)\}/);
  });

  await test("a 404 reaches the UI with its status", async () => {
    respond = () => Promise.reject(new AppError("المورد غير موجود", "HTTP_404", 404));
    await assert.rejects(
      () => suppliersApi.details(999),
      (error) => error.status === 404,
    );
  });

  await test("URL state: invalid values fall back, filter changes reset the page", () => {
    const state = list.readSuppliersState(
      new URLSearchParams("q=%20al%20&status=oops&balance=due&rate=bad&page=3&size=7&view=x"),
    );
    assert.deepEqual(state, {
      search: "al",
      status: null,
      balance: "due",
      rate: null,
      page: 3,
      pageSize: 10,
    });
    assert.equal(list.readSuppliersState(new URLSearchParams("rate=notset")).rate, "notset");
    const rated = list.writeSuppliersState(new URLSearchParams("q=al&page=3"), { rate: "notset" });
    assert.equal(rated.get("rate"), "notset");
    assert.equal(rated.get("page"), null, "rate filter change resets the page");
    assert.equal(rated.get("q"), "al", "rate combines with search");
    const current = new URLSearchParams("q=al&balance=due&page=3&size=25&supplier=10");
    const next = list.writeSuppliersState(current, { status: "inactive" });
    assert.equal(next.get("page"), null);
    assert.equal(next.get("status"), "inactive");
    assert.equal(next.get("supplier"), "10");
    assert.equal(next.get("size"), "25");
    const paged = list.writeSuppliersState(current, { page: 4 });
    assert.equal(paged.get("page"), "4");
    const first = list.writeSuppliersState(paged, { page: 1 });
    assert.equal(first.get("page"), null);
    const sized = list.writeSuppliersState(paged, { pageSize: 10 });
    assert.equal(sized.get("size"), null);
    assert.equal(sized.get("page"), null);
    const cleared = list.writeSuppliersState(new URLSearchParams(`${current}&rate=set`), {
      search: "",
      status: null,
      balance: null,
      rate: null,
    });
    assert.equal(cleared.toString(), "size=25&supplier=10");
  });

  await test("filters map to the wire params", () => {
    assert.deepEqual(
      list.toSuppliersQuery({
        search: "",
        status: null,
        balance: null,
        rate: null,
        page: 1,
        pageSize: 10,
      }),
      {
        search: undefined,
        isActive: undefined,
        hasOutstandingBalance: undefined,
        hasCommercialRate: undefined,
        pageNumber: 1,
        pageSize: 10,
      },
    );
    const query = list.toSuppliersQuery({
      search: "a",
      status: "inactive",
      balance: "settled",
      rate: "notset",
      page: 2,
      pageSize: 50,
    });
    assert.equal(query.isActive, false);
    assert.equal(query.hasOutstandingBalance, false);
    assert.equal(query.hasCommercialRate, false);
    const withRate = {
      search: "",
      status: null,
      balance: null,
      rate: "set",
      page: 1,
      pageSize: 10,
    };
    assert.equal(list.toSuppliersQuery(withRate).hasCommercialRate, true);
    assert.equal(list.hasSupplierFilters(withRate), true);
  });

  await test("aging shares, page bounds and page window", () => {
    const shares = list.agingShares(detailsFigures);
    assert.equal(shares.total, 5000);
    assert.equal(shares.unpaid0To30Days, 0.6);
    assert.equal(
      list.agingShares({
        unpaid0To30Days: 0,
        unpaid31To60Days: 0,
        unpaid61To90Days: 0,
        unpaidOver90Days: 0,
      }).total,
      0,
    );
    assert.deepEqual(list.pageBounds(4, 10, 37, 7), { from: 31, to: 37 });
    assert.deepEqual(list.pageBounds(1, 10, 0, 0), { from: 0, to: 0 });
    assert.deepEqual(list.pageWindow(6, 12), [1, null, 5, 6, 7, null, 12]);
    assert.deepEqual(list.pageWindow(1, 4), [1, 2, 3, 4]);
  });

  await test("monthEnd is exclusive; days since oldest unpaid", () => {
    assert.equal(list.inclusiveEnd("2027-01-01T00:00:00Z"), "2026-12-31T23:59:59.999Z");
    assert.equal(list.daysSince("2026-10-02T08:00:00Z", new Date("2026-12-10T09:00:00Z")), 69);
    assert.equal(list.daysSince("bad"), null);
  });

  await test("ar/en suppliers strings have identical keys", () => {
    const keys = (object, prefix = "") =>
      Object.entries(object).flatMap(([key, value]) =>
        typeof value === "object" ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
      );
    assert.deepEqual(
      keys(dealerFinanceAr.suppliers).sort(),
      keys(dealerFinanceEn.suppliers).sort(),
    );
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
})();
