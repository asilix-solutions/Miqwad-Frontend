/**
 * @file check-dealer-finance.cjs
 * @description Offline regression checks for Dealer Finance & Payouts.
 * Transpiles the real TS modules in memory, stubs transport, no network.
 * Covers: dealerId scope rule, envelope/contract validation, multipart payout
 * body, no-replay writes, CSV export errors/filename, trend gap filling,
 * exclusive statement end, payout form rules and ar/en i18n parity.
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
const api = load("src/modules/dealer-finance/api/dealerFinanceApi.ts");
const periods = load("src/modules/dealer-finance/lib/financePeriods.ts");
const form = load("src/modules/dealer-finance/lib/payoutForm.ts");
const errors = load("src/modules/dealer-finance/lib/financeErrors.ts");
const { dealerFinanceAr, dealerFinanceEn } = load("src/modules/dealer-finance/i18n.ts");

const ok = (data) => ({
  status: 200,
  data: { success: true, message: null, data, errors: null },
  headers: {},
});
const balance = {
  dealerId: 10,
  totalEarned: 150,
  totalPaidOut: 120,
  balanceDue: 30,
  pendingDelivery: 70,
  oldestUnpaidSince: "2026-11-05T00:00:00Z",
  lastPayoutAt: null,
  lastPayoutAmount: null,
  currency: "SAR",
};
const payoutDetail = {
  id: 9,
  dealerId: 10,
  amount: 120,
  paidAt: "2026-11-13T00:00:00Z",
  reference: "TRX-1",
  notes: null,
  settledLines: 2,
  receiptUrl: null,
  createdAt: "2026-11-13T08:01:00Z",
  currency: "SAR",
  allocations: [
    {
      orderItemId: 502,
      orderId: 78,
      orderNumber: "ORD-1002",
      productName: "Oil filter",
      receivedAt: "2026-11-05T00:00:00Z",
      lineEarning: 50,
      amount: 20,
    },
  ],
};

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
  console.log("Dealer finance offline checks");

  await test("dealer scope never sends dealerId; admin scope always does", async () => {
    respond = () => ok(balance);
    await api.dealerFinanceApi.balance({ kind: "dealer" });
    assert.equal(calls[0].url, "/dealer-finance/balance");
    assert.equal("dealerId" in calls[0].config.params, false);
    await api.dealerFinanceApi.balance({ kind: "admin", dealerId: 10 });
    assert.equal(calls[1].config.params.dealerId, 10);
  });

  await test("admin balance for a different dealer is rejected as a contract error", async () => {
    respond = () => ok(balance);
    await assert.rejects(
      api.dealerFinanceApi.balance({ kind: "admin", dealerId: 11 }),
      (error) => error instanceof AppError && error.code === api.FINANCE_CONTRACT_ERROR,
    );
  });

  await test("/balances takes no dealerId", async () => {
    respond = () => ok({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    await api.dealerFinanceApi.dealersToPay({ pageNumber: 1, pageSize: 20 });
    assert.deepEqual(calls[0].config.params, { pageNumber: 1, pageSize: 20 });
  });

  await test("unknown sale status is not silently accepted", async () => {
    const line = {
      orderItemId: 1,
      orderId: 2,
      orderNumber: "A",
      saleDate: "2026-11-04T10:12:00Z",
      providerServiceId: 3,
      productName: "X",
      quantity: 1,
      saleAmount: 1,
      miqwadFee: 0,
      yourEarning: 1,
      paidOutAmount: 0,
      status: 9,
    };
    const totals = {
      sales: 1,
      miqwadFee: 0,
      yourEarnings: 1,
      pendingDelivery: 0,
      earned: 1,
      paidOut: 0,
      balanceDue: 1,
      orders: 1,
      units: 1,
      currency: "SAR",
    };
    respond = () =>
      ok({
        sales: { items: [line], pageNumber: 1, pageSize: 10, totalCount: 1, totalPages: 1 },
        totals,
      });
    await assert.rejects(
      api.dealerFinanceApi.sales({ kind: "dealer" }, {}, { pageNumber: 1, pageSize: 10 }),
    );
  });

  await test("failed envelope surfaces the backend's translated message", async () => {
    respond = () => ({
      status: 200,
      data: { success: false, message: "رسالة", data: null, errors: ["حقل"] },
    });
    await assert.rejects(api.dealerFinanceApi.balance({ kind: "dealer" }), (error) => {
      assert.deepEqual(errors.financeServerMessages(error), ["رسالة", "حقل"]);
      return true;
    });
  });

  await test("record payout is multipart, '.' decimals, ISO date, never replayed", async () => {
    respond = () => ({
      status: 201,
      data: { success: true, message: "", data: payoutDetail, errors: null },
    });
    const result = await api.dealerFinanceApi.createPayout({
      dealerId: 10,
      amount: 1234.5,
      paidAt: new Date("2026-11-13T09:30:00Z"),
      reference: "TRX-1",
    });
    const call = calls[0];
    assert.equal(call.method, "POST");
    assert.equal(call.url, "/dealer-payouts");
    assert.ok(call.body instanceof FormData);
    assert.equal(call.body.get("DealerId"), "10");
    assert.equal(call.body.get("Amount"), "1234.50");
    assert.equal(call.body.get("PaidAt"), "2026-11-13T09:30:00.000Z");
    assert.equal(call.body.get("Notes"), null);
    assert.equal(call.config._retry, true);
    assert.equal(call.config.headers["Content-Type"], undefined);
    assert.equal(result.allocations[0].amount, 20);
  });

  await test("void payout is a non-replayed DELETE", async () => {
    respond = () => ok(null);
    await api.dealerFinanceApi.voidPayout(9);
    assert.equal(calls[0].method, "DELETE");
    assert.equal(calls[0].url, "/dealer-payouts/9");
    assert.equal(calls[0].config._retry, true);
  });

  await test("CSV export reads filename and surfaces a 400 JSON error from a blob", async () => {
    respond = () => ({
      status: 200,
      data: new Blob(["﻿a,b"]),
      headers: {
        "content-disposition": "attachment; filename=\"x.csv\"; filename*=UTF-8''sales%20nov.csv",
      },
    });
    const file = await api.dealerFinanceApi.exportSales({ kind: "dealer" }, { from: "2026-11-01" });
    assert.equal(file.fileName, "sales nov.csv");
    assert.equal(calls[0].config.responseType, "blob");
    assert.equal(calls[0].config.validateStatus(401), false);
    respond = () => ({
      status: 400,
      data: new Blob([
        JSON.stringify({ success: false, message: "كبير جدًا", data: null, errors: null }),
      ]),
      headers: {},
    });
    await assert.rejects(api.dealerFinanceApi.exportSales({ kind: "dealer" }, {}), (error) => {
      assert.equal(error.status, 400);
      assert.equal(error.message, "كبير جدًا");
      return true;
    });
  });

  await test("statement periodEnd is exclusive", () => {
    assert.equal(periods.statementLastDay("2026-12-01T00:00:00Z").slice(0, 10), "2026-11-30");
    // The API may omit the zone; it is still a UTC boundary in any local timezone.
    assert.equal(periods.statementLastDay("2026-12-01T00:00:00").slice(0, 10), "2026-11-30");
  });

  await test("trend gaps are filled between returned periods", () => {
    const point = (periodStart, sales) => ({
      periodStart,
      sales,
      earned: sales,
      pendingDelivery: 0,
      units: 1,
    });
    const months = periods.fillTrendGaps(
      [point("2026-09-01T00:00:00", 5), point("2026-11-01T00:00:00", 7)],
      3,
    );
    assert.deepEqual(
      months.map((p) => p.sales),
      [5, 0, 7],
    );
    const weeks = periods.fillTrendGaps(
      [point("2026-11-01T00:00:00Z", 1), point("2026-11-15T00:00:00Z", 2)],
      2,
    );
    assert.equal(weeks.length, 3);
    assert.equal(periods.isDateRangeValid("2026-11-02", "2026-11-01"), false);
  });

  await test("payout form rules: amount, decimals, balance, future date, reference", () => {
    const now = () => new Date("2026-12-08T10:00:00Z");
    const schema = form.createPayoutFormSchema(30, now);
    const base = {
      amount: "30.00",
      paidAt: "2026-12-08T09:00:00Z",
      reference: "TRX",
      notes: "",
      receipt: null,
    };
    assert.equal(schema.safeParse(base).success, true);
    const issue = (values) => schema.safeParse({ ...base, ...values }).error.issues[0].message;
    assert.equal(issue({ amount: "0" }), "amountRequired");
    assert.equal(issue({ amount: "1.005" }), "amountDecimals");
    assert.equal(issue({ amount: "30.01" }), "amountExceeds");
    assert.equal(issue({ paidAt: "2026-12-09T00:00:00Z" }), "paidAtFuture");
    assert.equal(issue({ reference: "  " }), "referenceRequired");
    assert.equal(issue({ reference: "x".repeat(101) }), "referenceMax");
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "r.png", { type: "image/png" });
    assert.equal(form.receiptError(big), "receiptImageSize");
    const pdf = new File([new Uint8Array(6 * 1024 * 1024)], "r.pdf", { type: "application/pdf" });
    assert.equal(form.receiptError(pdf), null);
    assert.equal(form.receiptError(new File(["x"], "r.exe")), "receiptType");
  });

  await test("uncertain write outcomes block resubmission; definite rejections do not", () => {
    assert.equal(errors.isUncertainWriteOutcome(new AppError("timeout")), true);
    assert.equal(errors.isUncertainWriteOutcome(new AppError("x", "E", 502)), true);
    assert.equal(errors.isUncertainWriteOutcome(new AppError("x", api.FINANCE_CONTRACT_ERROR)), true);
    assert.equal(errors.isUncertainWriteOutcome(new AppError("x", "E", 400)), false);
    assert.equal(errors.isUncertainWriteOutcome(new AppError("x", api.FINANCE_REJECTED_ERROR)), false);
  });

  await test("receipt links resolve against the API origin and allow only http(s)", () => {
    assert.equal(api.resolveReceiptUrl("/uploads/r.pdf", "https://api.example.com/api"), "https://api.example.com/uploads/r.pdf");
    assert.equal(api.resolveReceiptUrl("https://cdn.example.com/r.pdf", "/api"), "https://cdn.example.com/r.pdf");
    assert.equal(api.resolveReceiptUrl("javascript:alert(1)", "/api"), null);
    assert.equal(api.resolveReceiptUrl(null, "/api"), null);
  });

  await test("envelope-less errors never show axios English text", () => {
    const bare404 = new AppError("Request failed with status code 404", "ERR_BAD_REQUEST", 404);
    assert.deepEqual(errors.financeServerMessages(bare404), []);
    assert.equal(errors.financeErrorKey(bare404), "dealerFinance.errors.serviceUnavailable");
    assert.deepEqual(errors.financeServerMessages(new AppError("Network Error")), []);
    const real404 = new AppError("الطلب غير موجود", "E", 404);
    assert.deepEqual(errors.financeServerMessages(real404), ["الطلب غير موجود"]);
    assert.equal(errors.financeErrorKey(real404), "dealerFinance.errors.notFound");
  });

  await test("ar/en dealerFinance dictionaries have identical keys", () => {
    const keys = (object, prefix = "") =>
      Object.entries(object).flatMap(([key, value]) =>
        typeof value === "object" ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
      );
    assert.deepEqual(keys(dealerFinanceAr).sort(), keys(dealerFinanceEn).sort());
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
})();
