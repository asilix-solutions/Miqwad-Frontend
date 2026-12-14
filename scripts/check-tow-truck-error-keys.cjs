/**
 * Offline checks for backend error keys on tow driver assign/remove
 * (backend list, 2026-12-14): key collection from the error envelope and the
 * key → message mapping, with status fallbacks kept for responses without keys.
 * Run: node scripts/check-tow-truck-error-keys.cjs
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const files = {
  "@shared/types/api": "src/shared/types/api.ts",
  "./assignmentFeedback": "src/modules/tow-truck/lib/assignmentFeedback.ts",
};
const cache = new Map();
function load(relative) {
  if (cache.has(relative)) return cache.get(relative).exports;
  const source = fs.readFileSync(path.join(root, relative), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  cache.set(relative, module);
  const local = (name) => {
    if (files[name]) return load(files[name]);
    if (name.startsWith("@modules/") || name.startsWith("@shared/")) return {};
    return require(name);
  };
  new Function("require", "module", "exports", outputText)(local, module, module.exports);
  return module.exports;
}

const { collectErrorKeys } = load("src/shared/lib/errorKeys.ts");
const { AppError } = load("src/shared/types/api.ts");
const feedback = load("src/modules/tow-truck/lib/assignmentFeedback.ts");
const { towTruckAr, towTruckEn } = load("src/modules/tow-truck/i18n.ts");

let count = 0;
const test = (name, fn) => {
  fn();
  count += 1;
  console.log("PASS " + name);
};
const failure = (status, keys) =>
  new AppError("server text", "ERR", status, undefined, undefined, keys);

test("keys are read from every plausible envelope place, sentences are ignored", () => {
  assert.equal(collectErrorKeys(null), undefined);
  assert.deepEqual(collectErrorKeys({ code: "Order.NotFound" }), ["Order.NotFound"]);
  assert.deepEqual(collectErrorKeys({ errorCode: "TowTruckDriver.Busy" }), ["TowTruckDriver.Busy"]);
  assert.deepEqual(
    collectErrorKeys({
      message: "Invalid data.",
      errors: [
        { code: "Order.TowTruckCostRange", description: "Cost must be greater than 0." },
        { key: "Order.TowTruckDurationMaxLength" },
      ],
    }),
    ["Order.TowTruckCostRange", "Order.TowTruckDurationMaxLength"],
  );
  assert.deepEqual(collectErrorKeys({ errors: { "Order.TowTruckDriverRequired": ["required"] } }), [
    "Order.TowTruckDriverRequired",
  ]);
  assert.equal(
    collectErrorKeys({ errors: ["Cost must be greater than 0 (the minimum is 0.01)."] }),
    undefined,
  );
  assert.equal(collectErrorKeys({ code: "ERR_BAD_REQUEST" }), undefined);
});

test("each assignment key maps to its own message", () => {
  const cases = {
    "Order.TowTruckDriverRequired": "errDriverRequired",
    "Order.TowTruckCostRange": "errCostRange",
    "Order.TowTruckDurationMaxLength": "errDurationTooLong",
    "Order.NotFound": "errOrderNotFound",
    "Order.TypeNotTowTruck": "orderWrongType",
    "Order.TowTruckDriverNotFound": "errDriverNotFound",
    "Order.TowTruckDriverInactive": "driverInactive",
    "Order.UserIdNotTowTruckDriver": "driverWrongRole",
    "TowTruckDriver.Unavailable": "errDriverOffline",
    "TowTruckDriver.BusyWithWaitingOrder": "errDriverBusyWaiting",
    "TowTruckDriver.BusyWithReadyOrder": "errDriverBusyReady",
    "TowTruckDriver.BusyWithOrderInProgress": "errDriverBusyTrip",
    "Order.TowTruckCostRequired": "errCostRequired",
    "Order.TowTruckDurationRequired": "errDurationRequired",
    "TowTruckDriver.Busy": "errDriverJustTaken",
  };
  for (const [key, message] of Object.entries(cases)) {
    assert.equal(feedback.assignmentRejection(failure(409, [key])), message, key);
  }
});

test("removal keys map to their messages", () => {
  const table = feedback.REMOVAL_KEY_MESSAGES;
  assert.equal(
    feedback.keyedMessage(failure(409, ["Order.TowTruckDriverRemovalOrderClosed"]), table),
    "errRemovalClosed",
  );
  assert.equal(
    feedback.keyedMessage(failure(400, ["Order.NoTowTruckDriverAssigned"]), table),
    "errNoDriverToRemove",
  );
  assert.equal(feedback.keyedMessage(failure(400, ["Something.Else"]), table), null);
});

test("responses without known keys keep the status fallback", () => {
  assert.equal(feedback.assignmentRejection(failure(409)), "assignmentConflict");
  assert.equal(feedback.assignmentRejection(failure(409, ["Unknown.Key"])), "assignmentConflict");
  assert.equal(feedback.assignmentRejection(failure(400)), "assignmentInvalidRequest");
  assert.equal(feedback.assignmentRejection(failure(500, ["Order.NotFound"])), null);
});

test("every mapped message exists in ar and en", () => {
  const messages = new Set([
    ...Object.values(feedback.REMOVAL_KEY_MESSAGES),
    ...feedback.DRIVER_REJECTIONS,
    "errDriverRequired",
    "errCostRange",
    "errDurationTooLong",
    "errCostRequired",
    "errDurationRequired",
    "assignmentPreviousDriverRejected",
  ]);
  for (const key of messages) {
    assert.ok(towTruckAr[key] && towTruckAr[key].trim(), "ar " + key);
    assert.ok(towTruckEn[key] && towTruckEn[key].trim(), "en " + key);
  }
});

console.log(`PASS ${count} tow error-key checks (offline)`);
