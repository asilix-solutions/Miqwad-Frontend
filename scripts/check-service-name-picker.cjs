/**
 * @file check-service-name-picker.cjs
 * @description Offline regression checks for the name list used when a dealer or
 * a salvage provider adds a product: the tree, its two sections and search. No network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();

function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { adaptServiceCatalogItem } = load(
  "src/shared/provider-services/lib/providerServiceAdapter.ts",
);
const { buildServiceNameSections, flattenNames, searchNames } = load(
  "src/shared/provider-services/lib/serviceNameTree.ts",
);

const name = (id, text, type, parentServiceId = null, extra = {}) =>
  adaptServiceCatalogItem({ id, name: text, type, parentServiceId, isActive: true, ...extra });
const idsOf = (nodes) => nodes.map((node) => node.item.id);

const checks = {
  "the provider's own names come first, then the general ones": () => {
    const sections = buildServiceNameSections([name(1, "أ", 7), name(2, "ب", 2)]);
    assert.deepEqual(
      sections.map((section) => [section.key, idsOf(section.roots)]),
      [
        ["own", ["2"]],
        ["general", ["1"]],
      ],
    );
  },
  "the type is read as a number or as its name": () => {
    assert.equal(name(1, "أ", 7).isGeneral, true);
    assert.equal(name(1, "أ", "General").isGeneral, true);
    assert.equal(name(1, "أ", 4).isGeneral, false);
  },
  "an empty section is left out": () => {
    assert.deepEqual(
      buildServiceNameSections([name(1, "أ", 7)]).map((section) => section.key),
      ["general"],
    );
    assert.deepEqual(buildServiceNameSections([]), []);
  },
  "names nest at any depth and know their place": () => {
    const [{ roots }] = buildServiceNameSections([
      name(3, "كبير", 2, 2),
      name(2, "فلتر المكيف", 2, 1),
      name(1, "الفلاتر", 2),
    ]);
    const all = flattenNames(roots);
    assert.deepEqual(idsOf(roots), ["1"]);
    assert.deepEqual(idsOf(all), ["1", "2", "3"]);
    assert.deepEqual(all[2].path, ["الفلاتر", "فلتر المكيف"]);
  },
  "a name whose parent is not in its list is still offered; an inactive one is not": () => {
    const [own] = buildServiceNameSections([
      name(1, "عام", 7),
      name(2, "أ", 2, 1),
      name(3, "ب", 2, 99),
      name(4, "محذوف", 2, null, { isActive: false }),
    ]);
    assert.deepEqual(idsOf(own.roots), ["2", "3"]);
  },
  "search finds nested names whatever the hamza or word order": () => {
    const [{ roots }] = buildServiceNameSections([
      name(1, "الهيكل", 7),
      name(2, "صدام أمامي", 7, 1),
      name(3, "فانوس", 7),
    ]);
    assert.deepEqual(idsOf(searchNames(roots, "امامي صدام")), ["2"]);
    assert.deepEqual(idsOf(searchNames(roots, "باب")), []);
  },
};

let failed = 0;
for (const [title, run] of Object.entries(checks)) {
  try {
    run();
    console.log(`PASS ${title}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${title}\n  ${error.message}`);
  }
}
if (failed > 0) process.exit(1);
