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
const xlsx = load("src/modules/dealer-finance/lib/csvToXlsx.ts");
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
  status: 1,
  voidedAt: null,
  voidReason: null,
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

  await test("account path is `me` for a dealer and the user id for an admin", async () => {
    respond = () => ok(balance);
    await api.dealerFinanceApi.balance({ kind: "dealer" });
    assert.equal(calls[0].url, "/financial-accounts/me");
    assert.equal(calls[0].config.params?.dealerId, undefined);
    await api.dealerFinanceApi.balance({ kind: "admin", dealerId: 10 });
    assert.equal(calls[1].url, "/financial-accounts/10");
    assert.equal(calls[1].config.params?.dealerId, undefined);
    respond = () =>
      ok({
        dealerId: 10,
        currentCommercialRate: 0,
        totals: {
          sales: 0,
          miqwadFee: 0,
          yourEarnings: 0,
          pendingDelivery: 0,
          earned: 0,
          paidOut: 0,
          balanceDue: 0,
          orders: 0,
          completedOrders: 0,
          units: 0,
        },
      });
    await api.dealerFinanceApi.summary({ kind: "admin", dealerId: 10 }, { from: "2026-11-01" });
    assert.equal(calls[2].url, "/financial-accounts/10/summary");
    assert.equal(calls[2].config.params.dealerId, undefined);
    assert.equal(
      api.accountPath({ kind: "dealer" }, "/statement/pdf"),
      "/financial-accounts/me/statement/pdf",
    );
  });

  await test("payouts: dealer never sends dealerId; admin always does", async () => {
    respond = () => ok({ items: [], pageNumber: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    await api.dealerFinanceApi.payouts({ kind: "dealer" }, { pageNumber: 1, pageSize: 20 });
    assert.equal(calls[0].url, "/payouts");
    assert.equal(calls[0].config.params.dealerId, undefined);
    await api.dealerFinanceApi.payouts(
      { kind: "admin", dealerId: 33 },
      { pageNumber: 1, pageSize: 20 },
    );
    assert.equal(calls[1].config.params.dealerId, 33);
  });

  await test("negative balance due is accepted (owed to Miqwad)", async () => {
    respond = () => ok({ ...balance, balanceDue: -40 });
    const result = await api.dealerFinanceApi.balance({ kind: "dealer" });
    assert.equal(result.balanceDue, -40);
  });

  await test("voided payouts parse with status 2 and void details", async () => {
    respond = () =>
      ok({
        ...payoutDetail,
        status: 2,
        voidedAt: "2026-12-08T10:00:00Z",
        voidReason: "SEED: transfer bounced",
      });
    const result = await api.dealerFinanceApi.payoutDetail({ kind: "dealer" }, 9);
    assert.equal(calls[0].url, "/payouts/9");
    assert.equal(result.status, 2);
    assert.equal(result.voidReason, "SEED: transfer bounced");
    respond = () => ok({ ...payoutDetail, status: 5 });
    await assert.rejects(api.dealerFinanceApi.payoutDetail({ kind: "dealer" }, 9));
  });

  await test("admin payout detail for another dealer is rejected", async () => {
    respond = () => ok(payoutDetail);
    await assert.rejects(
      api.dealerFinanceApi.payoutDetail({ kind: "admin", dealerId: 11 }, 9),
      (error) => error instanceof AppError && error.code === api.FINANCE_CONTRACT_ERROR,
    );
  });

  await test("statement closing balance identity holds with reversals and voids (Dec seed)", async () => {
    const statement = {
      dealerId: 33,
      periodStart: "2026-12-01T00:00:00Z",
      periodEnd: "2027-01-01T00:00:00Z",
      openingBalance: 827.2,
      earnings: [],
      totalEarnings: 135,
      payouts: [],
      totalPayouts: 461.1,
      reversals: [
        {
          orderItemId: 1,
          orderNumber: "SEED-D2-0011",
          productName: "X",
          reversedAt: "2026-12-05T00:00:00Z",
          amount: 40,
          reason: "r",
        },
      ],
      totalReversals: 40,
      voidedPayouts: [
        {
          payoutId: 3,
          reference: "SEED-TRX-1003",
          paidAt: "2026-11-20T00:00:00Z",
          voidedAt: "2026-12-08T00:00:00Z",
          amount: 537.2,
          reason: "SEED: transfer bounced",
        },
      ],
      totalVoidedPayouts: 537.2,
      closingBalance: 998.3,
      pendingDeliveryAtMonthEnd: 885,
      currency: "SAR",
    };
    respond = () => ok(statement);
    const s = await api.dealerFinanceApi.statement(
      { kind: "admin", dealerId: 33 },
      { year: 2026, month: 12 },
    );
    assert.equal(calls[0].url, "/financial-accounts/33/statement");
    assert.deepEqual(calls[0].config.params, { year: 2026, month: 12 });
    const computed =
      s.openingBalance + s.totalEarnings - s.totalReversals - s.totalPayouts + s.totalVoidedPayouts;
    assert.equal(Math.round(computed * 100), Math.round(s.closingBalance * 100));
  });

  await test("transactions keep signed amounts and pass the type filter", async () => {
    respond = () =>
      ok({
        items: [
          {
            id: 31,
            type: 4,
            amount: 120,
            balanceAfter: 150,
            effectiveAt: "2026-11-07T10:00:00Z",
            orderItemId: null,
            orderNumber: null,
            productName: null,
            payoutId: 9,
            payoutReference: "TRX-1",
            reversesEntryId: 30,
            reason: "Bounced transfer",
            currency: "SAR",
          },
          {
            id: 30,
            type: 3,
            amount: -120,
            balanceAfter: 30,
            effectiveAt: "2026-11-06T00:00:00Z",
            payoutId: 9,
            payoutReference: "TRX-1",
          },
        ],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 2,
        totalPages: 1,
      });
    const page = await api.dealerFinanceApi.transactions(
      { kind: "dealer" },
      { type: 3, pageNumber: 1, pageSize: 10 },
    );
    assert.equal(calls[0].url, "/financial-accounts/me/transactions");
    assert.equal(calls[0].config.params.type, 3);
    assert.equal(page.items[1].amount, -120);
    assert.equal(page.items[1].orderItemId, null);
  });

  await test("statement PDF is a blob with auth, filename from Content-Disposition", async () => {
    respond = () => ({
      status: 200,
      data: new Blob(["%PDF"]),
      headers: { "content-disposition": 'attachment; filename="statement-33-2026-12.pdf"' },
    });
    const file = await api.dealerFinanceApi.statementPdf(
      { kind: "dealer" },
      { year: 2026, month: 12 },
    );
    assert.equal(calls[0].url, "/financial-accounts/me/statement/pdf");
    assert.equal(calls[0].config.responseType, "blob");
    assert.equal(file.fileName, "statement-33-2026-12.pdf");
  });

  await test("admin balance for a different dealer is rejected as a contract error", async () => {
    respond = () => ok(balance);
    await assert.rejects(
      api.dealerFinanceApi.balance({ kind: "admin", dealerId: 11 }),
      (error) => error instanceof AppError && error.code === api.FINANCE_CONTRACT_ERROR,
    );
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
    assert.equal(call.url, "/payouts");
    assert.ok(call.body instanceof FormData);
    assert.equal(call.body.get("DealerId"), "10");
    assert.equal(call.body.get("Amount"), "1234.50");
    assert.equal(call.body.get("PaidAt"), "2026-11-13T09:30:00.000Z");
    assert.equal(call.body.get("Notes"), null);
    assert.equal(call.config._retry, true);
    assert.equal(call.config.headers["Content-Type"], undefined);
    assert.equal(result.allocations[0].amount, 20);
  });

  await test("void payout is a non-replayed POST with the reason", async () => {
    respond = () => ok(null);
    await api.dealerFinanceApi.voidPayout({ payoutId: 9, reason: "Bounced transfer" });
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].url, "/payouts/9/void");
    assert.deepEqual(calls[0].body, { reason: "Bounced transfer" });
    assert.equal(calls[0].config._retry, true);
  });

  await test("409 maps to the conflict message", () => {
    assert.equal(
      errors.financeErrorKey(new AppError("", "E", 409)),
      "dealerFinance.errors.conflict",
    );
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

  await test("record payment availability uses balanceDue, not outstandingBalance (§8.4)", () => {
    assert.equal(form.payoutAvailability(998.3, 2483.3), "payable");
    assert.equal(form.payoutAvailability(0.01, null), "payable");
    // Paid orders still in delivery: owed in total, nothing payable yet.
    assert.equal(form.payoutAvailability(0, 1485), "awaitingDelivery");
    assert.equal(form.payoutAvailability(-20, 50), "awaitingDelivery");
    assert.equal(form.payoutAvailability(0, 0), "nothingDue");
    assert.equal(form.payoutAvailability(-20, -20), "nothingDue");
    assert.equal(form.payoutAvailability(0, undefined), "nothingDue");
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
    assert.equal(
      errors.isUncertainWriteOutcome(new AppError("x", api.FINANCE_CONTRACT_ERROR)),
      true,
    );
    assert.equal(errors.isUncertainWriteOutcome(new AppError("x", "E", 400)), false);
    assert.equal(
      errors.isUncertainWriteOutcome(new AppError("x", api.FINANCE_REJECTED_ERROR)),
      false,
    );
  });

  await test("receipt links resolve against the API origin and allow only http(s)", () => {
    assert.equal(
      api.resolveReceiptUrl("/uploads/r.pdf", "https://api.example.com/api"),
      "https://api.example.com/uploads/r.pdf",
    );
    assert.equal(
      api.resolveReceiptUrl("https://cdn.example.com/r.pdf", "/api"),
      "https://cdn.example.com/r.pdf",
    );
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

  await test("CSV → Excel keeps the backend's rows; numbers become numbers", () => {
    const rows = xlsx.parseCsv(
      '\uFEFFالتاريخ,رقم الطلب,المنتج,المبلغ\r\n2026-11-04,SEED-D2-0001,"فحمات, أمامية",110.50\r\n2026-11-05,007,"قال ""ممتاز""",-40\r\n',
    );
    assert.deepEqual(rows[0], ["التاريخ", "رقم الطلب", "المنتج", "المبلغ"]);
    assert.equal(rows.length, 3);
    assert.equal(rows[1][2], "فحمات, أمامية");
    assert.equal(rows[2][2], 'قال "ممتاز"');
    const cells = xlsx.toXlsxRows(rows);
    assert.equal(cells[0][0].fontWeight, "bold");
    assert.equal(cells[1][3].value, 110.5);
    assert.equal(cells[1][3].format, "#,##0.00");
    assert.equal(cells[2][3].value, -40);
    // Leading zeros are identifiers, not numbers.
    assert.equal(cells[2][1].value, "007");
    assert.equal(xlsx.xlsxFileName("dealer-sales.csv", "x.csv"), "dealer-sales.xlsx");
  });

  await test("period balances read the ledger before `from` and up to `to`", async () => {
    assert.equal(periods.previousApiDay("2026-12-01"), "2026-11-30");
    assert.equal(periods.previousApiDay("2026-03-01"), "2026-02-28");
    assert.equal(periods.previousApiDay("bad"), null);
    respond = () =>
      ok({
        items: [
          { id: 5, type: 1, amount: 10, balanceAfter: 827.2, effectiveAt: "2026-11-30T00:00:00Z" },
        ],
        pageNumber: 1,
        pageSize: 1,
        totalCount: 9,
        totalPages: 9,
      });
    const value = await api.dealerFinanceApi.balanceAsOf({ kind: "dealer" }, "2026-11-30");
    assert.equal(value, 827.2);
    assert.equal(calls[0].url, "/financial-accounts/me/transactions");
    assert.equal(calls[0].config.params.to, "2026-11-30");
    assert.equal(calls[0].config.params.from, undefined);
    assert.equal(calls[0].config.params.type, undefined);
    assert.equal(calls[0].config.params.pageSize, 1);
    respond = () => ok({ items: [], pageNumber: 1, pageSize: 1, totalCount: 0, totalPages: 0 });
    assert.equal(await api.dealerFinanceApi.balanceAsOf({ kind: "dealer" }, "2026-08-31"), 0);
  });

  await test("multi-status: never a repeated key; one request per status; exact totals", async () => {
    const multi = load("src/modules/dealer-finance/api/financeMultiFilter.ts");
    assert.deepEqual(multi.normalizeSelection([3, 1, 1], multi.ALL_SALE_STATUSES), [1, 3]);
    assert.deepEqual(multi.normalizeSelection([1, 2, 3], multi.ALL_SALE_STATUSES), []);
    assert.equal(multi.needsStatusFanOut({ statuses: [2] }), false);
    assert.equal(multi.wireFilterPlan({ statuses: [1, 2, 3] }).length, 1);
    const line = (id, orderId, status, earn, date) => ({
      orderItemId: id,
      orderId,
      orderNumber: `ORD-${orderId}`,
      saleDate: date,
      productName: "x",
      quantity: 1,
      saleAmount: earn + 1,
      miqwadFee: 1,
      yourEarning: earn,
      paidOutAmount: status === 3 ? earn : 0,
      status,
    });
    const totals = (sales, earned, paidOut, orders) => ({
      sales,
      miqwadFee: 1,
      yourEarnings: sales - 1,
      pendingDelivery: 0,
      earned,
      paidOut,
      balanceDue: earned,
      orders,
      completedOrders: orders,
      units: 1,
    });
    respond = (_method, _url, config) => {
      const status = config.params.status;
      assert.ok(status === 2 || status === 3, "each request carries exactly one status");
      const items =
        status === 2
          ? [line(2, 7, 2, 10.1, "2026-12-02T00:00:00Z")]
          : [line(3, 7, 3, 20.2, "2026-12-03T00:00:00Z")];
      return ok({
        sales: { items, pageNumber: 1, pageSize: 100, totalCount: 1, totalPages: 1 },
        totals: status === 2 ? totals(11.1, 10.1, 0, 1) : totals(21.2, 0, 20.2, 1),
      });
    };
    const all = await multi.fetchAllSales({ kind: "dealer" }, { statuses: [3, 2] });
    assert.equal(calls.length, 2);
    for (const call of calls) assert.equal(Array.isArray(call.config.params.status), false);
    assert.deepEqual(
      all.rows.map((row) => row.orderItemId),
      [3, 2],
      "merged newest first",
    );
    assert.equal(all.totals.sales, 32.3);
    assert.equal(all.totals.paidOut, 20.2);
    assert.equal(all.totals.orders, 1, "one order spanning two statuses is counted once");
    const page = multi.pageAllSales(all, 1, 1);
    assert.equal(page.sales.totalCount, 2);
    assert.equal(page.sales.totalPages, 2);
  });

  await test("multi-status: too many rows to combine is refused, not truncated", async () => {
    const multi = load("src/modules/dealer-finance/api/financeMultiFilter.ts");
    respond = () =>
      ok({
        sales: { items: [], pageNumber: 1, pageSize: 100, totalCount: 10_001, totalPages: 101 },
        totals: {
          sales: 0,
          miqwadFee: 0,
          yourEarnings: 0,
          pendingDelivery: 0,
          earned: 0,
          paidOut: 0,
          balanceDue: 0,
          orders: 0,
          completedOrders: 0,
          units: 0,
        },
      });
    await assert.rejects(
      () => multi.fetchAllSales({ kind: "dealer" }, { statuses: [1, 2] }),
      (error) => error.code === multi.FINANCE_TOO_MANY_ROWS,
    );
    assert.equal(
      errors.financeErrorKey(new AppError("", multi.FINANCE_TOO_MANY_ROWS)),
      "dealerFinance.errors.tooManyRows",
    );
  });

  await test("multi-type transactions: one request per type, merged newest first", async () => {
    const multi = load("src/modules/dealer-finance/api/financeMultiFilter.ts");
    respond = (_method, _url, config) => {
      const type = config.params.type;
      assert.ok(type === 3 || type === 4);
      const row = {
        id: type,
        type,
        amount: type === 3 ? -5 : 5,
        balanceAfter: 1,
        effectiveAt: type === 3 ? "2026-12-01T00:00:00Z" : "2026-12-05T00:00:00Z",
      };
      return ok({ items: [row], pageNumber: 1, pageSize: 100, totalCount: 1, totalPages: 1 });
    };
    const rows = await multi.fetchAllTransactions({ kind: "dealer" }, { types: [3, 4] });
    assert.deepEqual(
      rows.map((row) => row.id),
      [4, 3],
    );
  });

  await test("CSV writer round-trips through the parser", () => {
    const table = [
      ["a", 'b "q"'],
      ["1,5", "line\nbreak"],
    ];
    assert.deepEqual(xlsx.parseCsv(xlsx.toCsv(table)), table);
  });

  await test("PDF text: RTL brackets resolve like the bidi algorithm (pre-mirrored)", () => {
    const bidi = load("src/modules/dealer-finance/lib/pdfBidiText.ts");
    const idx = (text) => [...bidi.rtlBracketIndexes(text)].sort((a, b) => a - b);
    assert.equal(bidi.autoDirection("Brake pads (أمامي)"), "ltr");
    assert.equal(bidi.autoDirection("خدمات (24 ساعة)"), "rtl");
    assert.equal(bidi.autoDirection("(24)"), "ltr");
    // Arabic inside → both brackets RTL.
    assert.deepEqual(idx("خدمات الطوارئ (24 ساعة)"), [14, 22]);
    // Latin inside, Arabic before → RTL (N0 with context).
    assert.deepEqual(idx("فلتر (Toyota) زيت"), [5, 12]);
    // Latin inside, Latin before → LTR, not mirrored.
    assert.deepEqual(idx("زيت Toyota (Camry) فلتر"), []);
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
