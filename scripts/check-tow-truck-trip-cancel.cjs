/**
 * @file check-tow-truck-trip-cancel.cjs
 * @description Offline checks for the admin "cancel trip" flow and the paid
 * order cancel fee (backend System Update 2026-12-02). Transpiles the real TS
 * modules, stubs transport, no network, no browser.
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
      const call = (method) => (url, a, b) => {
        const body = method === "PUT" ? a : undefined;
        const config = method === "PUT" ? b : a;
        calls.push({ method, url, body, config: config ?? {} });
        return Promise.resolve().then(() => respond(method, url, body));
      };
      return { apiClient: { get: call("GET"), put: call("PUT") } };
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

const { AppError } = load("src/shared/types/api.ts");
const trips = load("src/modules/tow-truck/api/tripsApi.ts");
const cancellation = load("src/modules/tow-truck/lib/cancellationModel.ts");
const towI18n = load("src/modules/tow-truck/i18n.ts");

const ok = (data, message = "") => ({
  status: 200,
  data: { success: true, message, data, errors: null },
});
let passed = 0;
let failed = 0;
async function test(name, fn) {
  calls.length = 0;
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed++;
    console.log(`  FAIL ${name}\n       ${error.message}`);
  }
}

const trip = { id: 12, orderId: 100, driverId: 20, status: 1, cancelNote: null };

(async () => {
  await test("GET by-order adapts the trip", async () => {
    respond = () => ok(trip);
    const result = await trips.tripsApi.getByOrder("100");
    assert.equal(calls[0].url, "/trips/by-order/100");
    assert.deepEqual(result, { ...trip });
  });
  await test("GET by-order 404 / data null = no trip", async () => {
    respond = () => {
      throw new AppError("Trip not found.", "NOT_FOUND", 404);
    };
    assert.equal(await trips.tripsApi.getByOrder("100"), null);
    respond = () => ok(null);
    assert.equal(await trips.tripsApi.getByOrder("100"), null);
  });
  await test("GET for another order or unknown status is rejected", async () => {
    respond = () => ok({ ...trip, orderId: 101 });
    await assert.rejects(trips.tripsApi.getByOrder("100"));
    respond = () => ok({ ...trip, status: 9 });
    await assert.rejects(trips.tripsApi.getByOrder("100"));
  });
  await test("PUT cancel sends only the note, never replayed", async () => {
    respond = () => ok({ ...trip, status: 8, cancelNote: "x" });
    await trips.tripsApi.cancel(12, "Truck broke down");
    assert.equal(calls[0].method, "PUT");
    assert.equal(calls[0].url, "/trips/12/cancel");
    assert.deepEqual(calls[0].body, { cancelNote: "Truck broke down" });
    assert.equal(calls[0].config._retry, true);
  });
  await test("PUT cancel success:false is a rejection", async () => {
    respond = () => ({ status: 200, data: { success: false, message: "no", data: null } });
    await assert.rejects(trips.tripsApi.cancel(12, "x"), (error) => error.code === "OP_REJECTED");
  });
  await test("note: required, trimmed, at most 500 chars", () => {
    assert.equal(trips.parseCancelNote("   "), null);
    assert.equal(trips.parseCancelNote("  late  "), "late");
    assert.equal(trips.parseCancelNote("a".repeat(500)).length, 500);
    assert.equal(trips.parseCancelNote("a".repeat(501)), null);
  });
  await test("only an unfinished, not cancelled trip can be cancelled", () => {
    for (const status of [1, 2, 3, 4, 5, 7])
      assert.equal(trips.tripCancellable({ ...trip, status }), true);
    for (const status of [6, 8]) assert.equal(trips.tripCancellable({ ...trip, status }), false);
    assert.equal(trips.tripCancellable(null), false);
  });
  await test("fee: 0..total, 2 decimals; 0 is a real fee", () => {
    const fee = cancellation.parseCancellationFee;
    assert.equal(fee("0", 200), 0);
    assert.equal(fee("200", 200), 200);
    assert.equal(fee("12.5", 200), 12.5);
    assert.equal(fee("200.01", 200), null);
    assert.equal(fee("1.234", 200), null);
    assert.equal(fee("", 200), null);
    assert.equal(fee("-1", 200), null);
    assert.equal(fee("50", null), 50, "unknown total: the server validates the upper bound");
  });
  await test("ar/en parity of the new tow keys", () => {
    const keys = [
      "tripCancelAction",
      "tripCancelTitle",
      "tripCancelDescription",
      "tripCancelNoteLabel",
      "tripCancelNotePlaceholder",
      "tripCancelNoteHelp",
      "tripCancelNoteRequired",
      "tripCancelNoteTooLong",
      "tripCancelConfirm",
      "tripCancelSuccess",
      "tripCancelSuccessHint",
      "tripCancelUncertain",
      "tripCancelFailed",
      "cancelBlockedReceived",
      "cancelConflict",
      "cancelFeeInvalid",
      "cancelFeeLabel",
      "cancelFeeHelp",
      "cancelFeeRetryHelp",
      "cancelFeeRequired",
      "cancelFeeRange",
      "cancelRefundAmount",
      "cancelPaidTripNotice",
      "cancelRefundRetryNotice",
      "cancelRetryRefund",
    ];
    const ar = towI18n.towTruckAr;
    const en = towI18n.towTruckEn;
    assert.ok(ar && en, "tow dictionaries exported");
    for (const key of keys) {
      assert.ok(typeof ar[key] === "string" && ar[key], `ar ${key}`);
      assert.ok(typeof en[key] === "string" && en[key], `en ${key}`);
    }
  });

  await test("remove driver and cancel trip stay two separate, explained actions", () => {
    const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
    const card = read("src/modules/tow-truck/components/TowTruckOfferCard.tsx");
    const workspace = read("src/modules/tow-truck/components/TowTruckOrderWorkspace.tsx");
    assert.match(card, /towTruck\.removeDriverActionHint/);
    assert.match(card, /towTruck\.tripCancelActionHint/);
    assert.match(card, /onCancelTrip &&/);
    assert.match(workspace, /onCancelTrip=\{\s*!terminal && tripCancellable\(trip\)/);
    for (const key of ["driverActionsTitle", "removeDriverActionHint", "tripCancelActionHint"]) {
      assert.ok(towI18n.towTruckAr[key] && towI18n.towTruckEn[key], key);
    }
  });

  console.log(`\n${passed} passed, ${failed} failed (offline; no live mutations, no browser)`);
  if (failed) process.exit(1);
})();
