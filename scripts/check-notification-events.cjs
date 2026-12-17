/**
 * @file check-notification-events.cjs
 * @description Offline checks for the live notifications layer:
 * event → dashboard decision (src/modules/notifications/lib/notificationEvents.ts),
 * text selection (lib/notificationText.ts), duplicate handling
 * (store/notificationsSlice.ts) and ar/en key parity (i18n.ts).
 * Contract: backend "Frontend: Notifications reference" (main a3eb13d).
 * Real project TypeScript transpiled in-memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
const aliases = { modules: "src/modules", shared: "src/shared", app: "src/app" };

function resolveTs(base) {
  for (const candidate of [base + ".ts", base + ".tsx", path.join(base, "index.ts")]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Cannot resolve ${base}`);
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
    if (name === "@shared/lib/storage") {
      return { storage: { get: () => null, set: () => undefined }, StorageKeys: {} };
    }
    for (const [alias, dir] of Object.entries(aliases)) {
      if (name.startsWith(`@${alias}/`)) {
        return load(resolveTs(path.join(root, dir, name.slice(alias.length + 2))));
      }
    }
    if (name.startsWith(".")) return load(resolveTs(path.resolve(path.dirname(file), name)));
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { decideNotification, normalizeEventName } = load(
  "src/modules/notifications/lib/notificationEvents.ts",
);
const { notificationText } = load("src/modules/notifications/lib/notificationText.ts");
const slice = load("src/modules/notifications/store/notificationsSlice.ts");
const { notificationsAr, notificationsEn } = load("src/modules/notifications/i18n.ts");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

check("quote event alias OrderQuoteReady → OrderWaiting", () => {
  assert.equal(normalizeEventName("OrderQuoteReady"), "OrderWaiting");
  assert.equal(decideNotification("admin", "OrderQuoteReady", { orderId: 5 }).action, "ignore");
});

check("admin: tow NewOrder notifies with deep link; salvage NewOrder ignored", () => {
  const d = decideNotification("admin", "NewOrder", {
    orderId: 77,
    type: 3,
    orderType: 3,
    customerName: "Ali",
    brandName: "Toyota",
    brandModel: "Camry",
    brandYear: 2020,
  });
  assert.equal(d.action, "notify");
  assert.equal(d.item.kind, "towNewOrder");
  assert.equal(d.item.href, "/admin/tow-truck/77");
  assert.equal(d.item.vehicle, "Toyota Camry 2020");
  assert.equal(
    decideNotification("admin", "NewOrder", { orderId: 78, orderType: 2 }).action,
    "ignore",
  );
  // Legacy build: only `type`.
  assert.equal(decideNotification("admin", "NewOrder", { orderId: 79, type: 2 }).action, "ignore");
});

check("admin: OrderCancelled with towTruckDriverId null + InWaiting = driver left", () => {
  const left = decideNotification("admin", "OrderCancelled", {
    orderId: 10,
    orderNumber: "20079",
    status: 1,
    towTruckDriverId: null,
    orderType: 3,
  });
  assert.equal(left.item.kind, "towDriverLeft");
  assert.equal(left.item.tone, "warning");
  const real = decideNotification("admin", "OrderCancelled", { orderId: 10, status: 5 });
  assert.equal(real.item.kind, "towOrderCancelled");
  // Missing key is NOT "driver left".
  const noKey = decideNotification("admin", "OrderCancelled", { orderId: 10, status: 1 });
  assert.equal(noKey.item.kind, "towOrderCancelled");
});

check("admin: TripArrived (legacy duplicate) ignored, TripArrivedAtPickup notifies", () => {
  assert.equal(
    decideNotification("admin", "TripArrived", { orderId: 3, tripId: 9 }).action,
    "ignore",
  );
  const d = decideNotification("admin", "TripArrivedAtPickup", {
    orderId: 3,
    tripId: 9,
    driverName: "Saad",
  });
  assert.equal(d.item.kind, "towArrivedPickup");
  assert.equal(d.item.driverName, "Saad");
});

check("admin: TripCancelled splits by cancelledByDriver", () => {
  assert.equal(
    decideNotification("admin", "TripCancelled", { orderId: 4, cancelledByDriver: true }).item.kind,
    "towTripCancelledByDriver",
  );
  assert.equal(
    decideNotification("admin", "TripCancelled", { orderId: 4, cancelledByDriver: false }).item
      .kind,
    "towTripCancelledByAdmin",
  );
});

check("admin: OrderShipped refreshes silently; driver/customer-only events ignored", () => {
  assert.deepEqual(decideNotification("admin", "OrderShipped", { orderId: 6, status: "Shipped" }), {
    action: "refresh",
    orderId: "6",
    orderType: "tow",
  });
  for (const ev of ["OrderAssigned", "OrderUnassigned", "NewRequestQuotation", "OrderWaiting"]) {
    assert.equal(decideNotification("admin", ev, { orderId: 6 }).action, "ignore", ev);
  }
});

check("admin: payload without a valid orderId is ignored", () => {
  assert.equal(decideNotification("admin", "OrderPaid", { orderId: 0 }).action, "ignore");
  assert.equal(decideNotification("admin", "OrderPaid", null).action, "ignore");
});

check("scrap: salvage NewOrder → part request deep link; tow NewOrder ignored", () => {
  const d = decideNotification("scrap", "NewOrder", {
    orderId: 12,
    orderType: 2,
    piecesName: "Mirror",
    brandName: "Kia",
  });
  assert.equal(d.item.kind, "salvageNewOrder");
  assert.equal(d.item.href, "/provider/scrap/part-requests/12");
  assert.equal(d.item.pieces, "Mirror");
  assert.equal(
    decideNotification("scrap", "NewOrder", { orderId: 12, orderType: 3 }).action,
    "ignore",
  );
  assert.equal(decideNotification("scrap", "OrderPaid", { orderId: 12 }).action, "ignore");
});

check("dealer/workshop: only TestNotification", () => {
  for (const audience of ["dealer", "workshop"]) {
    assert.equal(decideNotification(audience, "NewOrder", { orderId: 1 }).action, "ignore");
    const d = decideNotification(audience, "TestNotification", {
      type: "test",
      title: "T",
      message: "M",
      sentAt: "2026-12-17T08:00:00Z",
    });
    assert.equal(d.item.kind, "test");
  }
});

const t = (key, params = {}) => {
  const parts = key.replace(/^notifications\./, "").split(".");
  let node = notificationsEn;
  for (const p of parts) node = node?.[p];
  assert.equal(typeof node, "string", `missing key ${key}`);
  return node.replace(/\{\{(\w+)\}\}/g, (_, k) => params[k] ?? "");
};

check("text: server title/body win; local text otherwise, with/without number", () => {
  const base = { id: "x", sentAt: "", isRead: false, dedupeKey: "k", event: "OrderPaid" };
  const server = notificationText(
    { ...base, kind: "towPaid", tone: "success", serverTitle: "S", serverBody: "B" },
    t,
  );
  assert.deepEqual(server, { title: "S", body: "B" });
  const local = notificationText(
    { ...base, kind: "towPaid", tone: "success", orderNumber: "20079", amount: 1234.5 },
    t,
  );
  // "#20079" is wrapped in LRI…PDI so it never flips to "20079#" in Arabic.
  assert.equal(local.body, "The customer paid 1,234.50 SAR for order \u2066#20079\u2069.");
  const serverAr = notificationText(
    { ...base, kind: "towPaid", tone: "success", serverTitle: "S", serverBody: "الطلب #20079." },
    t,
  );
  assert.equal(serverAr.body, "الطلب \u2066#20079\u2069.");
  const completed = notificationText({ ...base, kind: "towCompleted", tone: "success" }, t);
  assert.equal(completed.body, "Delivery was confirmed and the order is complete.");
  for (const kind of [
    "towNewOrder",
    "towAccepted",
    "towArrivedPickup",
    "towLoaded",
    "towConfirmationRequested",
    "towTripCancelledByDriver",
    "towTripCancelledByAdmin",
    "towDriverLeft",
    "towOrderCancelled",
    "salvageNewOrder",
    "test",
  ]) {
    notificationText({ ...base, kind, tone: "info", orderNumber: "1", driverName: "D" }, t);
    notificationText({ ...base, kind, tone: "info" }, t);
  }
});

check("slice: duplicate delivery within the window is dropped; cap and unread count", () => {
  const reducer = slice.default;
  let state = reducer(undefined, { type: "init" });
  const item = (id, key, sentAt) => ({
    id,
    kind: "towPaid",
    tone: "success",
    event: "OrderPaid",
    dedupeKey: key,
    sentAt,
    isRead: false,
  });
  state = reducer(state, slice.notificationReceived(item("a", "k1", "2026-12-17T08:00:00Z")));
  state = reducer(state, slice.notificationReceived(item("b", "k1", "2026-12-17T08:00:20Z")));
  assert.equal(state.items.length, 1);
  state = reducer(state, slice.notificationReceived(item("c", "k1", "2026-12-17T08:05:00Z")));
  assert.equal(state.items.length, 2);
  state = reducer(state, slice.markRead("a"));
  assert.equal(state.unreadCount, 1);
  for (let i = 0; i < 120; i += 1) {
    state = reducer(
      state,
      slice.notificationReceived(item(`n${i}`, `u${i}`, "2026-12-17T09:00:00Z")),
    );
  }
  assert.equal(state.items.length, 100);
  assert.equal(state.unreadCount, 100);
});

check("i18n: ar and en notification keys in parity", () => {
  const keys = (obj, prefix = "") =>
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === "object" ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    );
  assert.deepEqual(keys(notificationsAr).sort(), keys(notificationsEn).sort());
});

console.log(`\n${passed} checks passed`);
