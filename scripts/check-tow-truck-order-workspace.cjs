/**
 * Offline checks for the Dec 2026 order workspace redesign (Figma «من العرض إلى
 * اكتمال النقل»). Replaces check-tow-p4r-support and check-tow-truck-phase2d3-
 * intercity-workspace, whose components were removed. No network, no browser.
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
    if (name === "@app/i18n") return { default: { language: "ar" }, language: "ar" };
    for (const alias of ["modules", "shared"])
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name) + ".ts");
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const dir = "src/modules/tow-truck/";
let passed = 0;
const test = (name, fn) => {
  fn();
  passed++;
  console.log(`PASS ${name}`);
};

const { adaptTowTruck } = load(`${dir}lib/towTruckModel.ts`);
const journey = load(`${dir}lib/orderJourney.ts`);
const { towTruckAr: ar, towTruckEn: en } = load(`${dir}i18n.ts`);

const raw = {
  id: 7001,
  orderNumber: "TT-7001",
  orderType: 3,
  status: 1,
  paymentStatus: null,
  towTruckDriverId: null,
  towTruckServiceType: 1,
  serviceType: 1,
  addressTitle: "الرياض · حي النزهة",
  addressLatitude: 24.76,
  addressLongitude: 46.71,
  destinationAddressTitle: "الرياض · حي العليا",
  destinationLatitude: 24.69,
  destinationLongitude: 46.68,
  plateNumber: "أ ب ج 1234",
  brandName: "Toyota",
};
const order = (patch) => adaptTowTruck({ ...raw, ...patch });

test("journey stage follows order status first, then assignment, then payment code", () => {
  const cases = [
    [{}, "prepare"],
    [{ towTruckDriverId: 5 }, "awaitingPayment"],
    [{ towTruckDriverId: 5, paymentStatus: 1 }, "awaitingPayment"],
    [{ towTruckDriverId: 5, paymentStatus: 2 }, "paid"],
    [{ towTruckDriverId: 5, paymentStatus: 3 }, "paymentFailed"],
    [{ towTruckDriverId: 5, paymentStatus: 4 }, "refunded"],
    [{ towTruckDriverId: 5, paymentStatus: 9 }, "paymentUnverified"],
    [{ towTruckDriverId: 5, paymentStatus: 2, status: 3 }, "inTransit"],
    [{ towTruckDriverId: 5, paymentStatus: 2, status: 4 }, "completed"],
    [{ status: 5 }, "cancelled"],
    [{ towTruckDriverId: "x" }, "unknown"],
  ];
  for (const [patch, expected] of cases)
    assert.equal(journey.journeyStage(order(patch)), expected, JSON.stringify(patch));
  // Paid but unassigned (after a removal) is still a preparation stage; the
  // dispatch guard, not the journey, decides whether sending is allowed.
  assert.equal(journey.journeyStage(order({ paymentStatus: 2 })), "prepare");
});

test("steps and removal availability derive from the stage", () => {
  assert.equal(journey.journeyStep("prepare"), 1);
  assert.equal(journey.journeyStep("awaitingPayment"), 2);
  assert.equal(journey.journeyStep("inTransit"), 3);
  assert.equal(journey.journeyStep("completed"), 4);
  assert.equal(journey.canOfferRemoval(order({ towTruckDriverId: 5, paymentStatus: 1 })), true);
  assert.equal(journey.canOfferRemoval(order({ towTruckDriverId: 5, status: 3 })), true);
  assert.equal(journey.canOfferRemoval(order({ towTruckDriverId: 5, status: 4 })), false);
  assert.equal(journey.canOfferRemoval(order({ towTruckDriverId: 5, status: 5 })), false);
  assert.equal(journey.canOfferRemoval(order({})), false);
});

test("duration range formats to Arabic text ≤ 100 chars and parses back", () => {
  const ranges = [
    { from: 1, fromUnit: "day", to: 2, toUnit: "day" },
    { from: 30, fromUnit: "minute", to: 1, toUnit: "hour" },
    { from: 3, fromUnit: "hour", to: 3, toUnit: "hour" },
  ];
  assert.equal(journey.formatDurationRange(ranges[0]), "من 1 إلى 2 يوم");
  assert.equal(journey.formatDurationRange(ranges[1]), "من 30 دقيقة إلى 1 ساعة");
  assert.equal(journey.formatDurationRange(ranges[2]), "3 ساعة");
  for (const range of ranges) {
    const text = journey.formatDurationRange(range);
    assert.ok(text.length <= 100);
    assert.deepEqual(journey.parseDurationRange(text), range);
  }
  assert.equal(journey.parseDurationRange("30 دقيقة تقريبًا"), null);
  assert.deepEqual(journey.parseDurationRange("من ١ إلى ٢ يوم"), ranges[0]);
});

test("duration validation rejects zero, non-integers and reversed ranges", () => {
  const ok = { from: 1, fromUnit: "hour", to: 2, toUnit: "hour" };
  assert.equal(journey.durationRangeError(ok), null);
  assert.equal(journey.durationRangeError({ ...ok, from: 0 }), "durationNumbers");
  assert.equal(journey.durationRangeError({ ...ok, to: 1000 }), "durationNumbers");
  assert.equal(journey.durationRangeError({ ...ok, from: 1.5 }), "durationNumbers");
  assert.equal(journey.durationRangeError({ ...ok, from: 3 }), "durationOrder");
  assert.equal(
    journey.durationRangeError({ from: 90, fromUnit: "minute", to: 1, toUnit: "hour" }),
    "durationOrder",
  );
  assert.equal(
    journey.durationRangeError({ from: 59, fromUnit: "minute", to: 1, toUnit: "hour" }),
    null,
  );
});

test("map uses only validated coordinates and builds a key-free directions link", () => {
  const o = order({});
  const a = journey.mappablePoint(o.origin);
  const b = journey.mappablePoint(o.destination);
  assert.deepEqual(a, { lat: 24.76, lng: 46.71 });
  assert.equal(
    journey.mappablePoint(order({ addressLatitude: 0, addressLongitude: 0 }).origin),
    null,
  );
  assert.equal(
    journey.mappablePoint(order({ addressLatitude: null, addressLongitude: null }).origin),
    null,
  );
  const km = journey.straightLineKm(a, b);
  assert.ok(km > 7 && km < 10, `unexpected km ${km}`);
  const url = new URL(journey.googleDirectionsUrl(a, b));
  assert.equal(url.origin + url.pathname, "https://www.google.com/maps/dir/");
  assert.equal(url.searchParams.get("origin"), "24.76,46.71");
  assert.equal(url.searchParams.get("destination"), "24.69,46.68");
  assert.ok(!url.search.includes("key="));
});

test("workspace page mounts the single redesigned workspace; old components are gone", () => {
  const page = read(`${dir}pages/TowTruckOrderWorkspacePage.tsx`);
  assert.ok(page.includes('from "../components/TowTruckOrderWorkspace"'));
  assert.equal((page.match(/<TowTruckOrderWorkspace\b/g) || []).length, 1);
  for (const removed of [
    "TowTruckIntraCityWorkspace",
    "TowTruckInterCityWorkspace",
    "TowTruckUnknownServiceFallback",
    "TowTruckDispatch",
    "TowTruckDriverOperations",
    "TowTruckDriverDispatchSection",
    "TowTruckInterCityDispatchSection",
    "TowTruckDecisionEvidence",
    "TowTruckOperationalSummary",
    "TowTruckSupportingInformationSheet",
    "TowTruckWorkspaceHeader",
    "TowTruckDetail",
  ]) {
    assert.ok(!fs.existsSync(path.join(root, `${dir}components/${removed}.tsx`)), removed);
    assert.ok(!new RegExp(`\\b${removed}\\b`).test(page), `page still references ${removed}`);
  }
});

test("offer card keeps the guarded assignment flow: GET review, confirm, then PUT", () => {
  const card = read(`${dir}components/TowTruckOfferCard.tsx`);
  assert.ok(card.includes("useInitialAssignment(order.id)"));
  assert.ok(card.includes("staleTime: 0"), "review must re-read the order and driver");
  assert.ok(card.includes("dispatchSnapshot(latest) !== dispatchSnapshot(order)"));
  assert.equal((card.match(/assignment\.submit\(/g) || []).length, 1, "one PUT call site");
  const submitAt = card.indexOf("assignment.submit(");
  assert.ok(
    card.lastIndexOf("const confirmSend", submitAt) >
      card.lastIndexOf("const startReview", submitAt),
  );
  assert.ok(card.includes("assignment.check()") && card.includes("assignment.dismiss()"));
  assert.ok(
    card.includes("className={`tow-ws-card tow-ws-action"),
    "action card is highlighted via CSS",
  );
  assert.ok(card.includes('"is-actionable"'));
});

test("driver picker shows account status only, never invented availability", () => {
  const picker = read(`${dir}components/TowTruckDriverPickerDialog.tsx`);
  assert.ok(picker.includes("canSelectDriver(driver)"));
  assert.ok(picker.includes("useTowTruckDrivers(page, open)"));
  assert.ok(!/متصل|online|available/i.test(ar.wsDriverActive + en.wsDriverActive));
  assert.ok(!/متصل/.test(ar.wsNoDriverHint));
});

test("map dialog reuses the existing Google Maps loader and has a fallback", () => {
  const map = read(`${dir}components/TowTruckRouteMapDialog.tsx`);
  assert.ok(map.includes("useGooglePlacesApi({ enabled: hasOpened"), "script waits for opening");
  assert.ok(map.includes("createRouteMapSession("), "one reusable map per route");
  assert.ok(map.includes("<MapContainer"), "Leaflet fallback when Google is unavailable");
  assert.ok(map.includes('rel="noopener noreferrer"'));
  assert.ok(!map.includes("import.meta.env"), "key is read only by the shared config");
});

test("highlight CSS respects reduced motion; ar/en workspace keys are complete", () => {
  const css = read(`${dir}towTruck.css`);
  assert.match(css, /\.tow-ws-action\.is-actionable\s*\{/);
  assert.match(css, /prefers-reduced-motion: no-preference\)\s*\{\s*\.tow-ws-action-chip::before/);
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const key of Object.keys(ar).filter((k) => k.startsWith("ws"))) {
    assert.ok(ar[key].trim() && en[key].trim(), key);
    assert.deepEqual(ar[key].match(/{{[^}]+}}/g)?.sort(), en[key].match(/{{[^}]+}}/g)?.sort(), key);
  }
  for (const stage of [
    "prepare",
    "awaitingPayment",
    "paymentFailed",
    "paymentUnverified",
    "paid",
    "refunded",
    "inTransit",
    "completed",
    "cancelled",
    "unknown",
  ]) {
    assert.ok(ar[`wsStage_${stage}`] && ar[`wsStageText_${stage}`], stage);
  }
});

console.log(`PASS ${passed} order workspace checks (offline; no live mutations, no browser)`);
