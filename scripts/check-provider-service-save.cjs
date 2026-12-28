/**
 * @file check-provider-service-save.cjs
 * @description Offline regression checks for saving a dealer product / scrap
 * part: failure reasons reach the user, and an emptied fitment list (which the
 * backend would silently keep) is never reported as saved.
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
let respond;
let sent;
let sentConfig;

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
      const write = async (_url, form, config) => {
        sent = form;
        sentConfig = config;
        return { data: respond };
      };
      return { apiClient: { put: write, post: write } };
    }
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const base = "src/shared/provider-services";
const { AppError } = load("src/shared/types/api.ts");
const { resolveProviderServiceSaveError: resolve } = load(`${base}/lib/saveError.ts`);
const { findUnsavableClears, restoreCleared, toFitmentIds } = load(
  `${base}/lib/fitmentClearing.ts`,
);
const { fitWithin } = load(`${base}/lib/shrinkImage.ts`);
const { providerServicesApi } = load(`${base}/api/providerServicesApi.ts`);
const { providerServiceSchema } = load(`${base}/schemas/providerServiceSchema.ts`);

const stored = {
  brands: [{ id: 1, name: "Toyota" }],
  models: [{ id: 11, name: "Camry", brandId: 1 }],
  years: [2020, 2021],
};
const same = toFitmentIds(stored);
const key = (name) => `providerService.saveError.${name}`;

const checks = {
  "backend reason is shown as is (409)": () =>
    assert.deepEqual(resolve(new AppError("الخدمة مضافة مسبقًا", "X", 409)).messages, [
      "الخدمة مضافة مسبقًا",
    ]),
  "errors[] replaces the general 400 message": () =>
    assert.deepEqual(
      resolve(new AppError("Invalid data.", "X", 400, undefined, ["A", "B", "A"])).messages,
      ["A", "B"],
    ),
  "empty body falls back per status, never axios text": () => {
    for (const [status, name] of [
      [400, "invalid"],
      [403, "forbidden"],
      [404, "notFound"],
      [409, "conflict"],
      [415, "generic"],
    ]) {
      const result = resolve(
        new AppError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", status),
      );
      assert.deepEqual([result.messages, result.fallbackKey], [[], key(name)]);
      assert.equal(result.titleKey, key("title"));
    }
  },
  "no response and 5xx are 'not confirmed', with no server text": () => {
    const timeout = resolve(new AppError("timeout of 20000ms exceeded", "ECONNABORTED"));
    assert.deepEqual(
      [timeout.titleKey, timeout.fallbackKey],
      [key("unconfirmedTitle"), key("unconfirmed")],
    );
    const server = resolve(new AppError("NullReferenceException at …", "X", 500));
    assert.deepEqual([server.messages, server.fallbackKey], [[], key("server")]);
    assert.equal(server.titleKey, key("unconfirmedTitle"));
  },
  "success:false in a 2xx is a definite rejection with its reason": async () => {
    respond = { success: false, message: "سبب الرفض", data: null, errors: null };
    const error = await providerServicesApi
      .update(5, { quantity: 1, price: 10 })
      .catch((caught) => caught);
    const result = resolve(error);
    assert.deepEqual([result.titleKey, result.messages], [key("title"), ["سبب الرفض"]]);
  },
  "unchanged or replaced fitment is allowed": () => {
    assert.deepEqual(findUnsavableClears(stored, same), []);
    assert.deepEqual(
      findUnsavableClears(stored, { brandIds: [2], modelIds: [21], years: [2024] }),
      [],
    );
  },
  "nothing stored: empty lists are fine, and so is create": () => {
    const empty = { brandIds: [], modelIds: [], years: [] };
    assert.deepEqual(findUnsavableClears({ brands: [], models: [], years: [] }, empty), []);
    assert.deepEqual(findUnsavableClears(undefined, empty), []);
  },
  "each emptied list is caught": () => {
    assert.deepEqual(findUnsavableClears(stored, { ...same, years: [] }), ["years"]);
    assert.deepEqual(findUnsavableClears(stored, { ...same, modelIds: [] }), ["models"]);
    assert.deepEqual(findUnsavableClears(stored, { brandIds: [], modelIds: [], years: [] }), [
      "brands",
      "years",
    ]);
  },
  "switching brand with no model is caught (old models would be kept)": () =>
    assert.deepEqual(findUnsavableClears(stored, { ...same, brandIds: [2], modelIds: [] }), [
      "models",
    ]),
  "restore brings back only what was cleared": () => {
    const next = { brandIds: [2], modelIds: [21], years: [] };
    assert.deepEqual(restoreCleared(stored, next, ["years"]), { ...next, years: [2020, 2021] });
    assert.deepEqual(
      restoreCleared(stored, { brandIds: [2], modelIds: [], years: [2024] }, ["models"]),
      { brandIds: [1], modelIds: [11], years: [2024] },
    );
  },
  "PUT repeats list keys and omits empty lists": async () => {
    respond = { success: true, message: "", data: {}, errors: null };
    await providerServicesApi.update(5, { quantity: 1, price: 10, brandIds: [1, 2], years: [] });
    assert.deepEqual(sent.getAll("BrandIds"), ["1", "2"]);
    assert.equal(sent.has("Years"), false);
  },
  "saves outlive the 20 s default and report upload progress only with images": async () => {
    respond = { success: true, message: "", data: {}, errors: null };
    const seen = [];
    const image = new File(["x"], "a.png", { type: "image/png" });
    const input = { serviceId: 1, quantity: 1, price: 10 };
    await providerServicesApi.create({ ...input, files: [image] }, (p) => seen.push(p));
    assert.ok(sentConfig.timeout >= 120_000);
    sentConfig.onUploadProgress({ loaded: 1, total: 3 });
    sentConfig.onUploadProgress({ loaded: 3, total: 3 });
    assert.deepEqual(seen, [33, 100]);
    assert.equal(sent.get("Files").name, "a.png");
    await providerServicesApi.update(5, input, (p) => seen.push(p));
    assert.ok(sentConfig.timeout >= 120_000);
    assert.equal(sentConfig.onUploadProgress, undefined);
  },
  "photos are scaled down, never up": () => {
    assert.deepEqual(fitWithin(4000, 3000), { width: 1600, height: 1200 });
    assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
  },
  "compatibility text follows the backend limit (500)": () => {
    const values = (length) => ({
      serviceId: "1",
      quantity: 1,
      price: 1,
      isCompatibleWith: "x".repeat(length),
    });
    assert.equal(providerServiceSchema.safeParse(values(500)).success, true);
    assert.equal(providerServiceSchema.safeParse(values(501)).success, false);
  },
  "both forms show the reason instead of a generic toast": () => {
    for (const file of [
      "src/modules/dealer/components/ProductFormDialog.tsx",
      "src/modules/scrap/components/PartFormDialog.tsx",
    ]) {
      const source = fs.readFileSync(path.join(root, file), "utf8");
      assert.match(source, /resolveProviderServiceSaveError\(error\)/);
      assert.doesNotMatch(source, /common\.saveFailed/);
    }
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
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
