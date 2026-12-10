/**
 * @file check-admin-add-dealer.cjs
 * @description Offline regression checks for the admin "Add dealer" page
 * (POST /api/Users, role 2, nested `dealer`). Transpiles the real TS modules
 * in memory, stubs transport, no network, no browser.
 * Covers: admin step schemas (no password, optional phone, same business /
 * address / bank rules as signup), wire body for a Registered and a
 * Not-registered dealer (vatNumber only when Registered, normalized IBAN and
 * phone, no top-level address/city, optional fields omitted), 409 routing
 * (CR / company / VAT → Business & Tax, email / phone → Account), signup-only
 * fields never mapped on the admin form, and non-dealer roles never sending
 * a `dealer` object.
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

const okEnvelope = (data) => ({ data: { success: true, message: "ok", data, errors: null } });

function record(url, body) {
  calls.push({ url, body });
  return Promise.resolve(
    okEnvelope({ id: 7, fullName: body.fullName, email: body.email, userRole: 2 }),
  );
}

function resolveFile(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Module missing: ${base}`);
}

function load(file) {
  file = resolveFile(path.resolve(root, file));
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name === "@shared/lib/axios") {
      const client = {
        post: (url, body) => record(url, body),
        get: () => Promise.resolve({ data: {} }),
      };
      return { apiClient: client, rootApiClient: client };
    }
    for (const alias of ["modules", "shared"]) {
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}`);
    }
    if (name.startsWith(".")) return load(path.resolve(path.dirname(file), name));
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { AppError } = load("src/shared/types/api.ts");
const schema = load("src/modules/auth/register/dealer/dealerRegisterSchema.ts");
const serverErrors = load("src/modules/auth/register/dealer/dealerServerErrors.ts");
const { adminApi } = load("src/modules/admin/api/adminApi.ts");
const { userSchema } = load("src/modules/admin/schemas/userSchema.ts");

const ACCOUNT = 0;
const BUSINESS = 1;
const ADDRESS = 2;
const BANK = 3;
const REVIEW = 4;

const valid = {
  ...schema.DEALER_REGISTER_DEFAULTS,
  fullName: "Khalid Test",
  email: "dealer@example.com",
  phone: "500000001",
  identityNumber: "1012345678",
  companyName: "Test Parts Co",
  commercialRegister: "1010123456",
  taxRegistrationStatus: 1,
  vatNumber: "300000000000003",
  city: "الرياض",
  district: "العليا",
  street: "طريق الملك فهد",
  buildingNumber: "1234",
  postalCode: "12345",
  additionalNumber: "5678",
  bankName: "SNB",
  bankAccountHolderName: "Test Parts Co",
  iban: "sa03 8000 0000 6080 1016 7519",
};

const issues = (index, values) => {
  const r = schema.ADMIN_DEALER_STEP_SCHEMAS[index].safeParse(values);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
};

const toRequest = (v) => ({
  fullName: v.fullName,
  email: v.email,
  phone: v.phone,
  identityNumber: v.identityNumber,
  dealer: v,
});

async function main() {
  // ── Steps & schemas ──────────────────────────────────────────────────────
  assert.deepEqual(
    schema.ADMIN_DEALER_STEPS.map((s) => s.key),
    ["account", "business", "address", "bank", "review"],
  );
  assert.equal(schema.ADMIN_DEALER_STEP_SCHEMAS.length, schema.ADMIN_DEALER_STEPS.length);
  const adminFields = schema.ADMIN_DEALER_STEPS.flatMap((s) => s.fields);
  for (const f of ["password", "confirmPassword", "termsOfServiceAccepted"]) {
    assert.ok(!adminFields.includes(f), `admin form has no ${f}`);
  }
  // Business / address / bank are the very same definitions as signup.
  for (const i of [BUSINESS, ADDRESS, BANK]) {
    assert.equal(schema.ADMIN_DEALER_STEPS[i], schema.DEALER_STEPS[i]);
    assert.equal(schema.ADMIN_DEALER_STEP_SCHEMAS[i], schema.DEALER_STEP_SCHEMAS[i]);
  }

  const normalizedIban = { ...valid, iban: "SA0380000000608010167519" };
  for (let i = 0; i < schema.ADMIN_DEALER_STEP_SCHEMAS.length; i += 1) {
    assert.deepEqual(issues(i, normalizedIban), [], `valid dealer passes step ${i}`);
  }
  assert.deepEqual(issues(ACCOUNT, { ...valid, password: "", confirmPassword: "" }), []);
  assert.deepEqual(issues(ACCOUNT, { ...valid, phone: "" }), [], "phone optional");
  assert.deepEqual(issues(ACCOUNT, { ...valid, identityNumber: "" }), [], "identity optional");
  assert.deepEqual(issues(ACCOUNT, { ...valid, phone: "40000000" }), ["phone"]);
  assert.deepEqual(issues(ACCOUNT, { ...valid, email: "bad" }), ["email"]);
  assert.deepEqual(issues(ACCOUNT, { ...valid, fullName: "x".repeat(101) }), ["fullName"]);
  assert.deepEqual(issues(BUSINESS, { ...valid, commercialRegister: "123" }), [
    "commercialRegister",
  ]);
  assert.deepEqual(issues(BUSINESS, { ...valid, vatNumber: "" }), ["vatNumber"]);
  assert.deepEqual(issues(BUSINESS, { ...valid, vatNumber: "400000000000003" }), ["vatNumber"]);
  assert.deepEqual(issues(BUSINESS, { ...valid, taxRegistrationStatus: 2, vatNumber: "" }), []);
  assert.deepEqual(issues(BUSINESS, { ...valid, taxRegistrationStatus: null }), [
    "taxRegistrationStatus",
  ]);
  assert.deepEqual(issues(ADDRESS, { ...valid, buildingNumber: "123" }), ["buildingNumber"]);
  assert.deepEqual(issues(ADDRESS, { ...valid, postalCode: "1234" }), ["postalCode"]);
  assert.deepEqual(issues(BANK, { ...valid, iban: "SA03800000006080101675" }), ["iban"]);

  // ── Wire body: Registered dealer ─────────────────────────────────────────
  calls.length = 0;
  const created = await adminApi.createDealer(toRequest(valid));
  assert.equal(created.id, 7, "data.id unwrapped from the envelope");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/Users");
  const body = calls[0].body;
  assert.equal(body.role, 2);
  assert.equal(body.phoneNumber, "00966500000001");
  assert.equal(body.identityNumber, "1012345678");
  for (const k of ["address", "city", "password", "confirmPassword", "termsOfServiceAccepted"]) {
    assert.ok(!(k in body), `no top-level ${k}`);
  }
  assert.deepEqual(body.dealer, {
    companyName: "Test Parts Co",
    commercialRegister: "1010123456",
    taxRegistrationStatus: 1,
    vatNumber: "300000000000003",
    city: "الرياض",
    district: "العليا",
    street: "طريق الملك فهد",
    buildingNumber: "1234",
    postalCode: "12345",
    additionalNumber: "5678",
    bankName: "SNB",
    bankAccountHolderName: "Test Parts Co",
    iban: "SA0380000000608010167519",
  });

  // ── Wire body: Not-registered dealer, optional fields empty ─────────────
  calls.length = 0;
  await adminApi.createDealer(
    toRequest({
      ...valid,
      taxRegistrationStatus: 2,
      vatNumber: "300000000000003", // typed earlier, then switched to Not registered
      phone: "",
      identityNumber: "  ",
    }),
  );
  const nr = calls[0].body;
  assert.equal(nr.dealer.taxRegistrationStatus, 2);
  assert.ok(!("vatNumber" in nr.dealer), "vatNumber not sent when Not registered");
  assert.ok(!("phoneNumber" in nr), "empty phone not sent");
  assert.ok(!("identityNumber" in nr), "empty identity number not sent");

  // ── Server errors on the admin steps ─────────────────────────────────────
  const steps = schema.ADMIN_DEALER_STEPS;
  const cases = [
    ["Commercial register is already used.", "commercialRegister", BUSINESS],
    ["السجل التجاري مستخدم مسبقاً", "commercialRegister", BUSINESS],
    ["Company name is already registered.", "companyName", BUSINESS],
    ["الرقم الضريبي مستخدم مسبقاً", "vatNumber", BUSINESS],
    ["البريد الإلكتروني مستخدم بالفعل", "email", ACCOUNT],
    ["Phone number is already used.", "phone", ACCOUNT],
    ["رقم الآيبان غير صحيح", "iban", BANK],
  ];
  for (const [message, field, step] of cases) {
    const r = serverErrors.resolveDealerServerError(new AppError(message, "ERR", 409), steps);
    assert.equal(r.fieldErrors[0]?.field, field, `"${message}" → ${field}`);
    assert.equal(r.targetStep, step, `"${message}" → step ${step}`);
    assert.deepEqual(r.messages, [message], "message kept for the summary");
  }
  // A signup-only field (password) is never mapped on the admin form.
  const pw = serverErrors.resolveDealerServerError(
    new AppError("Password is required.", "ERR", 400),
    steps,
  );
  assert.deepEqual(pw.fieldErrors, []);
  assert.equal(pw.targetStep, REVIEW);
  const flat = serverErrors.resolveDealerServerError(
    new AppError("Validation failed", "ERR", 400, undefined, [
      "Postal code must be exactly 5 digits.",
      "Dealer details are required.",
    ]),
    steps,
  );
  assert.equal(flat.messages.length, 2);
  assert.equal(flat.targetStep, ADDRESS);

  // ── Non-dealer roles never send `dealer` ─────────────────────────────────
  calls.length = 0;
  await adminApi.createAdmin({
    fullName: "Admin",
    email: "a@example.com",
    phoneNumber: "00966500000009",
    city: "الرياض",
    address: "x",
    role: 1,
  });
  assert.equal(calls[0].body.role, 1);
  assert.ok(!("dealer" in calls[0].body), "admin create sends no dealer object");
  const dealerInMockDialog = userSchema.safeParse({
    type: "dealer",
    companyName: "Shop",
    email: "d@example.com",
    phoneNumber: "500000001",
    password: "secret1",
  });
  assert.equal(
    dealerInMockDialog.success,
    false,
    "generic Add-user dialog no longer creates dealers",
  );

  console.log("check-admin-add-dealer: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
