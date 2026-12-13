/** Offline regression checks: real workflow/API modules, stubbed transport, no network. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const cache = new Map();
let hookMocks;
let transport = () => {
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
    if (hookMocks?.[name]) return hookMocks[name];
    if (name === "@app/i18n") return { default: { language: "ar" }, language: "ar" };
    if (name === "@shared/lib/axios")
      return {
        apiClient: {
          defaults: {
            transformResponse: [(data) => (typeof data === "string" ? JSON.parse(data) : data)],
          },
          get: (...args) => transport("GET", ...args),
          put: (...args) => transport("PUT", ...args),
          patch: (...args) => transport("PATCH", ...args),
          delete: (...args) => transport("DELETE", ...args),
        },
      };
    for (const alias of ["modules", "shared"])
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name) + ".ts");
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}
const { AppError } = load("src/shared/types/api.ts");
const { adaptTowTruck } = load("src/modules/tow-truck/lib/towTruckModel.ts");
const {
  submitDriverOperation: submit,
  recoverDriverOperation: recover,
  driverSnapshot,
  noteSchema,
  driverOperationAuthorized: allowed,
  dismissDriverOperationLock: dismissLock,
} = load("src/modules/tow-truck/lib/driverOperations.ts");
const guards = load("src/modules/tow-truck/lib/driverOperationGuards.ts");
const { confirmMutation } = load("src/shared/lib/confirmedMutation.ts");
const { ordersApi } = load("src/modules/orders/api/ordersApi.ts");
const { adminApi, activateUser, deactivateUser } = load("src/modules/admin/api/adminApi.ts");
const { QueryClient } = req("@tanstack/react-query");
const rawOrder = {
  id: 19,
  orderNumber: "REQ-19",
  orderType: 3,
  status: 2,
  towTruckServiceType: 2,
  paymentStatus: 1,
  paymentMethod: 3,
  towTruckDriverId: 15,
  towTruckDriverFullName: "Driver",
  userId: 22,
  subtotal: 150,
  discountAmount: 0,
  totalPrice: 150,
  duration: "30 minutes",
};
const driver = { id: "15", fullName: "Driver", role: 5, isActive: true };
function fixture(kind = "remove", options = {}) {
  let raw = { ...rawOrder, ...options.raw },
    user = { ...driver, isActive: kind !== "activate", ...options.user };
  let state = options.state ?? { phase: "idle" },
    sent = 0,
    orderReads = 0,
    userReads = 0,
    journal = null;
  const events = [];
  const proposal = {
    kind,
    orderId: "19",
    driverId: "15",
    driverName: "Driver",
    orderNumber: "REQ-19",
    snapshot: kind === "remove" ? adaptTowTruck(raw).operationSnapshot : driverSnapshot(user),
    note: "  operational review  ",
    riskConfirmed: options.risk ?? true,
  };
  const d = {
    get: () => state,
    set: (value) => {
      state = value;
    },
    authorized: () => true,
    conflict: () => false,
    readOrder: async () => {
      orderReads++;
      events.push("order");
      return adaptTowTruck(raw);
    },
    readDriver: async () => {
      userReads++;
      events.push("user");
      return { ...user };
    },
    mark: (op) => {
      journal = { ...op };
      events.push("mark");
    },
    clear: () => {
      journal = null;
      events.push("clear");
    },
    invalidate: async () => {
      events.push("invalidate");
    },
    send: async (op, note) => {
      sent++;
      events.push(op.kind);
      assert.equal(op.driverId, "15");
      assert.notEqual(op.driverId, String(raw.userId));
      if (op.kind === "remove") {
        assert.equal(note, undefined);
        raw = { ...raw, towTruckDriverId: null, status: 1 };
      } else {
        if (op.kind === "deactivate") assert.equal(note, "operational review");
        else assert.equal(note, undefined);
        user = { ...user, isActive: op.kind === "activate" };
      }
    },
    ...options.deps,
  };
  return {
    d,
    proposal,
    get state() {
      return state;
    },
    get sent() {
      return sent;
    },
    get journal() {
      return journal;
    },
    get raw() {
      return raw;
    },
    get user() {
      return user;
    },
    get orderReads() {
      return orderReads;
    },
    get userReads() {
      return userReads;
    },
    events,
    changeOrder: (change) => {
      raw = { ...raw, ...change };
    },
    changeUser: (change) => {
      user = { ...user, ...change };
    },
  };
}
const cases = [];
const test = (name, fn) => cases.push([name, fn]);
for (const kind of ["remove", "activate", "deactivate"]) {
  test(`${kind}: acknowledgment + authoritative GET required; no financial or assignment side effect`, async () => {
    const f = fixture(kind);
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 1);
    assert.equal(f.state.phase, "success");
    assert.equal(f.journal, null);
    assert.ok(f.events.indexOf("mark") < f.events.indexOf(kind));
    assert.ok(
      f.events.lastIndexOf(kind) < f.events.lastIndexOf(kind === "remove" ? "order" : "user"),
    );
    assert.equal(f.raw.totalPrice, 150);
    assert.equal(f.raw.paymentStatus, 1);
    if (kind !== "remove") assert.equal(f.raw.towTruckDriverId, 15);
    if (kind === "remove") assert.equal(f.user.isActive, true);
  });
  test(`${kind}: double click and same confirmation replay send once`, async () => {
    const f = fixture(kind);
    await Promise.all([submit(f.d, f.proposal), submit(f.d, f.proposal)]);
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 1);
  });
  test(`${kind}: fresh permission loss and concurrent initial assignment prevent send`, async () => {
    for (const key of ["authorized", "conflict"]) {
      const f = fixture(kind);
      let checks = 0;
      f.d[key] = () => (++checks === 1 ? key === "authorized" : key !== "authorized");
      await submit(f.d, f.proposal);
      assert.equal(f.sent, 0);
    }
  });
  test(`${kind}: timeout: removal remains locked; account recovery retains existing policy`, async () => {
    const f = fixture(kind);
    let sends = 0;
    f.d.send = async () => {
      sends++;
      throw new AppError("hidden", "TIMEOUT");
    };
    await submit(f.d, f.proposal);
    assert.equal(sends, 1);
    assert.equal(f.state.phase, kind === "remove" ? "uncertain" : "retryable");
    await submit(f.d, f.proposal);
    assert.equal(sends, 1);
    await submit(f.d, { ...f.proposal });
    assert.equal(sends, kind === "remove" ? 1 : 2);
  });
  test(`${kind}: ambiguous failure + failed GET locks retry and GET recovery observes result`, async () => {
    const f = fixture(kind),
      read = kind === "remove" ? "readOrder" : "readDriver",
      original = f.d[read];
    let failed = false,
      sends = 0;
    f.d[read] = async () => {
      if (failed) throw new Error("offline");
      return original();
    };
    f.d.send = async () => {
      sends++;
      failed = true;
      throw new Error("offline");
    };
    await submit(f.d, f.proposal);
    assert.equal(f.state.phase, "uncertain");
    assert.ok(f.journal);
    await submit(f.d, { ...f.proposal });
    assert.equal(sends, 1);
    failed = false;
    if (kind === "remove") f.changeOrder({ towTruckDriverId: null });
    else f.changeUser({ isActive: kind === "activate" });
    await recover(f.d);
    assert.equal(sends, 1);
    assert.equal(f.state.phase, kind === "remove" ? "uncertain" : "observed");
    assert.equal(!!f.journal, kind === "remove");
  });
  test(`${kind}: acknowledged success + failed/stale GET remains accepted and cannot resend`, async () => {
    const f = fixture(kind);
    let accepted = false,
      sends = 0;
    const read = kind === "remove" ? "readOrder" : "readDriver",
      original = f.d[read];
    f.d.send = async () => {
      accepted = true;
      sends++;
    };
    f.d[read] = async () => {
      if (accepted) throw new Error("offline");
      return original();
    };
    await submit(f.d, f.proposal);
    assert.equal(f.state.phase, "accepted");
    assert.equal(f.state.message, "opsRefreshFailed");
    await submit(f.d, { ...f.proposal });
    assert.equal(sends, 1);
    f.d[read] = original;
    await recover(f.d);
    assert.equal(f.state.phase, "accepted");
    assert.equal(f.state.message, "opsAwaitingRead");
    assert.equal(sends, 1);
  });
  test(`${kind}: known 400/401/403/404/409/422 and success:false stay rejected`, async () => {
    for (const status of [400, 401, 403, 404, 409, 422, undefined]) {
      const f = fixture(kind);
      f.d.send = async () => {
        throw new AppError("untrusted", status ? "REJECTED" : "OP_REJECTED", status);
      };
      await submit(f.d, f.proposal);
      assert.equal(f.state.phase, "rejected");
      assert.equal(f.journal, null);
      if (![401, 403].includes(status)) assert.ok(f.events.includes("invalidate"));
      assert.equal(f.raw.towTruckDriverId, 15);
      assert.equal(f.user.isActive, kind !== "activate");
    }
  });
  test(`${kind}: no preflight GET means no mutation; durable marker must succeed`, async () => {
    const f = fixture(kind);
    f.d[kind === "remove" ? "readOrder" : "readDriver"] = async () => {
      throw new Error("offline");
    };
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 0);
    assert.equal(f.state.message, "opsPreflightFailed");
    const g = fixture(kind);
    g.d.mark = () => {
      throw new Error("storage denied");
    };
    await submit(g.d, g.proposal);
    assert.equal(g.sent, 0);
    assert.equal(g.state.message, "opsStorage");
  });
  test(`${kind}: permission revoked after send prevents recovery GET`, async () => {
    const f = fixture(kind);
    const send = f.d.send;
    f.d.send = async (...args) => {
      await send(...args);
      f.d.authorized = () => false;
    };
    await submit(f.d, f.proposal);
    assert.equal(f.state.phase, "accepted");
    assert.equal(f.state.message, "opsForbidden");
    assert.equal(f.orderReads + f.userReads, 1);
  });
}
test("paid/unknown removal remains possible with stronger acknowledgment; numeric 2 resolves to Paid", async () => {
  for (const paymentStatus of ["Paid", 2, 3, 4, null, undefined, "invalid"]) {
    const f = fixture("remove", { raw: { paymentStatus } });
    assert.equal(
      adaptTowTruck(f.raw).removalPayment,
      paymentStatus === "Paid" || paymentStatus === 2 ? "paid" : "unknown",
    );
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 1);
    const g = fixture("remove", { raw: { paymentStatus }, risk: false });
    await submit(g.d, g.proposal);
    assert.equal(g.sent, 0);
    assert.equal(g.state.message, "opsRiskRequired");
  }
});
test("unassigned, zero, missing driver identity and non-tow order cannot be removed", async () => {
  for (const towTruckDriverId of [null, 0, undefined, -1, "15"]) {
    const f = fixture("remove", { raw: { towTruckDriverId } });
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 0);
  }
  const f = fixture();
  f.changeOrder({ orderType: 1 });
  await submit(f.d, f.proposal);
  assert.equal(f.sent, 0);
});
test("invalid order/account IDs are rejected without reads", async () => {
  for (const key of ["driverId", "orderId"])
    for (const value of ["0", "-1", "01", "NaN", "9007199254740992"]) {
      const f = fixture();
      f.proposal[key] = value;
      await submit(f.d, f.proposal);
      assert.equal(f.sent, 0);
      assert.equal(f.orderReads, 0);
    }
});
test("driver/payment/order status/quote changes invalidate removal confirmation", async () => {
  for (const change of [
    { towTruckDriverId: 16 },
    { paymentStatus: 2 },
    { status: 4 },
    { totalPrice: 200 },
    { duration: "changed" },
    { id: 20 },
  ]) {
    const f = fixture();
    f.changeOrder(change);
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 0);
    assert.equal(f.state.message, "opsChanged");
  }
});
test("timeout + different driver never removes the replacement", async () => {
  const f = fixture();
  let sends = 0;
  f.d.send = async () => {
    sends++;
    f.changeOrder({ towTruckDriverId: 16 });
    throw new Error("timeout");
  };
  await submit(f.d, f.proposal);
  assert.equal(sends, 1);
  assert.equal(f.state.message, "r2UncertainFinality");
  assert.equal(f.state.phase, "uncertain");
});
test("financial changes are presented from GET with a warning; never overwritten", async () => {
  const f = fixture();
  const send = f.d.send;
  f.d.send = async (...args) => {
    await send(...args);
    f.changeOrder({ totalPrice: 120, paymentStatus: 2 });
  };
  await submit(f.d, f.proposal);
  assert.equal(f.state.financialWarning, true);
  assert.equal(f.raw.totalPrice, 120);
  assert.equal(f.raw.paymentStatus, 2);
});
test("removal: driver gone is success even if the backend keeps Ready/Shipped (order #20079 case)", async () => {
  for (const status of [2, 3]) {
    const f = fixture();
    f.d.send = async () => {
      f.changeOrder({ towTruckDriverId: null, status });
    };
    await submit(f.d, f.proposal);
    assert.equal(f.state.phase, "success", `status ${status}`);
    assert.equal(f.state.message, "opsRemovedStatusNotWaiting");
    assert.equal(f.journal, null, "no lock remains");
  }
  // Payment changed by the server during removal: shown, but not a lock.
  const g = fixture();
  g.d.send = async () => {
    g.changeOrder({ towTruckDriverId: null, status: 1, paymentStatus: 2 });
  };
  await submit(g.d, g.proposal);
  assert.equal(g.state.phase, "observed");
  assert.equal(g.state.financialWarning, true);
  assert.equal(g.journal, null);
  // A stale accepted journal can be cleared without sending anything.
  const h = fixture();
  h.d.send = async () => {};
  await submit(h.d, h.proposal);
  assert.equal(h.state.phase, "accepted");
  const sentBefore = h.sent;
  dismissLock(h.d);
  assert.equal(h.state.phase, "idle");
  assert.equal(h.journal, null);
  assert.equal(h.sent, sentBefore);
});
test("role, identity, unknown account state or concurrently changed status block account operations", async () => {
  for (const kind of ["activate", "deactivate"])
    for (const change of [
      { role: 1 },
      { id: "22" },
      { isActive: undefined },
      { isActive: "true" },
      { isActive: kind === "activate" },
      { fullName: "changed" },
    ]) {
      const f = fixture(kind);
      f.changeUser(change);
      await submit(f.d, f.proposal);
      assert.equal(f.sent, 0);
      assert.equal(f.state.message, "opsAccountChanged");
    }
});
test("reason is required, trimmed, 1–500 characters; invalid reason never sends PATCH", async () => {
  for (const note of [undefined, "", "   ", "x".repeat(501)]) {
    const f = fixture("deactivate");
    f.proposal.note = note;
    await submit(f.d, f.proposal);
    assert.equal(f.sent, 0);
    assert.equal(f.state.message, "opsReasonInvalid");
  }
  assert.equal(noteSchema.safeParse({ note: "x".repeat(500) }).success, true);
  assert.deepEqual(noteSchema.parse({ note: " reason " }), { note: "reason" });
});
test("permissions separate orders, Users suspend and Users restore, and reject changed actors", () => {
  const user = { id: "2", role: "customer", permissions: ["orders.view", "orders.manage"] };
  assert.equal(allowed("2", user, "remove"), true);
  assert.equal(allowed("2", user, "activate"), false);
  assert.equal(allowed("2", user, "deactivate"), false);
  for (const [kind, permission] of [
    ["activate", "users.restore"],
    ["deactivate", "users.suspend"],
  ]) {
    const account = { ...user, permissions: ["orders.view", "users.view", permission] };
    assert.equal(allowed("2", account, kind), true);
    assert.equal(allowed("2", account, "remove"), false);
    assert.equal(allowed("3", account, kind), false);
    assert.equal(allowed("2", { ...account, permissions: [permission] }, kind), false);
  }
  assert.equal(allowed("2", null, "remove"), false);
  assert.equal(allowed("2", { id: "2", role: "admin" }, "remove"), true);
});
test("transport: DELETE has no body; controlled PATCH uses correct ID/body and opts out of auth replay", async () => {
  const calls = [];
  transport = async (...args) => {
    calls.push(args);
    return { status: 200, data: { success: true, data: null } };
  };
  await ordersApi.removeTowTruckDriver("19");
  await deactivateUser(15, "reason", true);
  await activateUser(15, true);
  assert.deepEqual(calls, [
    ["DELETE", "/Orders/19/tow-truck-driver", { _retry: true }],
    ["PATCH", "/Users/15/deactivate", { note: "reason" }, { _retry: true }],
    ["PATCH", "/Users/15/activate", undefined, { _retry: true }],
  ]);
  calls.length = 0;
  await deactivateUser(15, "reason");
  await activateUser(15);
  assert.equal(calls[0][3], undefined);
  assert.equal(calls[1][3], undefined);
});
test("shared Users read preserves raw role/status; no false active default", async () => {
  for (const isActive of [true, false, undefined, "false"]) {
    transport = async (method, url) => {
      assert.equal(method, "GET");
      assert.equal(url, "/Users/15");
      return {
        status: 200,
        data: { success: true, data: { id: 15, fullName: "Driver", roleId: 5, isActive } },
      };
    };
    const user = await adminApi.getUser("15");
    assert.equal(user.id, "15");
    assert.equal(user.role, 5);
    assert.equal(user.isActive, isActive);
  }
});
test("controlled Users preflight rejects explicit failure even with valid-looking account data", async () => {
  transport = async () => ({
    status: 200,
    data: { success: false, data: { id: 15, roleId: 5, isActive: true } },
  });
  await assert.rejects(() => adminApi.getUser("15", true), AppError);
});
test("success acknowledgment is strict; false/malformed never succeeds, empty 204 works", () => {
  for (const response of [
    { status: 200, data: { success: true, data: null } },
    { status: 204, data: "" },
    { status: 204, data: undefined },
  ])
    assert.doesNotThrow(() => confirmMutation(response));
  for (const response of [
    { status: 200, data: null },
    { status: 200, data: { success: "true" } },
    { status: 200, data: { success: false } },
    { status: 204, data: { success: false } },
    { status: 202, data: { success: true } },
  ])
    assert.throws(() => confirmMutation(response), AppError);
});
test("malformed API acknowledgment enters GET reconciliation, not success or automatic replay", async () => {
  let calls = 0;
  transport = async () => {
    calls++;
    return { status: 200, data: null };
  };
  const f = fixture();
  f.d.send = () => ordersApi.removeTowTruckDriver("19");
  await submit(f.d, f.proposal);
  assert.equal(calls, 1);
  assert.equal(f.state.phase, "uncertain");
});
test("5xx and network failures never bypass GET reconciliation", async () => {
  for (const status of [500, 502, 503, undefined]) {
    const f = fixture();
    f.d.send = async () => {
      throw new AppError("hidden", "SERVER", status);
    };
    await submit(f.d, f.proposal);
    assert.equal(f.orderReads, 2);
    assert.equal(f.state.phase, "uncertain");
  }
});
test("conflict refreshes a changed order while retaining rejection; failed refresh is distinguished", async () => {
  const f = fixture();
  f.d.send = async () => {
    f.changeOrder({ towTruckDriverId: 16 });
    throw new AppError("hidden", "CONFLICT", 409);
  };
  await submit(f.d, f.proposal);
  assert.equal(f.orderReads, 2);
  assert.equal(f.state.phase, "rejected");
  assert.equal(f.state.message, "opsConflict");
  const g = fixture();
  g.d.send = async () => {
    g.d.readOrder = async () => {
      throw new Error("offline");
    };
    throw new AppError("hidden", "CONFLICT", 409);
  };
  await submit(g.d, g.proposal);
  assert.equal(g.state.phase, "rejected");
  assert.equal(g.state.refreshFailed, true);
});
function memoryStorage() {
  const values = new Map();
  return {
    get length() {
      return values.size;
    },
    key: (i) => [...values.keys()][i] ?? null,
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
}
test("minimal operation journal survives reload; corrupted entries lock safely", () => {
  global.sessionStorage = memoryStorage();
  const op = { kind: "remove", orderId: "19", driverId: "15" };
  guards.writeDriverJournal("2", op);
  assert.equal(guards.readDriverJournal("2").phase, "uncertain");
  assert.equal(guards.removalHistory("2", "19"), true);
  guards.writeDriverJournal("2", { ...op, acknowledged: true });
  assert.equal(guards.readDriverJournal("2").phase, "accepted");
  const data = JSON.parse(sessionStorage.getItem(guards.driverOperationMarker("2")));
  assert.deepEqual(Object.keys(data).sort(), ["acknowledged", "driverId", "kind", "orderId"]);
  sessionStorage.setItem(guards.driverOperationMarker("2"), "broken");
  assert.equal(guards.readDriverJournal("2").message, "opsRecoveryMissing");
  sessionStorage = memoryStorage();
  sessionStorage.getItem = () => {
    throw new Error("blocked");
  };
  assert.equal(guards.readDriverJournal("2").phase, "uncertain");
});
test("shared actor lock spans requests and account/removal actions; initial assignment cannot race", async () => {
  global.sessionStorage = memoryStorage();
  const qc = new QueryClient();
  assert.equal(guards.driverOperationBlocks(qc, "2"), false);
  qc.setQueryData(guards.driverOperationKey("2"), { phase: "busy" });
  assert.equal(guards.driverOperationBlocks(qc, "2"), true);
  assert.equal(guards.driverOperationBlocks(qc, "3"), false);
  qc.setQueryData(guards.driverOperationKey("2"), { phase: "idle" });
  guards.writeDriverJournal("2", { kind: "deactivate", orderId: "19", driverId: "15" });
  assert.equal(guards.driverOperationBlocks(qc, "2"), true);
  assert.equal(guards.initialOperationBlocks(qc, "2"), false);
  qc.setQueryData(["tow-truck-assignment-outcome", "2", "20"], { phase: "busy" });
  assert.equal(guards.initialOperationBlocks(qc, "2"), true);
  qc.clear();
  sessionStorage.setItem("miqwad:initial-assignment:2:20", "pending");
  assert.equal(guards.initialOperationBlocks(qc, "2"), true);
  // Order-scoped checks: a pending operation on one order never holds another.
  assert.equal(guards.initialOperationBlocks(qc, "2", "20"), true);
  assert.equal(guards.initialOperationBlocks(qc, "2", "21"), false);
  assert.equal(guards.driverOperationBlocks(qc, "2", "19"), true);
  assert.equal(guards.driverOperationBlocks(qc, "2", "21"), false);
  const f = fixture();
  f.d.conflict = () => guards.initialOperationBlocks(qc, "2");
  await submit(f.d, f.proposal);
  assert.equal(f.sent, 0);
});
test("new operation cannot run concurrently with another operation using the same query state", async () => {
  const f = fixture();
  const second = { ...f.proposal, kind: "deactivate", snapshot: driverSnapshot(driver) };
  await Promise.all([submit(f.d, f.proposal), submit(f.d, second)]);
  assert.equal(f.sent, 1);
  assert.equal(f.user.isActive, true);
});
test("reloaded pending operation reconciles read-only and conservatively flags financial comparison", async () => {
  global.sessionStorage = memoryStorage();
  guards.writeDriverJournal("2", { kind: "remove", orderId: "19", driverId: "15" });
  const f = fixture("remove", {
    state: guards.readDriverJournal("2"),
    raw: { towTruckDriverId: null },
  });
  await recover(f.d);
  assert.equal(f.sent, 0);
  assert.equal(f.state.phase, "uncertain");
  assert.equal(f.state.financialWarning, true);
});
test("AR/EN operation messages are complete and do not advertise availability", () => {
  const { towTruckAr: ar, towTruckEn: en } = load("src/modules/tow-truck/i18n.ts");
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const [key, value] of Object.entries(ar))
    if (key.startsWith("ops")) {
      assert.ok(value.trim());
      assert.ok(en[key].trim());
    }
  assert.match(en.opsAvailability, /unknown/);
  assert.match(ar.opsAvailability, /غير معروف/);
  const source = fs.readFileSync(
    path.join(root, "src/modules/tow-truck/components/TowTruckDriverOperations.tsx"),
    "utf8",
  );
  assert.ok(source.includes("dir={i18n.dir()}"));
  assert.ok(source.includes("onCloseAutoFocus"));
  assert.ok(source.includes("onEscapeKeyDown"));
});
test("payment status resolution: 1=Pending, 2=Paid, 3=Failed, 4=Refunded; 0/null safe; labels verified", () => {
  const { paymentStatusToI18nKey } = load("src/modules/orders/lib/orderEnums.ts");
  const { towTruckAr, towTruckEn } = load("src/modules/tow-truck/i18n.ts");

  // 1. Numeric 1 resolves to Pending
  const p1 = adaptTowTruck({ ...rawOrder, paymentStatus: 1 });
  assert.equal(p1.paymentStatus, "Pending");
  assert.equal(p1.paymentPending, true);
  assert.equal(p1.removalPayment, "pending");
  assert.equal(paymentStatusToI18nKey(p1.paymentStatus), "orders.paymentStatus.Pending");

  // 2. Numeric 2 resolves to Paid
  const p2 = adaptTowTruck({ ...rawOrder, paymentStatus: 2 });
  assert.equal(p2.paymentStatus, "Paid");
  assert.equal(p2.paymentPending, false);
  assert.equal(p2.removalPayment, "paid");
  assert.equal(paymentStatusToI18nKey(p2.paymentStatus), "orders.paymentStatus.Paid");

  // 3. Numeric 3 resolves to Failed
  const p3 = adaptTowTruck({ ...rawOrder, paymentStatus: 3 });
  assert.equal(p3.paymentStatus, "Failed");
  assert.equal(p3.paymentPending, false);
  assert.equal(p3.removalPayment, "unknown");
  assert.equal(paymentStatusToI18nKey(p3.paymentStatus), "orders.paymentStatus.Failed");

  // 4. Numeric 4 resolves to Refunded
  const p4 = adaptTowTruck({ ...rawOrder, paymentStatus: 4 });
  assert.equal(p4.paymentStatus, "Refunded");
  assert.equal(p4.paymentPending, false);
  assert.equal(p4.removalPayment, "unknown");
  assert.equal(paymentStatusToI18nKey(p4.paymentStatus), "orders.paymentStatus.Refunded");

  // 5. null and 0 handled safely
  for (const emptyVal of [null, 0, undefined]) {
    const pEmpty = adaptTowTruck({ ...rawOrder, paymentStatus: emptyVal });
    assert.equal(pEmpty.paymentStatus, "");
    assert.equal(pEmpty.paymentPending, false);
    assert.equal(pEmpty.removalPayment, "unknown");
  }

  // 6. Unknown values do not crash UI
  for (const unknownVal of [-1, 99, 999, "INVALID", {}, NaN, Infinity]) {
    const pUnk = adaptTowTruck({ ...rawOrder, paymentStatus: unknownVal });
    assert.equal(pUnk.paymentStatus, "");
    assert.equal(pUnk.paymentPending, false);
    assert.equal(pUnk.removalPayment, "unknown");
  }

  // 7. Localized labels in Arabic and English
  assert.equal(towTruckAr.paymentUnknown, "غير مؤكد");
  assert.equal(towTruckEn.paymentUnknown, "Unconfirmed");
  assert.equal(towTruckAr.opsPaid, "مدفوع");
  assert.equal(towTruckEn.opsPaid, "Paid");
  assert.equal(towTruckAr.paymentPaidHint, "تم تأكيد دفع هذا الطلب من الخادم.");
  assert.equal(
    towTruckEn.paymentPaidHint,
    "Payment for this request has been confirmed by the server.",
  );
  assert.equal(towTruckAr.paymentFailedHint, "فشلت عملية الدفع لهذا الطلب.");
  assert.equal(towTruckEn.paymentFailedHint, "Payment for this request has failed.");
  assert.equal(towTruckAr.paymentRefundedHint, "تم استرداد مبلغ هذا الطلب.");
  assert.equal(towTruckEn.paymentRefundedHint, "Payment for this request has been refunded.");

  // 8. Distinction between order status and payment status preserved
  const orderWithStatuses = adaptTowTruck({ ...rawOrder, status: 1, paymentStatus: 2 });
  assert.equal(orderWithStatuses.status, "InWaiting");
  assert.equal(orderWithStatuses.paymentStatus, "Paid");
  assert.notEqual(orderWithStatuses.status, orderWithStatuses.paymentStatus);

  // 9. OrderType query remains 3
  assert.equal(rawOrder.orderType, 3);
  assert.throws(
    () => adaptTowTruck({ ...rawOrder, orderType: 4 }),
    (err) => err.code === "TOW_ORDER_TYPE",
  );
});
function makeCrossOperationHarness() {
  const journal = load("src/modules/tow-truck/lib/cancellationJournal.ts");
  const model = load("src/modules/tow-truck/lib/driverOperations.ts");
  const cancellation = load("src/modules/tow-truck/lib/cancellationModel.ts");
  const entries = new Map(),
    events = [];
  let user = { id: "1", role: "admin", permissions: ["*"] };
  let account = { id: "42", fullName: "Fixture", role: 5, isActive: false };
  const orders = new Map(
    ["105", "106"].map((id) => [
      id,
      {
        id: Number(id),
        orderNumber: "REQ-" + id,
        orderType: 3,
        status: 1,
        paymentStatus: 1,
        towTruckDriverId: 42,
        towTruckDriverFullName: "Fixture",
        userId: 9,
      },
    ]),
  );
  const qc = new QueryClient();
  globalThis.sessionStorage = {
    getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v),
    removeItem: (k) => entries.delete(k),
    get length() {
      return entries.size;
    },
    key: (i) => [...entries.keys()][i] ?? null,
  };
  const runtime = {
    qc,
    get user() {
      return user;
    },
    admin: {
      getUser: async (id) => {
        events.push(["user", id]);
        return { ...account };
      },
      activate: async (id) => {
        events.push(["activate", id]);
        account.isActive = true;
      },
      deactivate: async (id) => {
        events.push(["deactivate", id]);
        account.isActive = false;
      },
    },
    orders: {
      get: async (id) => {
        events.push(["order", id]);
        return { ...orders.get(id) };
      },
      remove: async (id) => {
        events.push(["remove", id]);
        orders.get(id).towTruckDriverId = null;
      },
    },
  };
  hookMocks = {
    "@tanstack/react-query": {
      useQueryClient: () => qc,
      useQuery: (o) => {
        let data = qc.getQueryData(o.queryKey);
        if (data === undefined) {
          data = o.initialData();
          qc.setQueryData(o.queryKey, data);
        }
        return { data };
      },
      useMutation: (o) => ({ mutateAsync: o.mutationFn }),
    },
    "@app/store": {
      store: { getState: () => ({ auth: { user } }) },
      useAppSelector: (f) => f({ auth: { user } }),
    },
    "@modules/admin/api/adminApi": {
      adminApi: runtime.admin,
      activateUser: runtime.admin.activate,
      deactivateUser: runtime.admin.deactivate,
    },
    "@modules/admin/hooks/useAdminQueries": {
      adminKeys: { all: ["admin"], user: (id) => ["admin", id] },
    },
    "@modules/orders/api/ordersApi": {
      ordersApi: { get: runtime.orders.get, removeTowTruckDriver: runtime.orders.remove },
    },
    "@modules/orders/hooks/useOrdersQueries": {
      orderKeys: { all: ["orders"], detail: (id) => ["orders", id] },
    },
  };
  const hookPath = "src/modules/tow-truck/hooks/useDriverOperations.ts";
  cache.delete(path.resolve(root, hookPath));
  const { useDriverOperations } = load(hookPath);
  hookMocks = undefined;
  return {
    qc,
    entries,
    events,
    runtime,
    orders,
    journal,
    guards,
    cancellation,
    model,
    hook: (id) => useDriverOperations(id),
    setUser: (v) => {
      user = v;
    },
    setAccount: (v) => {
      account = { ...account, ...v };
    },
    order: (id) => adaptTowTruck(orders.get(id)),
    proposal: (kind, id = "105") => ({
      kind,
      orderId: id,
      driverId: "42",
      driverName: "Fixture",
      orderNumber: "REQ-" + id,
      snapshot:
        kind === "remove"
          ? adaptTowTruck(orders.get(id)).operationSnapshot
          : model.driverSnapshot(account),
      note: "Operational review",
      riskConfirmed: true,
    }),
    journalDriver: (kind, id = "106") =>
      guards.writeDriverJournal("1", { kind, orderId: id, driverId: "42" }),
    marker: (id, outcome) => journal.writeCancellationJournal("1", id, outcome),
    dispose: () => {
      qc.clear();
      delete globalThis.sessionStorage;
    },
  };
}

async function checkCrossOperationSafety(makeHarness, assert) {
  // The hook and domain code are real; only React scheduling and APIs are stubbed.
  for (const [viewed, recorded] of [
    ["105", "106"],
    ["106", "105"],
    ["105", "105"],
  ]) {
    const h = makeHarness();
    try {
      h.marker(viewed, "pending");
      const marker = h.entries.get(h.journal.cancellationMarker("1", viewed));
      h.journalDriver("remove", recorded);
      h.orders.get(recorded).towTruckDriverId = null;
      const result = await h.hook(viewed).recover();
      assert.deepEqual(h.events, [["order", recorded]]);
      assert.equal(result.phase, "uncertain");
      assert.equal(h.entries.get(h.journal.cancellationMarker("1", viewed)), marker);
    } finally {
      h.dispose();
    }
  }
  for (const changedActor of [false, true]) {
    const h = makeHarness();
    try {
      h.journalDriver("remove");
      const hook = h.hook("105");
      h.setUser({
        id: changedActor ? "2" : "1",
        role: changedActor ? "admin" : "customer",
        permissions: changedActor ? ["*"] : [],
      });
      assert.equal((await hook.recover()).message, "opsForbidden");
      assert.equal(h.events.length, 0);
      assert.ok(h.entries.has(h.guards.driverOperationMarker("1")));
    } finally {
      h.dispose();
    }
  }
  {
    const h = makeHarness();
    try {
      h.journalDriver("remove");
      h.orders.get("106").id = 105;
      assert.equal((await h.hook("105").recover()).phase, "uncertain");
      assert.deepEqual(h.events, [["order", "106"]]);
      assert.ok(h.entries.has(h.guards.driverOperationMarker("1")));
    } finally {
      h.dispose();
    }
  }
  for (const kind of ["activate", "deactivate"]) {
    const h = makeHarness();
    try {
      h.marker("105", "observed");
      h.setAccount({ isActive: kind === "deactivate" });
      const state = h.journal.cancellationState(h.qc, "1", "105");
      assert.equal(state.phase, "success");
      assert.equal(h.journal.cancellationBlocks(h.qc, "1", "105"), true);
      await h.cancellation.submitOrderCancellation(
        {
          actor: "1",
          orderId: "105",
          get: () => state,
          sendCancel: () => assert.fail("Cancellation replay"),
          readOrder: () => assert.fail("Unexpected read"),
        },
        h.order("105"),
      );
      const hook = h.hook("105"),
        proposal = h.proposal(kind);
      assert.equal(hook.mutationConflict(proposal), false);
      assert.equal(hook.mutationConflict({ ...proposal, kind: "remove" }), true);
      const [result] = await Promise.all([hook.submit(proposal), hook.submit(proposal)]);
      assert.equal(result.phase, "success");
      assert.deepEqual(h.events, [
        ["user", "42"],
        [kind, 42],
        ["user", "42"],
      ]);
      assert.equal(h.journal.readCancellationJournal("1", "105").phase, "success");
      assert.equal(h.orders.get("105").towTruckDriverId, 42);
      assert.equal(h.orders.get("105").paymentStatus, 1);
    } finally {
      h.dispose();
    }
  }
  for (const phase of [
    "busy",
    "preflight",
    "checking",
    "accepted",
    "uncertain",
    "readFailed",
    "success",
  ]) {
    for (const kind of ["remove", "activate", "deactivate"]) {
      if (phase === "success" && kind !== "remove") continue;
      const h = makeHarness();
      try {
        h.qc.setQueryData(h.journal.cancellationKey("1", "105"), { phase });
        const hook = h.hook("105"),
          proposal = h.proposal(kind);
        assert.equal(hook.mutationConflict(proposal), true, `${phase}/${kind}`);
        assert.equal((await hook.submit(proposal)).message, "opsMutationConflict");
        assert.equal(h.events.length, 0);
      } finally {
        h.dispose();
      }
    }
  }
  {
    const h = makeHarness();
    try {
      h.marker("105", "pending");
      const hook = h.hook("105"),
        proposal = h.proposal("activate", "106");
      assert.equal(hook.mutationConflict(proposal), false);
      assert.equal((await hook.submit(proposal)).phase, "success");
      assert.equal(h.journal.readCancellationJournal("1", "105").phase, "uncertain");
    } finally {
      h.dispose();
    }
  }
  for (const lock of ["assignment", "driver"]) {
    const h = makeHarness();
    try {
      h.marker("105", "observed");
      // An unresolved assignment holds driver actions on the SAME order only.
      if (lock === "assignment") h.entries.set("miqwad:initial-assignment:1:105", "pending");
      else h.journalDriver("remove");
      const hook = h.hook("105");
      assert.equal(
        lock === "assignment" ? hook.mutationConflict(h.proposal("activate")) : hook.locked,
        true,
      );
      await hook.submit(h.proposal("activate"));
      assert.equal(h.events.length, 0);
    } finally {
      h.dispose();
    }
  }
}
// End F1/F2 scenarios

test("F1/F2: actual hook recovery, shared UI conflict predicate, tombstones and isolation", async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  try {
    await checkCrossOperationSafety(makeCrossOperationHarness, assert);
  } finally {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else delete globalThis.sessionStorage;
  }
  const source = fs.readFileSync(
    path.join(root, "src/modules/tow-truck/components/TowTruckDriverOperations.tsx"),
    "utf8",
  );
  assert.ok(source.includes("operations.mutationConflict("));
  assert.ok(source.includes('t("towTruck.opsMutationConflict")'));
  assert.ok(
    source.includes(
      "disabled={operations.busy || !operations.authorized(operations.state.operation.kind)}",
    ),
  );
});

(async () => {
  for (const [name, fn] of cases) {
    await fn();
    console.log(`PASS ${name}`);
  }
  console.log(`PASS ${cases.length} driver operations checks (offline; no live mutations)`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
