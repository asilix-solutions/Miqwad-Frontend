/**
 * @file check-admin-revenues.cjs
 * @description Offline regression checks for the admin Revenues page
 * (`GET /api/Incomes`). Transpiles the real TS modules in memory, stubs
 * transport, no network. Covers: wire params, envelope validation, categories, URL state,
 * period presets and bounds, the unconfirmed-period rule, route availability.
 */
process.env.TZ = "Asia/Riyadh";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
const calls = [];
let respond;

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
          get: async (url, config) => {
            calls.push({ url, config });
            return respond();
          },
        },
      };
    }
    for (const alias of ["modules", "shared"]) {
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    }
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { incomesApi, incomesQueryParams } = load("src/modules/revenues/api/incomesApi.ts");
const view = load("src/modules/revenues/lib/revenuesView.ts");

const payload = (over = {}) => ({
  from: null,
  to: null,
  items: { items: [{ id: 1, note: " Sales ", amount: 100, discount: 10, netProfit: 9 }] },
  totalAmount: 5000,
  totalDiscount: 250.5,
  totalNetProfit: 4749.5,
  ...over,
});
const ok = (data) => ({ data: { success: true, message: "", data, errors: null } });
const state = (over = {}) => ({ from: null, to: null, categories: [], ...over });
const now = new Date(2026, 0, 15, 12);

const tests = {
  "no filters: nothing is sent": () => {
    const sent = incomesQueryParams(view.toIncomesParams(state()));
    assert.deepEqual(Object.values(sent).filter(Boolean), []);
  },
  "only documented filters are sent (an unknown field answers 400)": () => {
    const sent = incomesQueryParams(
      view.toIncomesParams(state({ from: "2026-12-01", to: "2026-12-22", categories: [1, 3] })),
    );
    // Whole local days as UTC instants; no DateFilterBy, no paging.
    assert.deepEqual(sent, {
      FromDate: "2026-11-30T21:00:00.000Z",
      ToDate: "2026-12-22T20:59:59.999Z",
      categories: [1, 3],
    });
  },
  "server totals are kept as they are, categories go out as repeated keys": async () => {
    respond = () => ok(payload());
    const result = await incomesApi.list({ categories: [1, 3] });
    const { url, config } = calls.at(-1);
    assert.equal(url, "/Incomes");
    const uri = req("axios").getUri({ url, ...config });
    assert.equal(uri, "/Incomes?categories=1&categories=3");
    assert.equal(result.totalNetProfit, 4749.5);
    assert.equal(result.rows[0].note, "Sales");
  },
  "null rows are tolerated": async () => {
    respond = () => ok(payload({ items: { items: null } }));
    assert.deepEqual((await incomesApi.list({})).rows, []);
  },
  "a missing total or success:false is an error, never a zero": async () => {
    respond = () => ok(payload({ totalNetProfit: undefined }));
    await assert.rejects(incomesApi.list({}));
    respond = () => ({ data: { success: false, message: "x", data: null, errors: ["x"] } });
    await assert.rejects(incomesApi.list({}));
  },
  "category names follow the backend docs": () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5].map((id) => view.incomeCategoryKey(id)),
      ["sales", "subscriptions", "services", "other", null],
    );
  },
  "URL state: invalid values fall back, every category = no filter": () => {
    const bad = new URLSearchParams("from=2026-99-01&to=x&type=9,abc");
    assert.deepEqual(view.readRevenuesState(bad), state());
    assert.deepEqual(view.readRevenuesState(new URLSearchParams("type=1,2,3,4")), state());
    assert.deepEqual(
      view.readRevenuesState(new URLSearchParams("type=3,1")),
      state({ categories: [1, 3] }),
    );
    const next = view.writeRevenuesState(new URLSearchParams("type=1"), { categories: [] });
    assert.equal(next.toString(), "");
  },
  "presets, including last month across a year boundary": () => {
    assert.deepEqual(view.periodRange("lastMonth", now), { from: "2025-12-01", to: "2025-12-31" });
    assert.deepEqual(view.periodRange("thisMonth", now), { from: "2026-01-01", to: "2026-01-15" });
    assert.deepEqual(view.periodRange("thisYear", new Date(2026, 5, 3)), {
      from: "2026-01-01",
      to: "2026-06-03",
    });
    const june = new Date(2026, 5, 15);
    for (const period of ["all", "today", "thisMonth", "lastMonth", "thisYear"])
      assert.equal(view.activePeriod(view.periodRange(period, june), null, june), period);
    assert.equal(view.activePeriod({ from: "2026-01-03", to: null }, null, now), "custom");
  },
  "the clicked period stays highlighted when two presets cover the same days": () => {
    const january = view.periodRange("thisYear", now);
    assert.equal(view.activePeriod(january, "thisYear", now), "thisYear");
    assert.equal(view.activePeriod(january, null, now), "thisMonth");
    assert.equal(view.activePeriod({ from: null, to: null }, "thisYear", now), "all");
    assert.equal(view.activePeriod({ from: null, to: null }, "custom", now), "custom");
  },
  "reversed period is invalid": () => {
    assert.equal(view.isRevenuesPeriodValid({ from: "2026-02-01", to: "2026-01-01" }), false);
  },
  "a requested bound the server does not echo is unconfirmed": () => {
    const asked = { from: "2026-12-01", to: "2026-12-22" };
    assert.equal(view.isPeriodUnconfirmed(asked, { from: null, to: null }), true);
    assert.equal(view.isPeriodUnconfirmed(asked, { from: "a", to: "b" }), false);
    assert.equal(view.isPeriodUnconfirmed(state(), { from: null, to: null }), false);
  },
  "the page is live and the invented endpoint is gone": () => {
    const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
    assert.match(read("src/modules/admin/config/featureCapabilities.ts"), /revenues: "LIVE"/);
    for (const file of [
      "src/modules/admin/api/adminApi.ts",
      "src/shared/mocks/handlers/admin.handlers.ts",
    ])
      assert.doesNotMatch(read(file), /admin\/revenues/);
  },
};

(async () => {
  let failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`  FAIL: ${name}\n${error.stack}`);
    }
  }
  console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
})();
