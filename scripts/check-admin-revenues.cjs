/**
 * @file check-admin-revenues.cjs
 * @description Offline regression checks for the admin Revenues page
 * (`GET /api/Incomes`). Transpiles the real TS modules in memory, stubs
 * transport, no network. Covers: wire params, envelope validation, URL state,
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
  items: {
    items: [{ id: 7, note: " Order 7 ", amount: 100, discount: 10, netProfit: 90 }],
    pageNumber: 1,
    pageSize: 10,
    totalCount: 31,
    totalPages: 4,
  },
  totalAmount: 5000,
  totalDiscount: 250.5,
  totalNetProfit: 4749.5,
  ...over,
});
const ok = (data) => ({ data: { success: true, message: "", data, errors: null } });
const state = (over = {}) => ({ from: null, to: null, page: 1, pageSize: 10, ...over });
const now = new Date(2026, 0, 15, 12);

const tests = {
  "no period: no date keys are sent": () => {
    const sent = incomesQueryParams(view.toIncomesParams(state({ page: 2, pageSize: 25 })));
    assert.equal(sent.PageNumber, 2);
    assert.equal(sent.PageSize, 25);
    for (const key of ["DateFilterBy", "FromDate", "ToDate"]) assert.equal(sent[key], undefined);
  },
  "period bounds are whole local days sent as UTC instants": () => {
    const sent = incomesQueryParams(
      view.toIncomesParams(state({ from: "2026-12-01", to: "2026-12-22" })),
    );
    assert.equal(sent.DateFilterBy, "createdAt");
    assert.equal(sent.FromDate, "2026-11-30T21:00:00.000Z");
    assert.equal(sent.ToDate, "2026-12-22T20:59:59.999Z");
  },
  "server totals are kept as they are, not summed from the page": async () => {
    respond = () => ok(payload());
    const result = await incomesApi.list({ pageNumber: 1, pageSize: 10 });
    assert.equal(calls.at(-1).url, "/Incomes");
    assert.equal(result.totalNetProfit, 4749.5);
    assert.equal(result.page.totalCount, 31);
    assert.equal(result.page.items[0].note, "Order 7");
  },
  "null items and blank notes are tolerated": async () => {
    respond = () => ok(payload({ items: { ...payload().items, items: null } }));
    assert.deepEqual((await incomesApi.list({ pageNumber: 1, pageSize: 10 })).page.items, []);
    const row = { id: 1, note: "  ", amount: 1, discount: 0, netProfit: 1 };
    respond = () => ok(payload({ items: { ...payload().items, items: [row] } }));
    assert.equal((await incomesApi.list({ pageNumber: 1, pageSize: 10 })).page.items[0].note, null);
  },
  "a missing total or success:false is an error, never a zero": async () => {
    respond = () => ok(payload({ totalNetProfit: undefined }));
    await assert.rejects(incomesApi.list({ pageNumber: 1, pageSize: 10 }));
    respond = () => ({ data: { success: false, message: "x", data: null, errors: ["x"] } });
    await assert.rejects(incomesApi.list({ pageNumber: 1, pageSize: 10 }));
  },
  "URL state: invalid values fall back, defaults are dropped": () => {
    const bad = new URLSearchParams("from=2026-99-01&to=x&page=-1&size=7");
    assert.deepEqual(view.readRevenuesState(bad), state());
    const next = view.writeRevenuesState(new URLSearchParams("page=3&size=25"), { pageSize: 10 });
    assert.equal(next.toString(), "");
  },
  "a new period returns to page 1": () => {
    const next = view.writeRevenuesState(new URLSearchParams("page=3"), {
      from: "2026-12-01",
      to: null,
    });
    assert.equal(next.toString(), "from=2026-12-01");
  },
  "presets, including last month across a year boundary": () => {
    assert.deepEqual(view.periodRange("lastMonth", now), { from: "2025-12-01", to: "2025-12-31" });
    assert.deepEqual(view.periodRange("thisMonth", now), { from: "2026-01-01", to: "2026-01-15" });
    for (const period of ["all", "thisMonth", "lastMonth"])
      assert.equal(view.periodOf(view.periodRange(period, now), now), period);
    assert.equal(view.periodOf({ from: "2026-01-03", to: null }, now), "custom");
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
