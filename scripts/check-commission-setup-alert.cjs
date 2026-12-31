/**
 * @file check-commission-setup-alert.cjs
 * @description Offline checks for the "commission setup required" alert.
 * Transpiles the real TS modules in memory, stubs transport, no network.
 * Covers: GET /api/CommercialRates/dealer/{id} keeps `data: null` (no rate)
 * apart from an explicit 0; the rate rule per audience; the alert renders
 * only for "missing"; ar/en parity of strings.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
let nextResponse = null;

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
      return { apiClient: { get: () => Promise.resolve({ data: nextResponse }) } };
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

const { commercialRatesApi } = load("src/modules/dealer-finance/api/commercialRatesApi.ts");
const { resolveCommercialRate } = load("src/modules/dealer-finance/lib/commercialRate.ts");
const { dealerFinanceAr, dealerFinanceEn } = load("src/modules/dealer-finance/i18n.ts");

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`  FAIL ${name}\n       ${error.message}`);
  }
}

const envelope = (data) => ({ success: true, message: "", data, errors: null });

(async () => {
  console.log("check-commission-setup-alert");

  const record = (rate, isActive = true) => ({
    id: 11,
    dealerId: 137,
    dealerName: "D",
    rate,
    isActive,
    createdAt: "2026-12-29T08:51:17",
    updatedAt: null,
  });
  const resolve = (value, audience, isError = false) =>
    resolveCommercialRate({ record: value, isError }, audience);

  await test("record: data null = no rate, 0 and decimals kept as sent", async () => {
    nextResponse = envelope(null);
    assert.equal(await commercialRatesApi.getForDealer(137), null);
    for (const rate of [0, 7.5]) {
      nextResponse = envelope(record(rate));
      assert.equal((await commercialRatesApi.getForDealer(137)).rate, rate);
    }
  });
  await test("rule: no record → missing for both audiences", () => {
    assert.deepEqual(resolve(null, "dealer"), { status: "missing", rate: null });
    assert.deepEqual(resolve(null, "admin"), { status: "missing", rate: null });
  });
  await test("rule: an explicit 0 is a real rate, not missing", () => {
    assert.deepEqual(resolve(record(0), "dealer"), { status: "set", rate: 0 });
    assert.deepEqual(resolve(record(0), "admin"), { status: "set", rate: 0 });
  });
  await test("rule: inactive → missing for the dealer, configured for the admin", () => {
    assert.equal(resolve(record(9, false), "dealer").status, "missing");
    assert.deepEqual(resolve(record(9, false), "admin"), { status: "set", rate: 9 });
  });
  await test("rule: loading/error never reads as missing", () => {
    assert.equal(resolve(undefined, "dealer").status, "loading");
    assert.equal(resolve(undefined, "dealer", true).status, "error");
  });
  await test("hook does not read the finance summary (it sends 0 for no rate)", () => {
    const hook = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/hooks/useDealerCommercialRate.ts"),
      "utf8",
    );
    assert.match(hook, /useDealerCommercialRateRecordQuery/);
    assert.doesNotMatch(hook, /useDealerSummaryQuery/);
  });

  await test("alert renders only for status missing", () => {
    const src = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/components/CommissionSetupAlert.tsx"),
      "utf8",
    );
    assert.match(src, /if \(status !== "missing"\) return null;/);
    assert.match(src, /WITHOUT_RATE_LIST = "\/admin\/transactions\?rate=notset"/);
  });
  await test("alert is mounted on the dealer dashboard and the admin dealer page", () => {
    const dash = fs.readFileSync(
      path.join(root, "src/modules/dealer/pages/DealerDashboardPage.tsx"),
      "utf8",
    );
    const admin = fs.readFileSync(
      path.join(root, "src/modules/transactions/pages/AdminDealerFinancePage.tsx"),
      "utf8",
    );
    assert.match(dash, /<CommissionSetupAlert scope=\{DEALER_SCOPE\}/);
    assert.match(admin, /<CommissionSetupAlert scope=\{\{ kind: "admin", dealerId \}\}/);
  });
  await test("ar/en parity of commissionSetup strings", () => {
    const keys = (o, p = "") =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`],
      );
    const ar = keys(dealerFinanceAr.commissionSetup).sort();
    const en = keys(dealerFinanceEn.commissionSetup).sort();
    assert.deepEqual(ar, en);
    assert.ok(ar.includes("admin.action") && ar.includes("dealer.title"));
    assert.equal(dealerFinanceEn.commissionSetup.admin.action, "View Dealers");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
