/**
 * @file check-tow-truck-cancel-fee-rules.cjs
 * @description Offline checks for the cancellation fee rules (backend docs
 * `cancellation-fee-rules`, 2026-12-22): the rules API adapter, the optional
 * paid-cancel fee, the rule preview maths, the payment deadline and the
 * admin-only entry. Transpiles the real TS modules, stubs transport, no
 * network, no browser.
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
const rules = load("src/modules/tow-truck/api/cancellationFeeRulesApi.ts");
const dates = load("src/modules/tow-truck/lib/towTruckDate.ts");
const cancellation = load("src/modules/tow-truck/lib/cancellationModel.ts");
const towI18n = load("src/modules/tow-truck/i18n.ts");

const ok = (data, message = "") => ({
  status: 200,
  data: { success: true, message, data, errors: null },
});
let passed = 0;
let failed = 0;
async function test(name, fn) {
  calls.length = 0;
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

(async () => {
  await test("GET rules adapts numbers and names, drops unusable rows", async () => {
    respond = () =>
      ok([
        { id: 1, orderStatus: 1, percentage: 10, isActive: true, createdAt: "2026-12-22T08:00:00" },
        { id: 2, orderStatus: "Shipped", percentage: 25.5, isActive: false, updatedAt: null },
        { id: 3, orderStatus: 5, percentage: 10, isActive: true },
        { id: 4, orderStatus: 2, percentage: 140, isActive: true },
        null,
      ]);
    const list = await rules.cancellationFeeRulesApi.list();
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].url, "/cancellation-fee-rules");
    assert.deepEqual(
      list.map((rule) => [rule.orderStatus, rule.percentage, rule.isActive]),
      [
        [1, 10, true],
        [3, 25.5, false],
      ],
    );
  });
  await test("GET rules: data null = no rules; success:false is a rejection", async () => {
    respond = () => ok(null);
    assert.deepEqual(await rules.cancellationFeeRulesApi.list(), []);
    respond = () => ({ status: 200, data: { success: false, message: "x", data: null } });
    await assert.rejects(
      rules.cancellationFeeRulesApi.list(),
      (error) => error instanceof AppError,
    );
  });
  await test("PUT sets one status with percentage and isActive", async () => {
    respond = () => ok({ id: 1, orderStatus: 2, percentage: 15, isActive: true });
    await rules.cancellationFeeRulesApi.set(2, { percentage: 15, isActive: true });
    assert.equal(calls[0].method, "PUT");
    assert.equal(calls[0].url, "/cancellation-fee-rules/2");
    assert.deepEqual(calls[0].body, { percentage: 15, isActive: true });
  });
  await test("only InWaiting, Ready and Shipped can carry a rule", () => {
    assert.deepEqual([...rules.FEE_RULE_STATUSES], [1, 2, 3]);
    for (const status of [1, 2, 3]) assert.equal(rules.isFeeRuleStatus(status), true);
    for (const status of [0, 4, 5, null]) assert.equal(rules.isFeeRuleStatus(status), false);
  });
  await test("rule fee = total × percentage, 2 decimals", () => {
    assert.equal(rules.ruleFee(200, 10), 20);
    assert.equal(rules.ruleFee(133.33, 15), 20);
    assert.equal(rules.ruleFee(99.99, 12.5), 12.5);
    assert.equal(rules.ruleFee(null, 10), null);
  });
  await test("percentage input: 0..100, at most 2 decimals", () => {
    const parse = rules.parseFeePercentage;
    assert.equal(parse("0"), 0);
    assert.equal(parse("100"), 100);
    assert.equal(parse(" 12.5 "), 12.5);
    for (const bad of ["", "100.01", "101", "-1", "1.234", "abc"])
      assert.equal(parse(bad), null, bad);
  });
  await test("paid cancel fee is optional unless the status has no active rule", () => {
    const resolve = cancellation.resolveCancellationFee;
    assert.deepEqual(resolve("", 200, "active"), { valid: true, fee: null });
    assert.deepEqual(resolve("", 200, "unknown"), { valid: true, fee: null });
    assert.deepEqual(resolve(" ", 200, "none"), { valid: false, reason: "cancelFeeRequired" });
    assert.deepEqual(resolve("0", 200, "none"), { valid: true, fee: 0 });
    assert.deepEqual(resolve("300", 200, "active"), { valid: false, reason: "cancelFeeRange" });
  });
  await test("payment deadline reads bare UTC times and expires", () => {
    const now = Date.parse("2026-12-22T08:00:00Z");
    const open = dates.paymentDeadline("2026-12-22T08:22:10", now);
    assert.equal(open.expired, false);
    assert.equal(open.minutesLeft, 23);
    assert.equal(dates.paymentDeadline("2026-12-22T07:59:00Z", now).expired, true);
    assert.equal(dates.paymentDeadline("", now), null);
    assert.equal(dates.paymentDeadline("not a date", now), null);
  });
  await test("UI wiring: optional fee, admin-only entry, payment facts", () => {
    const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
    const dialog = read("src/modules/tow-truck/components/TowTruckCancelOrderDialog.tsx");
    const page = read("src/modules/tow-truck/pages/TowTruckOperationsPage.tsx");
    const card = read("src/modules/tow-truck/components/TowTruckOfferCard.tsx");
    const hooks = read("src/modules/tow-truck/hooks/useCancellationFeeRules.ts");
    assert.match(dialog, /cancel\(feeInput, feeRule\)/);
    assert.match(dialog, /aria-required=\{feeRule === "none"\}/);
    assert.match(page, /\{canManageFeeRules && \(/);
    assert.match(hooks, /role === "admin" \|\| role === "super_admin"/);
    assert.match(hooks, /enabled: enabled && canManage/);
    assert.match(card, /<TowTruckPaymentFacts order=\{order\} stage=\{stage\} \/>/);
    const keys = [
      "cancelFeeRuleHelp",
      "cancelFeeNoRuleHelp",
      "cancelFeeRuleLoading",
      "cancelFeeOptional",
      "cancelFeeKept",
      "cancelRefunded",
      "paymentDeadline",
      "paymentDeadlinePassed",
      "feeRulesOpen",
      "feeRulesTitle",
      "feeRulesDescription",
      "feeRulesEdit",
      "feeRulesLoadFailed",
      "feeRulePaused",
      "feeRuleUnset",
      "feeRuleTypedByHand",
      "feeRuleNotSet",
      "feeRuleInactive",
      "feeRuleActiveHint",
      "feeRulePercentLabel",
      "feeRuleActive",
      "feeRuleSave",
      "feeRuleSaved",
      "feeRuleInvalid",
      "feeRuleSaveFailed",
    ];
    for (const key of keys) {
      assert.ok(towI18n.towTruckAr[key] && towI18n.towTruckEn[key], key);
    }
  });

  // 2026-12-31: the owner moved editing to Settings; the tow center only shows the rates.
  await test("rates are edited in Settings only; the tow center links there", () => {
    const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
    const tow = "src/modules/tow-truck/components";
    const dialog = read(`${tow}/TowTruckCancellationFeesDialog.tsx`);
    const list = read(`${tow}/TowTruckFeeRulesList.tsx`);
    const settings = read("src/modules/admin/pages/AdminSettingsHubPage.tsx");
    for (const source of [dialog, list])
      assert.doesNotMatch(
        source,
        /useSetCancellationFeeRuleMutation|FeeRulesEditor|<input|<Switch/,
      );
    const tab = dialog.match(/to="\/admin\/settings\?tab=(\w+)"/);
    assert.ok(tab, "dialog links to a settings tab");
    assert.ok(settings.includes(`const FEES_TAB = "${tab[1]}"`), "the linked tab exists");
    assert.match(dialog, /canEdit && \(/);
    assert.match(settings, /canEdit \? \(\s*<TowTruckFeeRulesEditor/);
    // The editor must stay outside the settings form, which saves every text at once.
    assert.ok(settings.indexOf("<TowTruckFeeRulesEditor") > settings.lastIndexOf("</form>"));
  });

  console.log(`\n${passed} passed, ${failed} failed (offline; no live mutations, no browser)`);
  if (failed) process.exit(1);
})();
