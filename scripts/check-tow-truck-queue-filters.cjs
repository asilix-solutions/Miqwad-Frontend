/**
 * Offline checks for the tow queue filters (lib/queueFilters.ts): URL parsing,
 * URL writing, and the mapping to the verified GET /api/Orders parameters.
 * Run: node scripts/check-tow-truck-queue-filters.cjs
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
function load(relative) {
  const source = fs.readFileSync(path.join(root, relative), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  const local = (name) => {
    if (name === "./queueFilters") return load("src/modules/tow-truck/lib/queueFilters.ts");
    if (name === "@modules/orders/lib/orderEnums")
      return load("src/modules/orders/lib/orderEnums.ts");
    if (name === "@shared/lib/dayBoundary") return load("src/shared/lib/dayBoundary.ts");
    return require(name);
  };
  new Function("require", "module", "exports", outputText)(local, module, module.exports);
  return module.exports;
}

const f = load("src/modules/tow-truck/lib/queueFilters.ts");
const workspace = load("src/modules/tow-truck/lib/towTruckWorkspace.ts");
const today = new Date(2026, 11, 14, 15, 30);
let count = 0;
const test = (name, fn) => {
  fn();
  count += 1;
  console.log("PASS " + name);
};

test("defaults when the URL has no filters", () => {
  assert.deepEqual(f.readQueueFilters(new URLSearchParams("")), {
    track: "",
    status: "all",
    range: "all",
    from: "",
    to: "",
    sort: "newest",
  });
  assert.equal(f.activeQueueFilterCount(f.readQueueFilters(new URLSearchParams())), 0);
});

test("invalid URL values fall back safely", () => {
  const x = f.readQueueFilters(new URLSearchParams("range=year&sort=up&from=2026-02-30"));
  assert.equal(x.range, "all");
  assert.equal(x.sort, "newest");
  assert.equal(x.from, "");
  const c = f.readQueueFilters(new URLSearchParams("range=custom&from=2026-02-30&to=2026-12-01"));
  assert.equal(c.from, "");
  assert.equal(c.to, "2026-12-01");
});

test("writing filters drops defaults and resets the page", () => {
  const next = f.writeQueueFilters(new URLSearchParams("page=4&preview=12"), {
    track: "  TT_1 ",
    range: "7d",
    sort: "oldest",
  });
  assert.equal(next.get("page"), null);
  assert.equal(next.get("preview"), "12");
  assert.equal(next.get("trackNumber"), "TT_1");
  assert.equal(next.get("range"), "7d");
  assert.equal(next.get("sort"), "oldest");
  const back = f.writeQueueFilters(next, { range: "all", sort: "newest", track: "" });
  assert.equal(back.toString(), "preview=12");
});

test("custom dates are kept only for the custom range", () => {
  const custom = f.writeQueueFilters(new URLSearchParams(), {
    range: "custom",
    from: "2026-12-01",
    to: "2026-12-10",
  });
  assert.equal(custom.get("from"), "2026-12-01");
  const preset = f.writeQueueFilters(custom, { range: "today" });
  assert.equal(preset.get("from"), null);
  assert.equal(preset.get("to"), null);
});

test("presets map to whole local days, both ends inclusive", () => {
  const read = (qs) => f.queueRequestFilters(f.readQueueFilters(new URLSearchParams(qs)), today);
  assert.deepEqual(read("range=today"), {
    status: undefined,
    filterBy: undefined,
    filterValue: undefined,
    dateFilterBy: "createdAt",
    // Local calendar days are sent as UTC instants (backend createdAt is UTC).
    fromDate: new Date(2026, 11, 14, 0, 0, 0, 0).toISOString(),
    toDate: new Date(2026, 11, 14, 23, 59, 59, 999).toISOString(),
    sortDescending: true,
  });
  assert.equal(read("range=7d").fromDate, new Date(2026, 11, 8).toISOString());
  assert.equal(read("range=30d").fromDate, new Date(2026, 10, 15).toISOString());
  assert.equal(read("sort=oldest").sortDescending, false);
  assert.equal(read("trackNumber=TT_9").filterBy, "trackNumber");
  assert.equal(read("").dateFilterBy, undefined);
});

test("an inverted custom range is reported and never sent", () => {
  const x = f.readQueueFilters(new URLSearchParams("range=custom&from=2026-12-10&to=2026-12-01"));
  assert.equal(f.queueDateProblem(x), "fromAfterTo");
  const request = f.queueRequestFilters(x, today);
  assert.equal(request.dateFilterBy, undefined);
  assert.equal(request.fromDate, undefined);
});

test("only verified parameters are produced", () => {
  const all = f.queueRequestFilters(
    f.readQueueFilters(
      new URLSearchParams("trackNumber=A&range=custom&from=2026-12-01&to=2026-12-02&sort=oldest"),
    ),
    today,
  );
  assert.deepEqual(Object.keys(all).sort(), [
    "dateFilterBy",
    "filterBy",
    "filterValue",
    "fromDate",
    "sortDescending",
    "status",
    "toDate",
  ]);
});

test("switching service keeps the filters but not the page", () => {
  assert.equal(
    workspace.buildWorkspaceNavigationUrl("intercity", "trackNumber=Q1&range=7d&page=3&preview=9"),
    "/admin/tow-truck/intercity?trackNumber=Q1&range=7d",
  );
  assert.equal(workspace.buildWorkspaceNavigationUrl("all", ""), "/admin/tow-truck");
});

test("status filter: URL round trip, Status param, ignored-filter detection", () => {
  const read = (qs) => f.readQueueFilters(new URLSearchParams(qs));
  assert.equal(read("status=Canceled").status, "Canceled");
  assert.equal(read("status=bogus").status, "all");
  assert.equal(
    f.writeQueueFilters(new URLSearchParams(""), { status: "Ready" }).get("status"),
    "Ready",
  );
  assert.equal(
    f.writeQueueFilters(new URLSearchParams("status=Ready"), { status: "all" }).get("status"),
    null,
  );
  assert.equal(f.queueRequestFilters(read("status=InWaiting"), today).status, 1);
  assert.equal(f.queueRequestFilters(read("status=Canceled"), today).status, 5);
  assert.equal(f.queueRequestFilters(read(""), today).status, undefined);
  assert.equal(f.activeQueueFilterCount(read("status=Shipped")), 1);
  assert.equal(f.pickQueueFilterParams("status=Received&page=3").toString(), "status=Received");
  assert.equal(f.statusFilterIgnored(read("status=Canceled"), [5, 5]), false);
  assert.equal(f.statusFilterIgnored(read("status=Canceled"), [5, 1]), true);
  assert.equal(f.statusFilterIgnored(read(""), [1, 5]), false);
});

console.log(`${count} tow queue filter checks passed (browser rendering NOT VERIFIED here).`);
