/**
 * @file check-subscriptions.cjs
 * @description Offline checks for the admin subscription writes: a plan body
 * carries `durationInDays` (the backend refuses the old `billingCycle`), a grant
 * covers exactly the plan's length, and the subscriber picker reads every page.
 * Transpiles the real TS modules in memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
let calls = [];
let users = [];

const ok = (data) => ({ status: 200, data: { success: true, message: null, data } });
const write = (method) => async (url, body) => {
  calls.push({ method, url, body });
  return ok({ createdAt: "2026-12-31T00:00:00", updatedAt: null });
};
const get = async (url, { params }) => {
  calls.push({ method: "GET", url, params });
  const start = (params.PageNumber - 1) * params.PageSize;
  return ok({
    items: users.slice(start, start + params.PageSize),
    pageNumber: params.PageNumber,
    pageSize: params.PageSize,
    totalCount: users.length,
    totalPages: Math.ceil(users.length / params.PageSize),
  });
};
const apiClient = { get, post: write("POST"), put: write("PUT") };

function load(file) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.resolve(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name === "@shared/lib/axios") return { apiClient };
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { subscriptionsApi } = load("src/modules/subscriptions/api/subscriptionsApi.ts");
const { subscriptionPlanSchema } = load(
  "src/modules/subscriptions/schemas/subscriptionPlan.schema.ts",
);
const { offeredPlans, subscriptionPeriod } = load(
  "src/modules/subscriptions/lib/subscriptionPlans.ts",
);
const plan = { name: "خطة إضافية", description: "مزايا", price: 450, durationInDays: 365 };

const checks = {
  "the form accepts a plan and keeps durationInDays": () =>
    assert.deepEqual(subscriptionPlanSchema.parse(plan), plan),
  "the form refuses a missing, zero or fractional duration and a missing price": () => {
    for (const bad of [
      { durationInDays: undefined },
      { durationInDays: 0 },
      { durationInDays: 1.5 },
      { price: undefined },
    ])
      assert.equal(subscriptionPlanSchema.safeParse({ ...plan, ...bad }).success, false);
  },
  "create and update send the same body": async () => {
    await subscriptionsApi.createPlan(plan);
    await subscriptionsApi.updatePlan(7, plan);
    assert.deepEqual(calls, [
      { method: "POST", url: "/SubscriptionPlans", body: plan },
      { method: "PUT", url: "/SubscriptionPlans/7", body: plan },
    ]);
  },
  "a granted period is exactly the plan's length": () => {
    const period = subscriptionPeriod("2026-12-31", 30);
    assert.equal(Date.parse(period.endDate) - Date.parse(period.startDate), 30 * 86400000);
    assert.equal(subscriptionPeriod("", 30), null);
    assert.equal(subscriptionPeriod("2026-12-31", 0), null);
  },
  "inactive and 0-day plans are not offered, shortest first": () =>
    assert.deepEqual(
      offeredPlans([
        { id: 1, isActive: true, durationInDays: 365 },
        { id: 2, isActive: false, durationInDays: 30 },
        { id: 3, isActive: true, durationInDays: 0 },
        { id: 4, isActive: true, durationInDays: 30 },
      ]).map((item) => item.id),
      [4, 1],
    ),
  "the picker reads every page of workshops and scrap accounts": async () => {
    users = Array.from({ length: 250 }, (_, id) => ({ id }));
    assert.equal((await subscriptionsApi.listSubscribers()).length, 250);
    assert.equal(calls.length, 3);
    assert.equal(calls[0].params.FilterBy, "roleId");
    assert.equal(calls[0].params.FilterValue, "3,4");
  },
};

(async () => {
  let failed = 0;
  for (const [name, check] of Object.entries(checks)) {
    calls = [];
    try {
      await check();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n${error.stack}`);
    }
  }
  process.exit(failed ? 1 : 0);
})();
