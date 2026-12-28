/**
 * @file check-lists-over-100.cjs
 * @description Offline regression check: lists that are filtered or looked up in
 * the browser hold every row, not only the first 100 the API returns per page
 * (scrap requests, scrap offers, parent categories, cities). No network.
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
let requests;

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
      const get = async (url, { params }) => {
        requests.push({ url, page: params.PageNumber, size: params.PageSize });
        return { status: 200, data: { success: true, data: respond(params) } };
      };
      return { apiClient: { get } };
    }
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith("@modules/")) return load(`src/modules/${name.slice(9)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const rows = (count) =>
  Array.from({ length: count }, (_, index) => ({
    id: count - index,
    orderId: count - index,
    name: `row ${count - index}`,
  }));
const paged =
  (items) =>
  ({ PageNumber, PageSize }) => ({
    items: items.slice((PageNumber - 1) * PageSize, PageNumber * PageSize),
    pageNumber: PageNumber,
    pageSize: PageSize,
    totalCount: items.length,
    totalPages: Math.ceil(items.length / PageSize),
  });
const ids = (items) => items.map((item) => Number(item.id));

const { salvageOrdersApi } = load("src/modules/scrap/api/salvageOrdersApi.ts");
const { requestQuotationsApi } = load("src/modules/scrap/api/requestQuotationsApi.ts");
const { categoriesApi } = load("src/modules/services/api/categoriesApi.ts");
const { roadsApi } = load("src/modules/admin/api/roadsApi.ts");

const lists = {
  "scrap requests": async () => (await salvageOrdersApi.listAll()).items,
  "scrap offers": async () => (await requestQuotationsApi.listAll()).items,
  "parent categories": async () => (await categoriesApi.listAll()).items,
  cities: async () => roadsApi.getCities({ pageSize: 100 }),
};

const checks = {};
for (const [name, read] of Object.entries(lists)) {
  checks[`${name}: 650 rows arrive complete and in server order`] = async () => {
    respond = paged(rows(650));
    assert.deepEqual(ids(await read()), ids(rows(650)));
    assert.deepEqual(
      requests.map((request) => request.page),
      [1, 2, 3, 4, 5, 6, 7],
    );
    assert.ok(requests.every((request) => request.size === 100));
  };
  checks[`${name}: 100 rows need one request`] = async () => {
    respond = paged(rows(100));
    assert.equal((await read()).length, 100);
    assert.equal(requests.length, 1);
  };
  checks[`${name}: an empty list is not an error`] = async () => {
    respond = paged([]);
    assert.deepEqual(await read(), []);
  };
}
checks["a row seen on two pages is listed once"] = async () => {
  const source = paged(rows(150));
  respond = (params) => {
    const page = source(params);
    return params.PageNumber === 2 ? { ...page, items: [{ id: 51 }, ...page.items] } : page;
  };
  assert.equal((await lists["scrap requests"]()).length, 150);
};
checks["a failed page fails the list instead of hiding rows"] = async () => {
  const source = paged(rows(150));
  respond = (params) => {
    if (params.PageNumber === 2) throw new Error("page 2 failed");
    return source(params);
  };
  await assert.rejects(lists["scrap offers"](), /page 2 failed/);
};
checks["cities: an explicit page is read alone"] = async () => {
  respond = paged(rows(250));
  assert.equal((await roadsApi.getCities({ pageNumber: 2, pageSize: 50 })).length, 50);
  assert.deepEqual(requests, [{ url: "/Cities", page: 2, size: 50 }]);
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    requests = [];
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
