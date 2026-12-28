/**
 * @file check-admin-service-save.cjs
 * @description Offline regression checks for adding and editing a catalogue
 * service in admin «التصنيفات والخدمات»: a new service carries its required
 * type, and an edit never drops the categories, parent or type it did not touch.
 * Transpiles the real TS modules in memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
let stored;
let readError;
let calls;

const envelope = (data) => ({ status: 200, data: { success: true, message: "", data } });
const apiClient = {
  get: async (url) => {
    calls.push({ method: "GET", url });
    if (readError) throw readError;
    return envelope(stored);
  },
  post: async (url, body) => {
    calls.push({ method: "POST", url, body });
    // Backend v2.0.2: one service per name, returned as a list.
    const { serviceNames, ...rest } = body;
    return envelope(serviceNames.map((name, index) => ({ id: index + 1, name, ...rest })));
  },
  put: async (url, body) => {
    calls.push({ method: "PUT", url, body });
    return envelope({ id: 1, ...body });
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
    if (name === "@shared/lib/utils") return { sleep: async () => {} };
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith("@modules/")) return load(`src/modules/${name.slice(9)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { AppError } = load("src/shared/types/api.ts");
const { serviceApi, SERVICE_UPDATE_NOT_SENT } = load("src/modules/services/api/serviceApi.ts");
const { serviceEntitySchema } = load("src/modules/services/schemas/serviceEntity.schema.ts");
const { resolveServiceSaveError } = load("src/modules/services/lib/serviceSaveError.ts");

const puts = () => calls.filter((call) => call.method === "PUT");

const checks = {
  "add sends type General (7)": async () => {
    const created = await serviceApi.create({ name: "فلتر", parentServiceId: null });
    assert.deepEqual(calls[0].body, { serviceNames: ["فلتر"], type: 7, parentServiceId: null });
    assert.equal(created.id, 1);
    assert.equal(created.name, "فلتر");
  },
  "rename resends the stored categories, parent and type": async () => {
    await serviceApi.update(5, { name: "جديد", parentServiceId: 3 });
    assert.deepEqual(puts()[0].body, {
      name: "جديد",
      type: 2,
      parentServiceId: 3,
      categoryIds: [11, 12],
    });
  },
  "categories come from the server at save time, not from the cached tree": async () => {
    await serviceApi.update(5, { name: "جديد" });
    assert.deepEqual(
      calls.map((call) => call.method),
      ["GET", "PUT"],
    );
  },
  "clearing the parent sends null and keeps categories": async () => {
    await serviceApi.update(5, { name: "قديم", parentServiceId: null });
    assert.equal(puts()[0].body.parentServiceId, null);
    assert.deepEqual(puts()[0].body.categoryIds, [11, 12]);
  },
  "no PUT when the service cannot be read, and the user is told it was not saved": async () => {
    readError = new AppError("Network Error", "ERR_NETWORK");
    const error = await serviceApi.update(5, { name: "x" }).catch((e) => e);
    assert.equal(error.code, SERVICE_UPDATE_NOT_SENT);
    assert.equal(puts().length, 0);
    assert.equal(resolveServiceSaveError(error).titleKey, "providerService.saveError.title");
  },
  "a deleted service keeps the backend's 404 reason": async () => {
    readError = new AppError("الخدمة غير موجودة", "X", 404);
    const error = await serviceApi.update(5, { name: "x" }).catch((e) => e);
    assert.deepEqual(resolveServiceSaveError(error).messages, ["الخدمة غير موجودة"]);
    assert.equal(puts().length, 0);
  },
  "no PUT when the stored categories are unknown": async () => {
    delete stored.categories;
    const error = await serviceApi.update(5, { name: "x" }).catch((e) => e);
    assert.equal(error.code, SERVICE_UPDATE_NOT_SENT);
    assert.equal(puts().length, 0);
  },
  "duplicate name (409) without a backend message has its own text": () => {
    const resolved = resolveServiceSaveError(
      new AppError("Request failed with status code 409", "X", 409),
    );
    assert.deepEqual(resolved.messages, []);
    assert.equal(resolved.fallbackKey, "superAdmin.taxonomy.servicesTab.form.nameTaken");
  },
  "name is trimmed, required and at most 150 characters": () => {
    const parse = (name) => serviceEntitySchema.safeParse({ name, parentServiceId: null });
    assert.equal(parse("  فلتر ").data.name, "فلتر");
    assert.equal(parse("   ").success, false);
    assert.equal(parse("a".repeat(150)).success, true);
    assert.equal(parse("a".repeat(151)).success, false);
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    calls = [];
    readError = undefined;
    stored = {
      id: 5,
      name: "قديم",
      type: 2,
      parentServiceId: 3,
      categories: [{ id: 11 }, { id: 12 }],
    };
    try {
      await run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n     ${error.message}`);
    }
  }
  console.log(`${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`);
  process.exit(failed ? 1 : 0);
})();
