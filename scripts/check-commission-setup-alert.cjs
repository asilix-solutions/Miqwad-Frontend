/**
 * @file check-commission-setup-alert.cjs
 * @description Offline checks for the "commission setup required" alert.
 * Transpiles the real TS modules in memory, stubs transport, no network.
 * Covers: GET /api/profile keeps `miqwadPercentage` null apart from 0 and
 * marks an absent field as undefined; the rate rule (profile first, summary
 * fallback only when the profile does not carry the field, admin uses the
 * summary); the alert renders only for "missing"; ar/en parity of strings.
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

const { profileApi } = load("src/modules/profile/api/profileApi.ts");
const { resolveCommercialRate, needsSummaryFallback } = load(
  "src/modules/dealer-finance/lib/commercialRate.ts",
);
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
const read = (hasData, rate, isError = false) => ({ hasData, rate, isError });

(async () => {
  console.log("check-commission-setup-alert");

  await test("profile: null stays null (not assigned)", async () => {
    nextResponse = envelope({ fullName: "D", miqwadPercentage: null });
    assert.equal((await profileApi.getProfile()).miqwadPercentage, null);
  });
  await test("profile: 0 stays 0 (assigned, not null)", async () => {
    nextResponse = envelope({ fullName: "D", miqwadPercentage: 0 });
    assert.equal((await profileApi.getProfile()).miqwadPercentage, 0);
  });
  await test("profile: decimal kept as sent", async () => {
    nextResponse = envelope({ fullName: "D", miqwadPercentage: 7.5 });
    assert.equal((await profileApi.getProfile()).miqwadPercentage, 7.5);
  });
  await test("profile: absent field is undefined (backend does not send it)", async () => {
    nextResponse = envelope({ fullName: "D" });
    assert.equal((await profileApi.getProfile()).miqwadPercentage, undefined);
  });
  await test("profile: wrong type is undefined, never guessed", async () => {
    nextResponse = envelope({ fullName: "D", miqwadPercentage: "10" });
    assert.equal((await profileApi.getProfile()).miqwadPercentage, undefined);
  });

  await test("rule: dealer profile null → missing, no summary needed", () => {
    const profile = read(true, null);
    assert.equal(needsSummaryFallback(profile), false);
    assert.deepEqual(resolveCommercialRate(profile, read(false, undefined)), {
      status: "missing",
      rate: null,
      source: "profile",
    });
  });
  await test("rule: dealer profile 0 → set (0 is not null)", () => {
    const result = resolveCommercialRate(read(true, 0), read(true, null));
    assert.equal(result.status, "set");
    assert.equal(result.rate, 0);
  });
  await test("rule: profile wins over a stale summary", () => {
    assert.equal(resolveCommercialRate(read(true, 12), read(true, null)).status, "set");
  });
  await test("rule: profile without the field falls back to the summary", () => {
    const profile = read(true, undefined);
    assert.equal(needsSummaryFallback(profile), true);
    assert.equal(resolveCommercialRate(profile, read(true, null)).status, "missing");
    assert.equal(resolveCommercialRate(profile, read(true, 10)).status, "set");
  });
  await test("rule: profile loading/error → loading/error, never missing", () => {
    assert.equal(resolveCommercialRate(read(false, undefined), read(false)).status, "loading");
    assert.equal(resolveCommercialRate(read(false, undefined, true), read(false)).status, "error");
  });
  await test("rule: admin scope reads only its record (CommercialRates)", () => {
    assert.equal(needsSummaryFallback(null), true);
    assert.equal(resolveCommercialRate(null, read(true, null)).status, "missing");
    assert.equal(resolveCommercialRate(null, read(true, 0)).status, "set");
    assert.equal(resolveCommercialRate(null, read(false, undefined, true)).status, "error");
  });

  await test("alert renders only for status missing", () => {
    const src = fs.readFileSync(
      path.join(root, "src/modules/dealer-finance/components/CommissionSetupAlert.tsx"),
      "utf8",
    );
    assert.match(src, /if \(status !== "missing"\) return null;/);
    assert.match(src, /WITHOUT_RATE_LIST = "\/admin\/transactions\?rate=notset"/);
    assert.match(src, /admin: WITHOUT_RATE_LIST/);
    assert.match(src, /dealer: "\/provider\/dealer\/profile"/);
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
    assert.ok(ar.includes("admin.action") && ar.includes("dealer.productsHidden"));
    assert.equal(dealerFinanceEn.commissionSetup.admin.action, "View Dealers");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
