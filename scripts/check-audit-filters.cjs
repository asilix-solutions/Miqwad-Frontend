/**
 * @file check-audit-filters.cjs
 * @description Offline regression checks for the audit log filters: one field
 * filter plus a whole-day date range, sent to the server, never applied to the
 * loaded page. Transpiles the real TS module in memory; no network.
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
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { auditLogParams, adaptAuditLogsResponse } = load("src/modules/admin/api/audit.adapter.ts");
const sent = (query) =>
  JSON.parse(JSON.stringify(auditLogParams({ page: 1, pageSize: 20, ...query })));

const checks = {
  "no filter sends only paging and sorting": () => {
    assert.deepEqual(sent({}), {
      PageNumber: 1,
      PageSize: 20,
      SortBy: "CreatedAt",
      SortDescending: true,
    });
  },
  "an action goes out under its documented server name": () => {
    const names = { create: "Added", update: "Modified", delete: "Deleted" };
    for (const [value, wire] of Object.entries(names)) {
      const params = sent({ filter: { by: "Action", value } });
      assert.equal(params.FilterBy, "Action");
      assert.equal(params.FilterValue, wire);
    }
  },
  "a module keeps the server spelling and combines with the dates": () => {
    const params = sent({
      filter: { by: "EntityName", value: "ProviderService" },
      dateFrom: "2026-12-27",
      dateTo: "2026-12-28",
    });
    assert.equal(params.FilterValue, "ProviderService");
    assert.equal(params.DateFilterBy, "CreatedAt");
    assert.equal(new Date(params.ToDate) - new Date(params.FromDate), 2 * 24 * 60 * 60 * 1000 - 1);
  },
  "a blank record number is not a filter": () => {
    assert.equal("FilterBy" in sent({ filter: { by: "EntityId", value: "  " } }), false);
  },
  "every row of the server page is shown": () => {
    const row = {
      id: 1,
      entityName: "Order",
      action: "Deleted",
      entityId: "9",
      oldValues: null,
      newValues: null,
      userId: null,
      ipAddress: null,
      createdAt: "2026-12-28T00:00:00",
    };
    const page = adaptAuditLogsResponse({
      items: [row, { ...row, id: 2 }],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 2,
      totalPages: 1,
    });
    assert.deepEqual(
      page.items.map((item) => [item.id, item.action]),
      [
        [1, "delete"],
        [2, "delete"],
      ],
    );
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
  console.log(`\n${Object.keys(checks).length - failed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
