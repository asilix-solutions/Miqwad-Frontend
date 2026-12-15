/**
 * @file check-admin-warehouse.cjs
 * @description Offline regression checks for the admin Warehouse page
 * (`/api/warehouse`). Transpiles the real TS modules in memory, stubs
 * transport, no network. Covers: only set filters reach the server, search
 * cap, envelope/enum validation, URL state <-> view (page resets, defaults
 * dropped, threshold clamp), status mapping/shares and ar/en parity.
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

function record(method, url, a, b) {
  const config = method === "POST" ? b : a;
  const body = method === "POST" ? a : undefined;
  calls.push({ method, url, config: config ?? {}, body });
  return Promise.resolve(respond(method, url, config ?? {}, body));
}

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
          get: (url, config) => record("GET", url, config),
          post: (url, body, config) => record("POST", url, body, config),
          delete: (url, config) => record("DELETE", url, config),
        },
      };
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

const { warehouseApi, warehouseStockParams } = load("src/modules/warehouse/api/warehouseApi.ts");
const view = load("src/modules/warehouse/lib/warehouseView.ts");
const { warehouseAr, warehouseEn } = load("src/modules/warehouse/i18n.ts");

const ok = (data) => ({ status: 200, data: { success: true, message: "", data, errors: null } });
const stockRow = {
  providerServiceId: 81,
  serviceId: 12,
  serviceName: "Brake pads",
  dealerId: 10,
  dealerName: "Alpha Parts",
  quantity: 3,
  price: 50,
  stockValue: 150,
  stockStatus: 2,
  isActive: true,
  createdAt: "2026-11-02T10:00:00Z",
  updatedAt: null,
  currency: "SAR",
};
const page = (items) => ({ items, pageNumber: 1, pageSize: 10, totalCount: 42, totalPages: 5 });

let passed = 0;
let failed = 0;
async function test(name, fn) {
  calls.length = 0;
  try {
    await fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (error) {
    console.error(`  FAIL: ${name}`);
    console.error(error);
    failed++;
  }
}

function keys(object, prefix = "") {
  return Object.entries(object).flatMap(([key, value]) =>
    value && typeof value === "object" ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

(async () => {
  console.log("Admin warehouse offline checks");

  await test("stock sends only the filters that are set", async () => {
    respond = () => ok(page([stockRow]));
    await warehouseApi.stock({ pageNumber: 1, pageSize: 10 });
    assert.equal(calls[0].url, "/warehouse/stock");
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].config.params)), {
      pageNumber: 1,
      pageSize: 10,
    });
    assert.equal(
      warehouseStockParams({ search: "x".repeat(150), pageNumber: 1, pageSize: 10 }).search.length,
      100,
    );
    assert.equal(
      warehouseStockParams({ search: "   ", pageNumber: 1, pageSize: 10 }).search,
      undefined,
    );
  });

  await test("stock rows validate; null currency falls back to SAR", async () => {
    respond = () => ok(page([{ ...stockRow, currency: null }]));
    const result = await warehouseApi.stock({ pageNumber: 1, pageSize: 10 });
    assert.equal(result.items[0].currency, "SAR");
    assert.equal(result.items[0].updatedAt, null);
  });

  await test("an unknown stockStatus is rejected as a contract error", async () => {
    respond = () => ok(page([{ ...stockRow, stockStatus: 4 }]));
    await assert.rejects(() => warehouseApi.stock({ pageNumber: 1, pageSize: 10 }));
  });

  await test("summary and dealers hit the right paths with the threshold", async () => {
    respond = (_m, url) =>
      url.endsWith("summary")
        ? ok({
            dealers: 1,
            items: 2,
            totalQuantity: 3,
            stockValue: 4,
            inStockItems: 1,
            lowStockItems: 1,
            outOfStockItems: 0,
            lowStockThreshold: 7,
            currency: "SAR",
          })
        : ok(page([]));
    await warehouseApi.summary({ dealerId: 10, lowStockThreshold: 7 });
    await warehouseApi.dealers({
      search: " ab ",
      lowStockThreshold: 7,
      pageNumber: 2,
      pageSize: 25,
    });
    assert.equal(calls[0].url, "/warehouse/summary");
    assert.deepEqual(calls[0].config.params, { dealerId: 10, lowStockThreshold: 7 });
    assert.equal(calls[1].url, "/warehouse/dealers");
    assert.deepEqual(calls[1].config.params, {
      search: "ab",
      lowStockThreshold: 7,
      pageNumber: 2,
      pageSize: 25,
    });
  });

  await test("URL state: defaults, invalid values and round trip", () => {
    const empty = view.readWarehouseState(new URLSearchParams(""));
    assert.equal(empty.tab, "stock");
    assert.equal(empty.threshold, 5);
    assert.equal(empty.pageSize, 10);
    const bad = view.readWarehouseState(
      new URLSearchParams("tab=x&low=-1&stock=zzz&size=7&dealer=abc"),
    );
    assert.equal(bad.tab, "stock");
    assert.equal(bad.threshold, 5);
    assert.equal(bad.status, null);
    assert.equal(bad.pageSize, 10);
    assert.equal(bad.dealerId, null);
    assert.equal(view.readWarehouseState(new URLSearchParams("low=99999999")).threshold, 1000000);
    const s = view.readWarehouseState(
      new URLSearchParams("tab=dealers&low=0&stock=out&active=inactive&dealer=10"),
    );
    assert.equal(s.tab, "dealers");
    assert.equal(s.threshold, 0);
    assert.equal(s.status, "outOfStock");
    assert.deepEqual(view.toStockParams(s), {
      search: undefined,
      dealerId: 10,
      isActive: false,
      stockStatus: 3,
      lowStockThreshold: 0,
      pageNumber: 1,
      pageSize: 10,
    });
    assert.deepEqual(view.toSummaryParams(s), { dealerId: 10, lowStockThreshold: 0 });
  });

  await test("filter changes reset the right page; defaults leave the URL", () => {
    const start = new URLSearchParams("page=3&dpage=2&size=25");
    const a = view.writeWarehouseState(start, { status: "lowStock" });
    assert.equal(a.get("page"), null);
    assert.equal(a.get("dpage"), "2");
    assert.equal(a.get("stock"), "low");
    const b = view.writeWarehouseState(start, { dealerSearch: "x" });
    assert.equal(b.get("page"), "3");
    assert.equal(b.get("dpage"), null);
    const c = view.writeWarehouseState(start, { threshold: 5 });
    assert.equal(c.get("low"), null);
    assert.equal(c.get("page"), null);
    assert.equal(c.get("dpage"), null);
    const d = view.writeWarehouseState(new URLSearchParams(), {
      page: 1,
      tab: "stock",
      pageSize: 10,
    });
    assert.equal(d.toString(), "");
    const e = view.writeWarehouseState(new URLSearchParams(), { page: 4 });
    assert.equal(e.get("page"), "4");
  });

  await test("status mapping and shares", () => {
    assert.equal(view.stockStatusKey(1), "inStock");
    assert.equal(view.stockStatusKey(2), "lowStock");
    assert.equal(view.stockStatusKey(3), "outOfStock");
    assert.deepEqual(view.stockShares({ inStock: 0, lowStock: 0, outOfStock: 0 }), {
      inStock: 0,
      lowStock: 0,
      outOfStock: 0,
    });
    assert.deepEqual(view.stockShares({ inStock: 2, lowStock: 1, outOfStock: 1 }), {
      inStock: 0.5,
      lowStock: 0.25,
      outOfStock: 0.25,
    });
    assert.equal(view.lastUpdated({ createdAt: "a", updatedAt: null }), "a");
    assert.equal(view.lastUpdated({ createdAt: "a", updatedAt: "b" }), "b");
  });

  await test("ar/en warehouse strings are in parity", () => {
    assert.deepEqual(keys(warehouseEn).sort(), keys(warehouseAr).sort());
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
