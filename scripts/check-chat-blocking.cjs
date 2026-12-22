/**
 * @file check-chat-blocking.cjs
 * @description Offline regression checks for blocking users in conversations.
 * Transpiles the real TS modules in memory, stubs transport, no network.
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
let respond;

function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const request = (method) => async (url, a, b) => {
    const config = method === "get" ? a : b;
    calls.push({ method, url, config });
    return { data: { success: true, data: respond(url, config) } };
  };
  const local = (name) => {
    if (name === "@shared/lib/axios")
      return { apiClient: { get: request("get"), post: request("post") } };
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { AppError } = load("src/shared/types/api.ts");
const { resolveBlockState, mayAlreadyBeDone } = load("src/modules/chat/lib/blockState.ts");
const { serverRejectionReason } = load("src/modules/chat/lib/chatErrors.ts");
const { mapConversationPage, mapDetail } = load("src/modules/chat/lib/chatAdapter.ts");
const { chatApi } = load("src/modules/chat/api/chatApi.ts");

const summary = (extra) => ({
  conversationId: 1,
  receiverId: 45,
  receiverName: "Test",
  phoneNumber: "",
  lastMessage: null,
  date: null,
  unreadCount: 0,
  ...extra,
});
const mine = [{ userId: 45, name: "Test" }];

const checks = {
  "no flag and not in my list means no block": () =>
    assert.equal(resolveBlockState({ peerId: 45, isBlocked: false }, []), "none"),
  "a listed user is blocked by me, even before the flag refreshes": () => {
    assert.equal(resolveBlockState({ peerId: 45, isBlocked: true }, mine), "byMe");
    assert.equal(resolveBlockState({ peerId: 45, isBlocked: false }, mine), "byMe");
  },
  "flagged but not listed means the peer blocked me": () =>
    assert.equal(resolveBlockState({ peerId: 46, isBlocked: true }, mine), "byPeer"),
  "the owner of a block is never guessed without the list": () =>
    assert.equal(resolveBlockState({ peerId: 45, isBlocked: true }, undefined), "unknown"),
  "isBlocked is mapped on summaries and details": () => {
    assert.equal(mapConversationPage([summary({ isBlocked: true })]).items[0].isBlocked, true);
    const detail = mapDetail({ ...summary({ isBlocked: true }), messages: [] });
    assert.equal(detail.conversation.isBlocked, true);
  },
  "a server without isBlocked does not break the chat": () =>
    assert.equal(mapConversationPage([summary()]).items[0].isBlocked, false),
  "block and unblock post to the user id without automatic 401 replay": async () => {
    respond = () => null;
    calls.length = 0;
    await chatApi.blockUser(45);
    await chatApi.unblockUser(45);
    assert.deepEqual(
      calls.map((c) => [c.method, c.url, c.config._retry]),
      [
        ["post", "/Conversations/block/45", true],
        ["post", "/Conversations/unblock/45", true],
      ],
    );
  },
  "every page of blocked users is read": async () => {
    calls.length = 0;
    respond = (_url, { params }) => ({
      items: [{ blockedUserId: params.PageNumber, blockedUserName: null, blockedAt: "2026-12-01" }],
      totalPages: 3,
    });
    const users = await chatApi.listBlockedUsers();
    assert.deepEqual(
      users.map((u) => u.userId),
      [1, 2, 3],
    );
    assert.equal(calls.length, 3);
  },
  "an empty blocked list (0 pages, null items) is valid": async () => {
    respond = () => ({ items: null, totalPages: 0 });
    assert.deepEqual(await chatApi.listBlockedUsers(), []);
  },
  "only 409 on block and 404 on unblock are checked against the list": () => {
    const status = (code) => new AppError("x", "X", code);
    assert.equal(mayAlreadyBeDone("block", status(409)), true);
    assert.equal(mayAlreadyBeDone("unblock", status(404)), true);
    assert.equal(mayAlreadyBeDone("block", status(404)), false);
    assert.equal(mayAlreadyBeDone("unblock", status(500)), false);
  },
  "only a definite server reason is shown to the user": () => {
    assert.equal(serverRejectionReason(new AppError("سبب", "X", 400)), "سبب");
    assert.equal(serverRejectionReason(new AppError("oops", "X", 500)), undefined);
    assert.equal(serverRejectionReason(new AppError("Network Error")), undefined);
    assert.equal(
      serverRejectionReason(new AppError("Request failed with status code 400", "X", 400)),
      undefined,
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
  console.log(`${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
