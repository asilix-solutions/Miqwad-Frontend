/**
 * @file check-order-status-filter.cjs
 * @description Offline regression checks for the order status filters (admin and
 * dealer): the status goes to the server as `Statuses`, the per-status counts
 * come from `totalCount`, and a `ToDate` day covers the whole day. Transpiles the
 * real TS modules in memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
const totals = { 1: 41, 2: 12, 3: 3, 4: 150, 5: 0 };
let calls;

const apiClient = {
  defaults: {},
  get: async (url, config) => {
    calls.push({ url, params: JSON.parse(JSON.stringify(config.params)) });
    const totalCount = totals[config.params.Statuses] ?? 206;
    return {
      status: 200,
      data: {
        success: true,
        data: { items: [], pageNumber: 1, pageSize: 1, totalCount, totalPages: totalCount },
      },
    };
  },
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
    if (name === "@shared/lib/axios") return { apiClient };
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith("@modules/")) return load(`src/modules/${name.slice(9)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { fetchOrderStatusCounts } = load("src/modules/orders/lib/orderStatusCounts.ts");
const { dealerApi } = load("src/modules/dealer/api/dealerApi.ts");
const { adaptRawOrder, dealerStatusToNumber } = load("src/modules/dealer/lib/orderAdapter.ts");
const { dayBoundary } = load("src/shared/lib/dayBoundary.ts");

const checks = {
  "counts cover every order of a status and keep the other filters": async () => {
    const counts = await fetchOrderStatusCounts({
      orderType: 1,
      filterBy: "trackNumber",
      filterValue: "A",
    });
    assert.deepEqual(counts, { InWaiting: 41, Ready: 12, Shipped: 3, Received: 150, Canceled: 0 });
    assert.deepEqual(calls.map((call) => call.params.Statuses).sort(), [1, 2, 3, 4, 5]);
    for (const { url, params } of calls) {
      assert.equal(url, "/Orders");
      assert.equal(params.PageSize, 1);
      assert.equal(params.OrderType, 1);
      assert.equal(params.FilterValue, "A");
    }
  },
  "dealer tabs send the status, and «all» omits it": async () => {
    await dealerApi.getOrders({
      pageNumber: 1,
      pageSize: 20,
      status: dealerStatusToNumber("shipped"),
    });
    await dealerApi.getOrders({ pageNumber: 1, pageSize: 20 });
    assert.equal(calls[0].params.Statuses, 3);
    assert.equal("Statuses" in calls[1].params, false);
  },
  "each dealer tab asks for the status its orders are shown with": async () => {
    for (const status of ["new", "preparing", "shipped", "delivered", "cancelled"])
      assert.equal(adaptRawOrder({ id: 1, status: dealerStatusToNumber(status) }).status, status);
  },
  "a day range covers the whole last day": async () => {
    const from = new Date(dayBoundary("2026-12-28", "start"));
    const to = new Date(dayBoundary("2026-12-28", "end"));
    assert.equal(to - from, 24 * 60 * 60 * 1000 - 1);
    assert.equal(from.getHours(), 0);
    assert.match(dayBoundary("2026-12-28", "end"), /Z$/);
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    calls = [];
    try {
      await run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n     ${error.message}`);
    }
  }
  console.log(`\n${Object.keys(checks).length - failed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
