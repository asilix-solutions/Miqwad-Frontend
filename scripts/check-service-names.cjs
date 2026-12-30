/**
 * @file check-service-names.cjs
 * @description Offline regression checks for admin «إدارة المسميات»: one tree per
 * type, what a move may do, search, the list of names being added, and the exact
 * create/update bodies. No network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
let calls = [];

const stored = {
  id: 5,
  name: "فلتر الزيت",
  type: 2,
  parentServiceId: 1,
  categories: [{ id: 11, name: "الفلاتر" }],
  isInUse: true,
  canDelete: false,
  usage: {
    providerServicesCount: 3,
    childServicesCount: 2,
    users: [
      {
        userName: "أ",
        address: { title: "المحل", description: "الرياض" },
        providerServicesCount: 2,
      },
      { userName: null, address: null, providerServicesCount: 1 },
    ],
  },
};
const envelope = (data) => ({ status: 200, data: { success: true, message: "", data } });
const apiClient = {
  get: async () => envelope(stored),
  post: async (url, body) => {
    calls.push({ url, body });
    const { serviceNames, ...rest } = body;
    return envelope(serviceNames.map((name, index) => ({ id: 90 + index, name, ...rest })));
  },
  put: async (url, body) => {
    calls.push({ url, body });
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

const tree = load("src/modules/service-names/lib/nameTree.ts");
const form = load("src/modules/service-names/lib/nameForm.ts");
const bulk = load("src/modules/service-names/lib/bulkRemove.ts");
const { serviceNamesAr, serviceNamesEn } = load("src/modules/service-names/i18n.ts");
const { serviceApi } = load("src/modules/services/api/serviceApi.ts");
const { adaptRawService } = load("src/modules/services/lib/serviceAdapter.ts");

const service = (id, name, parentServiceId = null, extra = {}) =>
  adaptRawService({ id, name, type: 2, parentServiceId, categories: [], isActive: true, ...extra });
/** 1 ─ 2 ─ 3, 1 ─ 4, and 5 alone. */
const list = [
  service(1, "الفلاتر"),
  service(2, "فلتر المكيف", 1),
  service(3, "فلتر مكيف كبير", 2),
  service(4, "فلتر الزيت", 1),
  service(5, "زيوت"),
];
const built = tree.buildNameTree(list, 2);
const node = (id) => built.byId.get(id);
const idsOf = (nodes) => nodes.map((item) => item.service.id);
const keysOf = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, item]) =>
    typeof item === "string" ? [prefix + key] : keysOf(item, `${prefix}${key}.`),
  );
const strings = (value) =>
  Object.values(value).flatMap((item) => (typeof item === "string" ? [item] : strings(item)));

const checks = {
  "each type has its own tree, and inactive names are left out": () => {
    const mixed = [
      ...list,
      service(6, "ورشة", null, { type: 3 }),
      service(7, "محذوف", 1, { isActive: false }),
    ];
    assert.deepEqual([...tree.buildNameTree(mixed, 2).byId.keys()], [1, 2, 3, 4, 5]);
    assert.deepEqual([...tree.buildNameTree(mixed, 3).byId.keys()], [6]);
  },
  "a name whose parent is missing or of another type stays visible as a main name": () => {
    const mixed = [service(1, "عام", null, { type: 7 }), service(2, "أ", 1), service(3, "ب", 99)];
    assert.deepEqual(idsOf(tree.buildNameTree(mixed, 2).roots), [2, 3]);
  },
  "only expanded branches show their rows": () => {
    assert.deepEqual(idsOf(tree.visibleNodes(built.roots, new Set())), [1, 5]);
    assert.deepEqual(idsOf(tree.visibleNodes(built.roots, new Set([1]))), [1, 2, 4, 5]);
    const all = tree.visibleNodes(built.roots, new Set(tree.branchIds(built)));
    assert.deepEqual(idsOf(all), [1, 2, 3, 4, 5]);
    assert.deepEqual(
      all.map((item) => item.depth),
      [0, 1, 2, 1, 0],
    );
  },
  "moves work both ways between main names and branches": () => {
    assert.equal(tree.canMoveUnder(node(3), null), true);
    assert.equal(tree.canMoveUnder(node(5), node(3)), true);
    assert.equal(tree.canMoveUnder(node(2), node(5)), true);
    assert.equal(tree.canMoveUnder(node(3), node(1)), true);
  },
  "a move onto itself, its own branch or its current place is refused": () => {
    assert.equal(tree.canMoveUnder(node(1), node(1)), false);
    assert.equal(tree.canMoveUnder(node(1), node(3)), false);
    assert.equal(tree.canMoveUnder(node(4), node(1)), false);
    assert.equal(tree.canMoveUnder(node(1), null), false);
  },
  "a parent hidden from the tree can still be cleared": () => {
    const orphan = tree.buildNameTree([service(8, "أ", 99)], 2).roots[0];
    assert.equal(orphan.parent, null);
    assert.equal(tree.canMoveUnder(orphan, null), true);
  },
  "search looks at names at any depth, not at categories": () => {
    assert.deepEqual(idsOf(tree.searchTree(built, "مكيف")), [2, 3]);
    const tagged = tree.buildNameTree(
      [service(1, "أ", null, { categories: [{ id: 1, name: "مكيف" }] })],
      2,
    );
    assert.deepEqual(tree.searchTree(tagged, "مكيف"), []);
    assert.deepEqual(idsOf(tree.ancestorsOf(node(3))), [1, 2]);
  },
  "search ignores hamza, taa marbuta, case and word order": () => {
    const names = tree.buildNameTree(
      [service(1, "مضخة وقود أمامية"), service(2, "Starter Motor")],
      2,
    );
    assert.deepEqual(idsOf(tree.searchTree(names, "اماميه مضخه")), [1]);
    assert.deepEqual(idsOf(tree.searchTree(names, "motor starter")), [2]);
    assert.deepEqual(idsOf(tree.searchTree(names, "  ")), [1, 2]);
    assert.deepEqual(idsOf(tree.searchTree(names, "zzz")), []);
  },
  "a name is taken only within its own type": () => {
    const mixed = [service(1, "Oil Filter"), service(2, "زيت", null, { type: 3 })];
    const taken = form.takenNames(mixed, 2);
    assert.deepEqual(form.nameProblems([" oil  filter", "زيت"], taken), ["taken", null]);
    assert.deepEqual(form.nameProblems(["oil filter"], form.takenNames(mixed, 2, 1)), [null]);
  },
  "a name repeated in the list or too long is flagged, empty lines are not": () => {
    assert.deepEqual(form.nameProblems(["أ", "ب", "أ ", "", ""], new Set()), [
      null,
      null,
      "repeated",
      null,
      null,
    ]);
    assert.deepEqual(form.nameProblems(["x".repeat(151)], new Set()), ["tooLong"]);
    assert.deepEqual(form.withBlankLine(["أ", " ", "ب"]), ["أ", "ب", ""]);
    assert.deepEqual(form.filledNames([" أ  ب ", " "]), ["أ ب"]);
  },
  "several names are created in one request": async () => {
    const created = await serviceApi.createMany({
      names: ["أ", "ب"],
      type: 2,
      parentServiceId: 1,
      categoryIds: [11],
    });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].body, {
      serviceNames: ["أ", "ب"],
      type: 2,
      parentServiceId: 1,
      categoryIds: [11],
    });
    assert.deepEqual(
      created.map((item) => item.name),
      ["أ", "ب"],
    );
  },
  "a move keeps the name, type and categories; null makes it a main name": async () => {
    await serviceApi.update(5, { parentServiceId: null });
    assert.deepEqual(calls[0].body, {
      name: "فلتر الزيت",
      type: 2,
      parentServiceId: null,
      categoryIds: [11],
    });
  },
  "category edits apply to the list stored at save time": async () => {
    // 11 is stored on the server; the open form may not know about it.
    await serviceApi.update(5, { addCategoryIds: [13] });
    assert.deepEqual(calls.at(-1).body.categoryIds, [11, 13]);
    await serviceApi.update(5, { removeCategoryIds: [11] });
    assert.deepEqual(calls.at(-1).body.categoryIds, []);
  },
  "an edit sends only what changed": () => {
    const opened = { name: "أ", parentId: 1, categories: [{ id: 1, name: "x" }] };
    assert.deepEqual(form.nameChanges(opened, { ...opened, name: " أ " }), {});
    assert.deepEqual(
      form.nameChanges(opened, { name: "ب", parentId: null, categories: [{ id: 2, name: "y" }] }),
      { name: "ب", parentServiceId: null, addCategoryIds: [2], removeCategoryIds: [1] },
    );
  },
  "details carry who uses the name and whether it can be deleted": async () => {
    const details = await serviceApi.getDetails(5);
    assert.equal(details.canDelete, false);
    assert.equal(details.childrenCount, 2);
    assert.equal(details.offersCount, 3);
    assert.deepEqual(details.users, [
      { name: "أ", address: "الرياض", offersCount: 2 },
      { name: "", address: "", offersCount: 1 },
    ]);
  },
  "picking a name picks its branches; unpicking one unpicks the names above it": () => {
    const all = bulk.togglePick(node(1), new Set());
    assert.deepEqual([...all].sort(), [1, 2, 3, 4]);
    const without3 = bulk.togglePick(node(3), all);
    assert.deepEqual([...without3], [4]);
    assert.equal(bulk.pickStateOf(node(1), without3), "mixed");
    assert.equal(bulk.pickStateOf(node(5), without3), false);
    assert.deepEqual([...bulk.togglePick(node(1), all)], []);
  },
  "used names and the names above them stay, the rest go deepest first": () => {
    const mixed = tree.buildNameTree(
      [
        service(1, "أ", null, { isInUse: true }),
        service(2, "ب", 1, { isInUse: true }),
        service(3, "ج", 2),
        service(4, "د", null, { isInUse: true }),
        service(5, "ه", 4, { isInUse: true }),
        service(6, "و", 4),
      ],
      2,
    );
    const ids = [1, 2, 3, 4, 5, 6, 99];
    assert.deepEqual(idsOf(bulk.branchesToCheck(mixed, ids)), [2, 1]);
    const usage = (own, hidden = 0) =>
      new Map([
        [1, { offersCount: own, childrenCount: 1 }],
        [2, { offersCount: 0, childrenCount: 1 + hidden }],
      ]);
    const reasons = (plan) => plan.kept.map(({ node: kept, reason }) => [kept.service.id, reason]);
    const free = bulk.planRemoval(mixed, ids, usage(0));
    assert.deepEqual(idsOf(free.removable), [3, 2, 6, 1]);
    assert.deepEqual(reasons(free), [
      [5, "used"],
      [4, "branches"],
    ]);
    assert.deepEqual(reasons(bulk.planRemoval(mixed, [1, 2, 3], usage(1))), [[1, "used"]]);
    assert.deepEqual(reasons(bulk.planRemoval(mixed, [1, 2, 3], usage(0, 1))), [
      [2, "hiddenBranches"],
      [1, "branches"],
    ]);
    // A branch added under a picked name since it was picked keeps it.
    assert.deepEqual(reasons(bulk.planRemoval(mixed, [2], usage(0))), [[2, "branches"]]);
  },
  "a failed branch keeps the names above it and stops nothing else": async () => {
    const order = [];
    const outcome = await bulk.removeDeepestFirst(
      [node(3), node(2), node(4), node(1), node(5)],
      async (id) => {
        order.push(id);
        if (id === 3) throw new Error("no");
      },
      () => {},
    );
    assert.deepEqual(order, [3, 4, 5]);
    assert.deepEqual(outcome.removedIds, [4, 5]);
    assert.deepEqual(idsOf(outcome.failed.map((item) => item.node)), [3]);
    assert.deepEqual(idsOf(outcome.skipped), [2, 1]);
  },
  "ar and en match, and the text says type, never role": () => {
    assert.deepEqual(keysOf(serviceNamesAr), keysOf(serviceNamesEn));
    assert.deepEqual(
      strings(serviceNamesAr).filter((text) => /دور|أدوار/.test(text)),
      [],
    );
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    calls = [];
    try {
      await run();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n  ${error.message}`);
    }
  }
  if (failed > 0) process.exit(1);
})();
