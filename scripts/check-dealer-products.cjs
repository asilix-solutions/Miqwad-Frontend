/**
 * @file check-dealer-products.cjs
 * @description Offline regression checks for admin «منتجات التجار»: columns by
 * service type, search, duplicates, what a drag carries, and a move that keeps
 * categories and parent and reports each product separately. No network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
let store;
let calls;

const envelope = (data) => ({ status: 200, data: { success: true, message: "", data } });
const apiClient = {
  get: async (url) => {
    calls.push({ method: "GET", url });
    return envelope(store.get(Number(url.split("/").pop())));
  },
  post: async (url, body) => {
    calls.push({ method: "POST", url, body });
    const { serviceNames, ...rest } = body;
    return envelope(serviceNames.map((name, index) => ({ id: 99 + index, name, ...rest })));
  },
  put: async (url, body) => {
    calls.push({ method: "PUT", url, body });
    return envelope(body);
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

const board = load("src/modules/dealer-products/lib/productBoard.ts");
const form = load("src/modules/dealer-products/lib/productForm.ts");
const { serviceApi } = load("src/modules/services/api/serviceApi.ts");
const { adaptRawService } = load("src/modules/services/lib/serviceAdapter.ts");
const { dealerProductsAr, dealerProductsEn } = load("src/modules/dealer-products/i18n.ts");

const product = (id, name, type = 7, extra = {}) =>
  adaptRawService({ id, name, type, categories: [], isActive: true, ...extra });
const idsOf = (products) => products.map((item) => item.id);
const keysOf = (tree, prefix = "") =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [prefix + key] : keysOf(value, `${prefix}${key}.`),
  );

const checks = {
  "type 7 is general, type 2 is dealers only, others and inactive names are left out": () => {
    const result = board.buildBoard(
      [
        product(1, "a"),
        product(2, "b", 2),
        product(3, "c", 3),
        product(4, "d", 7, { isActive: false }),
      ],
      [],
    );
    assert.deepEqual(idsOf(result.general), [1]);
    assert.deepEqual(idsOf(result.dealer), [2]);
    assert.equal(result.otherCount, 1);
  },
  "the enum name documented in Swagger maps to the same column": () => {
    assert.equal(board.scopeOf(product(1, "a", "General")), "general");
    assert.equal(board.scopeOf(product(1, "a", "Dealer")), "dealer");
    assert.equal(board.scopeOf(product(1, "a", "Nope")), null);
  },
  "moved products lead their column, the rest keep the server order": () => {
    const list = [1, 2, 3, 4].map((id) => product(id, `p${id}`));
    assert.deepEqual(idsOf(board.buildBoard(list, [3, 4]).general), [3, 4, 1, 2]);
  },
  "search ignores hamza, taa marbuta, case and word order, and looks in categories": () => {
    const list = [
      product(1, "مضخة وقود أمامية"),
      product(2, "Starter Motor", 7, { categories: [{ id: 5, name: "كهرباء" }] }),
    ];
    assert.deepEqual(idsOf(board.searchProducts(list, "اماميه مضخه")), [1]);
    assert.deepEqual(idsOf(board.searchProducts(list, "motor كهرباء")), [2]);
    assert.deepEqual(idsOf(board.searchProducts(list, "  ")), [1, 2]);
    assert.deepEqual(idsOf(board.searchProducts(list, "zzz")), []);
  },
  "a duplicate name is found in either type, but not the product itself": () => {
    const list = [product(1, "Oil  Filter"), product(2, "فلتر", 2)];
    assert.equal(board.findDuplicate(list, " oil filter ").id, 1);
    assert.equal(board.findDuplicate(list, "فلتر", 2), undefined);
    assert.equal(board.findDuplicate(list, ""), undefined);
  },
  "dragging a selected product carries the selection; an unselected one goes alone": () => {
    const list = [1, 2, 3].map((id) => product(id, `p${id}`));
    const selected = new Set([1, 3]);
    assert.deepEqual(idsOf(board.productsToMove(list[0], list, selected)), [1, 3]);
    assert.deepEqual(idsOf(board.productsToMove(list[1], list, selected)), [2]);
  },
  "a move sends the new type and keeps the name, categories and parent": async () => {
    await serviceApi.update(5, { type: board.SCOPE_TYPE.dealer });
    assert.deepEqual(calls.at(-1).body, {
      name: "فلتر",
      type: 2,
      parentServiceId: 3,
      categoryIds: [11, 12],
    });
  },
  "one failed product neither stops nor hides the others": async () => {
    const list = Array.from({ length: 9 }, (_, index) => product(index + 1, `p${index + 1}`));
    let running = 0;
    let peak = 0;
    const progress = [];
    const outcome = await board.runMoves(
      list,
      async ({ id }) => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 2));
        running -= 1;
        if (id === 4) throw new Error("no");
      },
      (done) => progress.push(done),
    );
    assert.deepEqual(idsOf(outcome.moved), [1, 2, 3, 5, 6, 7, 8, 9]);
    assert.deepEqual(
      outcome.failed.map((failure) => [failure.product.id, failure.error.message]),
      [[4, "no"]],
    );
    assert.equal(progress.at(-1), 9);
    assert.equal(peak, board.MOVE_CONCURRENCY);
  },
  "saving sends only edited fields": () => {
    const stored = product(5, "فلتر", 7, { categories: [{ id: 1, name: "أ" }] });
    const values = form.productFormDefaults(stored, "general");
    assert.deepEqual(form.changedFields(stored, values), {});
    assert.deepEqual(form.changedFields(stored, { ...values, name: " جديد " }), { name: "جديد" });
    assert.deepEqual(form.changedFields(stored, { ...values, scope: "dealer", categories: [] }), {
      scope: "dealer",
      removeCategories: [{ id: 1, name: "أ" }],
    });
  },
  "category edits apply to the list stored at save time, not the one on screen": async () => {
    // 12 was linked by someone else after this form opened with [11].
    const opened = product(5, "فلتر", 7, { categories: [{ id: 11, name: "أ" }] });
    const values = form.productFormDefaults(opened, "general");
    const changes = form.changedFields(opened, {
      ...values,
      categories: [...values.categories, { id: 13, name: "ج" }],
    });
    await serviceApi.update(5, { addCategoryIds: changes.addCategories.map(({ id }) => id) });
    assert.deepEqual(calls.at(-1).body.categoryIds, [11, 12, 13]);
  },
  "removing every category sends an empty list": async () => {
    await serviceApi.update(5, { removeCategoryIds: [11, 12] });
    assert.deepEqual(calls.at(-1).body.categoryIds, []);
    assert.equal(calls.at(-1).body.type, 7);
  },
  "adding a dealer product sends type 2 and its categories": async () => {
    await serviceApi.create({ name: "x", parentServiceId: null, type: 2, categoryIds: [4] });
    assert.deepEqual(calls[0].body, {
      serviceNames: ["x"],
      type: 2,
      parentServiceId: null,
      categoryIds: [4],
    });
  },
  "Arabic and English strings have the same keys": () => {
    assert.deepEqual(keysOf(dealerProductsAr), keysOf(dealerProductsEn));
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    calls = [];
    store = new Map([
      [
        5,
        { id: 5, name: "فلتر", type: 7, parentServiceId: 3, categories: [{ id: 11 }, { id: 12 }] },
      ],
    ]);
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
