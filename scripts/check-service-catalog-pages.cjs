/**
 * @file check-service-catalog-pages.cjs
 * @description Offline regression check: the dealer and scrap service pickers
 * receive the whole catalogue, not only its first 100 names. No network.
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
let pages;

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
      const get = async (_url, { params }) => {
        pages.push(params.PageNumber);
        return { data: { success: true, data: respond(params) } };
      };
      return { apiClient: { get } };
    }
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { providerServicesApi } = load("src/shared/provider-services/api/providerServicesApi.ts");
const catalogue = (count) => Array.from({ length: count }, (_, index) => ({ id: count - index }));
const paged =
  (items) =>
  ({ PageNumber, PageSize }) => ({
    items: items.slice((PageNumber - 1) * PageSize, PageNumber * PageSize),
    pageNumber: PageNumber,
    pageSize: PageSize,
    totalCount: items.length,
    totalPages: Math.ceil(items.length / PageSize),
  });
const ids = async () => (await providerServicesApi.getCatalog()).items.map((item) => item.id);

const checks = {
  "109 services arrive complete and in server order": async () => {
    respond = paged(catalogue(109));
    assert.deepEqual(
      await ids(),
      catalogue(109).map((item) => item.id),
    );
    assert.deepEqual(pages, [1, 2]);
  },
  "one page needs one request": async () => {
    respond = paged(catalogue(100));
    assert.equal((await ids()).length, 100);
    assert.deepEqual(pages, [1]);
  },
  "a service seen on two pages is listed once": async () => {
    const source = paged(catalogue(109));
    respond = (params) => {
      const page = source(params);
      return params.PageNumber === 2 ? { ...page, items: [{ id: 10 }, ...page.items] } : page;
    };
    assert.equal((await ids()).length, 109);
  },
  "an empty catalogue (null, [] or a bare list) is not an error": async () => {
    for (const data of [null, [], paged([])({ PageNumber: 1, PageSize: 100 })]) {
      respond = () => data;
      assert.deepEqual(await ids(), []);
    }
    respond = () => catalogue(3);
    assert.deepEqual(await ids(), [3, 2, 1]);
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    pages = [];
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
