/**
 * @file check-commercial-rates.cjs
 * @description Offline checks for admin Miqwad commission management
 * (`/api/CommercialRates/dealer/{id}`). Transpiles the real TS modules in
 * memory, stubs transport, no network. Covers: GET 200 adapter, GET 200 with
 * `data: null` = "not set" (null) while any 404 (not a dealer) stays an
 * error (backend change 2026-12-21; it used to be a 404), PUT body +
 * no-replay flag + localised message, dealer mismatch rejected, PUT 404 not
 * swallowed, input validation (spec acceptance values), price preview,
 * confirmation rule, admin rate status, ar/en parity.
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
      const call = (method) => (url, a, b) => {
        const body = method === "PUT" ? a : undefined;
        const config = method === "PUT" ? b : a;
        calls.push({ method, url, body, config: config ?? {} });
        return Promise.resolve().then(() => respond(method, url, body));
      };
      return { apiClient: { get: call("GET"), put: call("PUT") } };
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
const { commercialRatesApi } = load("src/modules/dealer-finance/api/commercialRatesApi.ts");
const { suppliersApi } = load("src/modules/dealer-finance/api/suppliersApi.ts");
const form = load("src/modules/dealer-finance/lib/commercialRateForm.ts");
const { resolveCommercialRate } = load("src/modules/dealer-finance/lib/commercialRate.ts");
const { dealerFinanceAr, dealerFinanceEn } = load("src/modules/dealer-finance/i18n.ts");

const ok = (data, message = "") => ({ data: { success: true, message, data, errors: null } });
const record = {
  id: 5,
  dealerId: 10,
  dealerName: "Alpha Parts",
  rate: 12.5,
  isActive: true,
  createdAt: "2026-12-10T09:00:00Z",
  updatedAt: "2026-12-10T10:30:00Z",
};

let passed = 0;
let failed = 0;
async function test(name, fn) {
  calls.length = 0;
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL ${name}\n       ${error.message}`);
  }
}

(async () => {
  console.log("check-commercial-rates");

  await test("GET 200 → record, right path", async () => {
    respond = () => ok(record);
    const rate = await commercialRatesApi.getForDealer(10);
    assert.equal(calls[0].url, "/CommercialRates/dealer/10");
    assert.equal(rate.rate, 12.5);
    assert.equal(rate.isActive, true);
    assert.equal(rate.updatedAt, "2026-12-10T10:30:00Z");
  });
  await test("GET 200 with rate 0 keeps 0 (configured)", async () => {
    respond = () => ok({ ...record, rate: 0 });
    assert.equal((await commercialRatesApi.getForDealer(10)).rate, 0);
  });
  await test("GET 200 with data: null → null (not set, not an error)", async () => {
    respond = () => ok(null, "Commercial rate retrieved successfully.");
    assert.equal(await commercialRatesApi.getForDealer(10), null);
  });
  await test("GET 404 with backend message (not a dealer) stays an error", async () => {
    respond = () => {
      throw new AppError("User not found.", "NOT_FOUND", 404);
    };
    await assert.rejects(commercialRatesApi.getForDealer(10), (error) => error.status === 404);
  });
  await test("old 404 workaround is gone", () => {
    const api = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/api/commercialRatesApi.ts"),
      "utf8",
    );
    assert.doesNotMatch(api, /isRecordNotFound|catch \(/);
  });
  await test("GET bare 404 (route missing) stays an error", async () => {
    respond = () => {
      throw new AppError("Request failed with status code 404", "HTTP", 404);
    };
    await assert.rejects(commercialRatesApi.getForDealer(10));
  });
  await test("GET 500 / 403 stay errors", async () => {
    for (const status of [500, 403]) {
      respond = () => {
        throw new AppError("x", "HTTP", status);
      };
      await assert.rejects(commercialRatesApi.getForDealer(10));
    }
  });
  await test("GET for another dealer is rejected", async () => {
    respond = () => ok({ ...record, dealerId: 11 });
    await assert.rejects(commercialRatesApi.getForDealer(10));
  });
  await test("GET rate out of 0..100 is rejected (no guessing)", async () => {
    respond = () => ok({ ...record, rate: 150 });
    await assert.rejects(commercialRatesApi.getForDealer(10));
  });

  await test("PUT sends { rate, isActive }, no replay, returns message", async () => {
    respond = (method, url, body) => ok({ ...record, ...body }, "Saved.");
    const result = await commercialRatesApi.upsertForDealer({
      dealerId: 10,
      rate: 15,
      isActive: false,
    });
    assert.equal(calls[0].method, "PUT");
    assert.equal(calls[0].url, "/CommercialRates/dealer/10");
    assert.deepEqual(calls[0].body, { rate: 15, isActive: false });
    assert.equal(calls[0].config._retry, true);
    assert.equal(result.rate.rate, 15);
    assert.equal(result.message, "Saved.");
  });
  await test("PUT 404 (dealer not found) is surfaced, not treated as 'not set'", async () => {
    respond = () => {
      throw new AppError("Dealer not found.", "NOT_FOUND", 404);
    };
    await assert.rejects(
      commercialRatesApi.upsertForDealer({ dealerId: 10, rate: 15, isActive: true }),
      (error) => error.status === 404,
    );
  });

  await test("suppliers: commercialRate number / null kept, missing → undefined", async () => {
    const item = {
      id: 10,
      name: "Alpha",
      phoneNumber: null,
      email: null,
      isActive: true,
      totalPurchases: 0,
      totalPaid: 0,
      currency: "SAR",
    };
    respond = () =>
      ok({
        items: [
          { ...item, commercialRate: 12.5 },
          { ...item, id: 11, commercialRate: null },
          { ...item, id: 12, commercialRate: 0 },
          { ...item, id: 13 },
        ],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 4,
        totalPages: 1,
      });
    const page = await suppliersApi.list({ hasCommercialRate: false, pageNumber: 1, pageSize: 10 });
    assert.deepEqual(
      page.items.map((row) => row.commercialRate),
      [12.5, null, 0, undefined],
    );
    assert.equal(calls[0].config.params.hasCommercialRate, false);
  });
  await test("summary: suppliersWithoutCommercialRate read, missing → null", async () => {
    const base = {
      totalOutstandingPayables: 0,
      purchasesThisMonth: 0,
      paymentsThisMonth: 0,
      unpaidSales: 0,
      monthStart: "2026-12-01T00:00:00Z",
      monthEnd: "2027-01-01T00:00:00Z",
      currency: "SAR",
    };
    respond = () => ok({ ...base, suppliersWithoutCommercialRate: 3 });
    assert.equal((await suppliersApi.summary()).suppliersWithoutCommercialRate, 3);
    respond = () => ok(base);
    assert.equal((await suppliersApi.summary()).suppliersWithoutCommercialRate, null);
  });

  await test("validation: spec acceptance values", () => {
    assert.equal(form.rateInputError("-1"), "range");
    assert.equal(form.rateInputError("101"), "range");
    assert.equal(form.rateInputError("12.345"), "decimals");
    assert.equal(form.rateInputError(""), "required");
    assert.equal(form.rateInputError("abc"), "invalid");
    for (const value of ["0", "100", "12.5", "15.00", "٧٫٥"]) {
      assert.equal(form.rateInputError(value), null, value);
    }
    assert.equal(form.parseRateInput("٧٫٥"), 7.5);
    assert.equal(form.parseRateInput("0"), 0);
  });
  await test("preview: Miqwad adds on top, dealer keeps the price", () => {
    assert.deepEqual(form.commissionPreview(15), {
      dealerPrice: 100,
      rate: 15,
      commission: 15,
      customerPriceBeforeVat: 115,
    });
    assert.equal(form.commissionPreview(12.5).customerPriceBeforeVat, 112.5);
    assert.equal(form.commissionPreview(0).commission, 0);
  });
  await test("confirmation only when an existing rate or status changes", () => {
    assert.equal(form.needsChangeConfirmation(null, { rate: 15, isActive: true }), false);
    assert.equal(form.needsChangeConfirmation(record, { rate: 12.5, isActive: true }), false);
    assert.equal(form.needsChangeConfirmation(record, { rate: 15, isActive: true }), true);
    assert.equal(form.needsChangeConfirmation(record, { rate: 12.5, isActive: false }), true);
    assert.equal(form.rateInputDefault(record), "12.50");
    assert.equal(form.rateInputDefault(null), "");
  });
  await test("admin status: null record → missing; inactive record → still set", () => {
    const read = (data) => ({
      hasData: data !== undefined,
      rate: data === undefined ? undefined : (data?.rate ?? null),
      isError: false,
    });
    assert.equal(resolveCommercialRate(null, read(null)).status, "missing");
    assert.equal(resolveCommercialRate(null, read({ ...record, isActive: false })).status, "set");
    assert.equal(resolveCommercialRate(null, read({ ...record, rate: 0 })).status, "set");
    assert.equal(resolveCommercialRate(null, read(undefined)).status, "loading");
  });
  await test("editor pre-fills the current isActive; card badges every state", () => {
    const dir = path.join(root, "src/modules/dealer-finance/components");
    const editor = fs.readFileSync(path.join(dir, "CommercialRateEditor.tsx"), "utf8");
    const card = fs.readFileSync(path.join(dir, "CommercialRateCard.tsx"), "utf8");
    assert.match(editor, /isActive: current\?\.isActive \?\? true/);
    assert.match(card, /record === null && \(\s*<Badge tone="warning"/);
    assert.match(card, /commercialRate\.notSetBadge/);
    assert.doesNotMatch(card, /!record(\s|\)|\.rate)/);
  });
  await test("card + editor mounted in the drawer and the dealer page", () => {
    const sheet = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/components/SupplierDetailsSheet.tsx"),
      "utf8",
    );
    const page = fs.readFileSync(
      path.join(root, "src/modules/transactions/pages/AdminDealerFinancePage.tsx"),
      "utf8",
    );
    assert.match(sheet, /<CommercialRateCard dealerId=\{supplier\.id\}/);
    assert.match(page, /<CommercialRateCard dealerId=\{dealerId\}/);
  });
  await test("ar/en parity of commercialRate strings", () => {
    const keys = (o, p = "") =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`],
      );
    assert.deepEqual(
      keys(dealerFinanceAr.commercialRate).sort(),
      keys(dealerFinanceEn.commercialRate).sort(),
    );
    assert.equal(dealerFinanceEn.commercialRate.notSetBadge, "No commercial rate set");
    assert.equal(dealerFinanceAr.commercialRate.notSetBadge, "لم يتم تحديد نسبة تجارية");
    assert.equal(dealerFinanceAr.commercialRate.inactive, "غير نشطة");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
