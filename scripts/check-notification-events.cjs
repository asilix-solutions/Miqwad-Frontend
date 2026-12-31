/**
 * @file check-notification-events.cjs
 * @description Offline checks for the live notifications layer:
 * event → dashboard decision (src/modules/notifications/lib/notificationEvents.ts),
 * text selection (lib/notificationText.ts), duplicate handling
 * (store/notificationsSlice.ts) and ar/en key parity (i18n.ts).
 * Contract: backend docs "Notifications reference" (docs site v2.0.2, 2026-12-31).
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

const { HUB_EVENTS, decideNotification, normalizeEventName } = load(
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
    scope: "tow",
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

check("every dashboard: TestNotification is shown", () => {
  for (const audience of ["admin", "scrap", "dealer", "workshop"]) {
    const d = decideNotification(audience, "TestNotification", {
      type: "test",
      title: "T",
      message: "M",
      sentAt: "2026-12-17T08:00:00Z",
    });
    assert.equal(d.item.kind, "test");
  }
});

check("admin: spare-parts NewOrder (§2.9) → orders page deep link, not a tow order", () => {
  const d = decideNotification("admin", "NewOrder", {
    orderId: 501,
    orderNumber: "30001",
    type: 1,
    orderType: 1,
    totalPrice: 250,
    title: "New Spare Parts Order",
    body: "A new spare parts order #30001 was placed (250 SAR).",
  });
  assert.equal(d.item.kind, "sparePartsNewOrder");
  assert.equal(d.item.href, "/admin/orders?order=501");
  assert.equal(d.item.amount, 250);
  assert.equal(d.scope, "spareParts");
  // Tow NewOrder still goes to the tow workspace.
  assert.equal(
    decideNotification("admin", "NewOrder", { orderId: 7, orderType: 3 }).item.href,
    "/admin/tow-truck/7",
  );
});

check("admin: OrderWaitingForDriver, RefundFailed, AccountRegistered (§2.11–2.13)", () => {
  const w = decideNotification("admin", "OrderWaitingForDriver", {
    orderId: 8,
    orderNumber: "20090",
    orderType: 3,
    minutesWaiting: 15,
  });
  assert.equal(w.item.kind, "towWaitingForDriver");
  assert.equal(w.item.href, "/admin/tow-truck/8");
  const r = decideNotification("admin", "RefundFailed", {
    orderId: 9,
    orderType: 3,
    amount: 120,
    chargeId: "ch_1",
  });
  assert.equal(r.item.kind, "refundFailed");
  assert.equal(r.item.href, "/admin/tow-truck/9");
  const basket = decideNotification("admin", "RefundFailed", { amount: 80, chargeId: "ch_2" });
  assert.equal(basket.item.kind, "refundFailed");
  assert.equal(basket.item.href, undefined);
  assert.equal(basket.scope, "none");
  const reg = decideNotification("admin", "AccountRegistered", {
    userId: 44,
    fullName: "Ali",
    role: 2,
  });
  assert.equal(reg.item.kind, "accountRegistered");
  assert.equal(reg.item.href, "/admin/users/44");
  assert.equal(reg.scope, "registration");
});

check(
  "dealer: NewOrder / OrderCancelled / OrderDeleted / invoice / payouts (§2.8, 2.9, 2.14, 2.15)",
  () => {
    const n = decideNotification("dealer", "NewOrder", {
      orderId: 501,
      orderNumber: "30001",
      type: 1,
      itemsCount: 2,
    });
    assert.equal(n.item.kind, "dealerNewOrder");
    assert.equal(n.item.href, "/provider/dealer/orders/501");
    assert.equal(n.item.itemsCount, 2);
    assert.equal(
      decideNotification("dealer", "NewOrder", { orderId: 5, orderType: 3 }).action,
      "ignore",
    );
    const c = decideNotification("dealer", "OrderCancelled", {
      orderId: 501,
      orderType: 1,
      status: 5,
    });
    assert.equal(c.item.kind, "dealerOrderCancelled");
    const del = decideNotification("dealer", "OrderDeleted", {
      orderId: 501,
      orderNumber: "30001",
    });
    assert.equal(del.item.kind, "dealerOrderDeleted");
    assert.equal(del.item.href, undefined);
    const inv = decideNotification("dealer", "DealerInvoiceIssued", {
      invoiceId: 77,
      invoiceNumber: "INV-1",
      orderNumber: "30001",
      totalPrice: 115,
    });
    assert.equal(inv.item.href, "/provider/dealer/invoices/77");
    assert.equal(inv.scope, "dealerInvoice");
    const pay = decideNotification("dealer", "PayoutRecorded", { payoutId: 3, amount: 900 });
    assert.equal(pay.item.kind, "payoutRecorded");
    assert.equal(pay.item.href, "/provider/dealer/dues");
    const voided = decideNotification("dealer", "PayoutVoided", {
      payoutId: 3,
      amount: 900,
      voidReason: "wrong account",
    });
    assert.equal(voided.item.kind, "payoutVoided");
    assert.equal(voided.item.note, "wrong account");
    // Tow-only events never reach dealers.
    assert.equal(decideNotification("dealer", "OrderPaid", { orderId: 1 }).action, "ignore");
  },
);

check(
  "workshop/scrap: subscriptions; workshop rating; chat hidden link only where chat exists",
  () => {
    for (const audience of ["workshop", "scrap"]) {
      for (const [ev, kind] of [
        ["SubscriptionActivated", "subscriptionActivated"],
        ["SubscriptionExpiring", "subscriptionExpiring"],
        ["SubscriptionExpired", "subscriptionExpired"],
      ]) {
        const d = decideNotification(audience, ev, { subscriptionId: 2, endDate: "2027-01-01" });
        assert.equal(d.item.kind, kind);
        assert.equal(d.item.href, `/provider/${audience}/subscription`);
      }
      const chat = decideNotification(audience, "NewChatMessage", {
        messageId: 1,
        conversationId: 9,
        senderName: "Sara",
      });
      assert.equal(chat.item.href, `/provider/${audience}/conversations`);
    }
    assert.equal(
      decideNotification("dealer", "NewChatMessage", { messageId: 2, conversationId: 9 }).item.href,
      undefined,
    );
    const rating = decideNotification("workshop", "RatingReceived", { ratingId: 1, rating: 5 });
    assert.equal(rating.item.kind, "ratingReceived");
    assert.equal(rating.item.rating, 5);
    assert.equal(decideNotification("scrap", "RatingReceived", { ratingId: 1 }).action, "ignore");
    assert.equal(decideNotification("dealer", "SubscriptionExpired", {}).action, "ignore");
  },
);

check("account events: deactivation signs out with the note; others notify", () => {
  const d = decideNotification("dealer", "AccountDeactivated", { userId: 5, note: "late docs" });
  assert.equal(d.signOut, true);
  assert.equal(d.item.note, "late docs");
  for (const ev of ["AccountActivated", "PasswordChanged", "PhoneNumberChanged"]) {
    const n = decideNotification("workshop", ev, { userId: 5, changedAt: "2026-12-22T08:00:00Z" });
    assert.equal(n.action, "notify", ev);
    assert.equal(n.signOut, undefined, ev);
  }
});

const t = (key, params = {}) => {
  const parts = key.replace(/^notifications\./, "").split(".");
  let node = notificationsEn;
  for (const p of parts) node = node?.[p];
  assert.equal(typeof node, "string", `missing key ${key}`);
  return node.replace(/\{\{(\w+)\}\}/g, (_, k) => params[k] ?? "");
};

check("ServiceUpdated (§2.17): every provider is told, linked to their own products", () => {
  const rename = (oldValue, newValue) => ({
    serviceId: 114,
    serviceName: newValue,
    title: "تم تحديث خدمة",
    body: `تم تعديل الخدمة '${oldValue}' التي تقدمها:\nالاسم: من '${oldValue}' إلى '${newValue}'`,
    changes: [{ field: "name", oldValue, newValue }],
  });
  for (const [audience, href] of [
    ["dealer", "/provider/dealer/products"],
    ["scrap", "/provider/scrap/parts"],
    ["workshop", undefined],
    ["admin", "/admin/names"],
  ]) {
    const d = decideNotification(audience, "ServiceUpdated", rename("أ", "ب"));
    assert.equal(d.action, "notify", audience);
    assert.equal(d.item.kind, "catalogNameUpdated");
    assert.equal(d.item.href, href);
    assert.equal(d.scope, "catalogName");
    // All lines of the server body survive.
    assert.equal(notificationText(d.item, t).body.split("\n").length, 2);
  }
  // The hub must subscribe to it, or nothing above ever runs.
  assert.ok(HUB_EVENTS.includes("ServiceUpdated"));
  const key = (from, to) =>
    decideNotification("dealer", "ServiceUpdated", rename(from, to)).item.dedupeKey;
  assert.equal(key("أ", "ب"), key("أ", "ب"));
  assert.notEqual(key("أ", "ب"), key("ب", "أ"));
  assert.equal(decideNotification("dealer", "ServiceUpdated", {}).action, "ignore");
});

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
    "towWaitingForDriver",
    "refundFailed",
    "accountRegistered",
    "sparePartsNewOrder",
    "dealerNewOrder",
    "dealerOrderCancelled",
    "dealerOrderDeleted",
    "invoiceIssued",
    "payoutRecorded",
    "payoutVoided",
    "subscriptionActivated",
    "subscriptionExpiring",
    "subscriptionExpired",
    "ratingReceived",
    "chatMessage",
    "accountActivated",
    "accountDeactivated",
    "passwordChanged",
    "phoneChanged",
    "catalogNameUpdated",
    "test",
  ]) {
    notificationText(
      {
        ...base,
        kind,
        tone: "info",
        orderNumber: "1",
        driverName: "D",
        amount: 10,
        itemsCount: 2,
        rating: 4,
        personName: "P",
        note: "N",
        catalogName: "C",
      },
      t,
    );
    notificationText({ ...base, kind, tone: "info" }, t);
  }
  const dealer = notificationText(
    { ...base, kind: "dealerNewOrder", tone: "info", orderNumber: "30001", itemsCount: 3 },
    t,
  );
  assert.equal(
    dealer.body,
    "You have a new order \u2066#30001\u2069. Items: 3. Please prepare it for shipping.",
  );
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
