/**
 * @file check-auth-session.cjs
 * @description Offline regression checks for the shared axios client: which 401
 * ends the session and which one only refuses a request, plus the phone sign-in
 * path. Transpiles the real TS modules in memory; no network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const axios = req("axios");
const cache = new Map();

let redirects;
const store = new Map();
globalThis.window = {
  location: { pathname: "/admin/orders", assign: (to) => redirects.push(to) },
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  },
};

function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = fs
    .readFileSync(path.resolve(root, file), "utf8")
    .replaceAll("import.meta.env", "({})");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const local = (name) => {
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith("@modules/")) return load(`src/modules/${name.slice(9)}.ts`);
    if (name.startsWith("."))
      return load(path.relative(root, `${path.resolve(root, path.dirname(file), name)}.ts`));
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { apiClient } = load("src/shared/lib/axios.ts");

const TOKEN = "maqwad.accessToken";
let requests;
function respond(status, data) {
  apiClient.defaults.adapter = async (config) => {
    requests.push(`${config.method} ${config.baseURL}${config.url}`);
    const response = { status, data, headers: {}, config, statusText: "" };
    if (status < 400) return response;
    throw new axios.AxiosError("failed", "ERR", config, null, response);
  };
}
const failure = (url, config) => apiClient.get(url, config).catch((error) => error);
const refusal = { success: false, message: "This item is not yours", data: null, errors: null };

const checks = {
  "401 with an empty body ends the session": async () => {
    respond(401, "");
    const error = await failure("/Orders");
    assert.equal(error.status, 401);
    assert.equal(store.has(TOKEN), false);
    assert.deepEqual(redirects, ["/login"]);
  },
  "401 with a message keeps the session and passes the message on": async () => {
    respond(401, refusal);
    const error = await failure("/attachments/5");
    assert.equal(error.message, refusal.message);
    assert.equal(error.status, 401);
    assert.equal(store.get(TOKEN), "token");
    assert.deepEqual(redirects, []);
    assert.equal(requests.length, 1);
  },
  "a file download refused with a message keeps the session": async () => {
    respond(401, new Blob([JSON.stringify(refusal)], { type: "application/json" }));
    await failure("/finance/export", { responseType: "blob" });
    assert.equal(store.get(TOKEN), "token");
    assert.deepEqual(redirects, []);
  },
  "a file download with an empty 401 ends the session": async () => {
    respond(401, new Blob([]));
    await failure("/finance/export", { responseType: "blob" });
    assert.deepEqual(redirects, ["/login"]);
  },
  "a 401 page that is not JSON ends the session": async () => {
    respond(401, "<html>Unauthorized</html>");
    await failure("/Orders");
    assert.deepEqual(redirects, ["/login"]);
  },
  "phone sign-in posts to /api/auth/phone/login": async () => {
    respond(200, { success: true, message: "OTP sent", data: null, errors: null });
    const { authApi } = load("src/modules/auth/api/authApi.ts");
    await authApi.phoneLogin({ phoneNumber: "512345678" });
    assert.deepEqual(requests, ["post /api/auth/phone/login"]);
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    redirects = [];
    requests = [];
    store.clear();
    store.set(TOKEN, "token");
    try {
      await run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n`, error);
    }
  }
  console.log(`${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
