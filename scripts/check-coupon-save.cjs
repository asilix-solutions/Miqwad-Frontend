/**
 * @file check-coupon-save.cjs
 * @description Offline regression checks for the admin coupon write bodies: the
 * backend requires `code` on PUT as well as POST, and rejects unknown fields.
 * Transpiles the real TS modules in memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
let calls;

const reply = (method) => async (url, body) => {
  calls.push({ method, url, body });
  return { status: 200, data: { success: true, message: null, data: null, errors: null } };
};
const apiClient = { post: reply("POST"), put: reply("PUT") };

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

const { couponsApi } = load("src/modules/coupons/api/couponsApi.ts");
const body = {
  code: "EID10",
  discountPercentage: 10,
  minimumOrderAmount: null,
  usageLimit: 5,
  startDate: "2026-12-28T00:00:00.000Z",
  endDate: null,
};

const checks = {
  "edit sends the coupon code with the edited fields": async () => {
    await couponsApi.update(7, body);
    assert.deepEqual(calls, [{ method: "PUT", url: "/Coupons/7", body }]);
  },
  "create sends the same fields": async () => {
    await couponsApi.create(body);
    assert.deepEqual(calls, [{ method: "POST", url: "/Coupons", body }]);
  },
  "server-managed fields never reach the body": async () => {
    await couponsApi.update(7, { ...body, id: 7, usedCount: 3, isActive: true, createdAt: "x" });
    assert.deepEqual(calls[0].body, body);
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
      console.error(`FAIL ${name}\n`, error);
    }
  }
  console.log(`${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
