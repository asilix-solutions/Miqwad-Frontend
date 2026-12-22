/**
 * @file check-dealer-registration.cjs
 * @description Offline regression checks for dealer signup
 * (POST /api/auth/register/dealer) and the generic provider signup
 * (POST /api/auth/register). Transpiles the real TS modules in memory,
 * stubs transport, no network, no browser.
 * Covers: per-step validation mirroring backend regexes/lengths, conditional
 * VAT, input normalizers (IBAN, phone, Arabic digits), composed national
 * address, wire body (vatNumber only when Registered, identityNumber
 * spelling, normalized IBAN/phone), explicit role 3/4 and no Dealer on the
 * generic endpoint, email OTP verify/resend paths, and server-error →
 * field/step routing.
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
const format = load("src/modules/auth/register/dealer/dealerRegisterFormat.ts");
const serverErrors = load("src/modules/auth/register/dealer/dealerServerErrors.ts");
const { GENERIC_REGISTER_ROLE } = load("src/modules/auth/register/providerRole.ts");
const { authApi } = load("src/modules/auth/api/authApi.ts");

const valid = {
  ...schema.DEALER_REGISTER_DEFAULTS,
  fullName: "Khalid Test",
  email: "dealer@example.com",
  phone: "500000001",
  password: "Passw0rd!",
  confirmPassword: "Passw0rd!",
  identityNumber: "",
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
  termsOfServiceAccepted: true,
};

const stepIssues = (index, values) => {
  const r = schema.DEALER_STEP_SCHEMAS[index].safeParse(values);
  return r.success ? [] : r.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
};
const fieldsOf = (index, values) => stepIssues(index, values).map((s) => s.split(":")[0]);

async function main() {
  // ── Per-step validation mirrors the backend ───────────────────────────────
  for (let i = 0; i < schema.DEALER_STEP_SCHEMAS.length; i += 1) {
    assert.deepEqual(stepIssues(i, valid), [], `step ${i} accepts a valid dealer`);
  }
  assert.equal(schema.DEALER_STEPS.length, 5);
  assert.deepEqual(
    schema.DEALER_STEPS.map((s) => s.key),
    ["account", "business", "address", "bank", "review"],
  );

  // Password mismatch is reported together with other account errors.
  assert.deepEqual(fieldsOf(0, { ...valid, fullName: "", confirmPassword: "Other1!x" }).sort(), [
    "confirmPassword",
    "fullName",
  ]);
  assert.ok(fieldsOf(0, { ...valid, password: "password1!" }).includes("password"), "needs upper");
  assert.ok(fieldsOf(0, { ...valid, password: "Password1" }).includes("password"), "needs special");
  assert.ok(fieldsOf(0, { ...valid, phone: "0500000001" }).includes("phone"));
  assert.ok(fieldsOf(0, { ...valid, fullName: "x".repeat(101) }).includes("fullName"));
  assert.ok(fieldsOf(0, { ...valid, identityNumber: "1".repeat(21) }).includes("identityNumber"));
  assert.deepEqual(fieldsOf(0, { ...valid, identityNumber: "" }), [], "identity number optional");

  // Business & tax: CR exactly 10 digits; VAT only when Registered.
  assert.ok(
    fieldsOf(1, { ...valid, commercialRegister: "123456789" }).includes("commercialRegister"),
  );
  assert.ok(
    fieldsOf(1, { ...valid, taxRegistrationStatus: null }).includes("taxRegistrationStatus"),
  );
  assert.ok(
    fieldsOf(1, { ...valid, vatNumber: "" }).includes("vatNumber"),
    "VAT required when registered",
  );
  for (const bad of ["200000000000003", "300000000000002", "30000000000003", "3000000000000003"]) {
    assert.ok(
      fieldsOf(1, { ...valid, vatNumber: bad }).includes("vatNumber"),
      `VAT ${bad} rejected`,
    );
  }
  assert.deepEqual(fieldsOf(1, { ...valid, taxRegistrationStatus: 2, vatNumber: "" }), []);
  assert.deepEqual(fieldsOf(1, { ...valid, taxRegistrationStatus: 2, vatNumber: "junk" }), []);
  // VAT error shows alongside other business errors.
  assert.deepEqual(fieldsOf(1, { ...valid, companyName: "", vatNumber: "" }).sort(), [
    "companyName",
    "vatNumber",
  ]);

  // National address exact digit lengths.
  assert.ok(fieldsOf(2, { ...valid, buildingNumber: "123" }).includes("buildingNumber"));
  assert.ok(fieldsOf(2, { ...valid, postalCode: "1234" }).includes("postalCode"));
  assert.ok(fieldsOf(2, { ...valid, additionalNumber: "12345" }).includes("additionalNumber"));
  assert.ok(fieldsOf(2, { ...valid, street: "x".repeat(151) }).includes("street"));

  // Bank: Saudi IBAN.
  assert.ok(fieldsOf(3, { ...valid, iban: "SA" }).includes("iban"));
  assert.ok(fieldsOf(3, { ...valid, iban: "GB0380000000608010167519" }).includes("iban"));
  assert.ok(
    fieldsOf(3, { ...valid, bankAccountHolderName: "x".repeat(201) }).includes(
      "bankAccountHolderName",
    ),
  );
  assert.ok(
    fieldsOf(4, { ...valid, termsOfServiceAccepted: false }).includes("termsOfServiceAccepted"),
  );

  // ── Normalizers ──────────────────────────────────────────────────────────
  assert.equal(format.normalizeIban("sa03 8000 0000 6080 1016 7519"), "SA0380000000608010167519");
  assert.equal(
    format.normalizeIban("SA٠٣ 8000-0000 6080 1016 7519 99"),
    "SA0380000000608010167519",
  );
  assert.equal(
    format.formatIbanForDisplay("SA0380000000608010167519"),
    "SA03 8000 0000 6080 1016 7519",
  );
  assert.equal(format.formatIbanForDisplay("SA03800"), "SA03 800");
  assert.equal(format.sanitizeLocalMobile("+966 50 000 0001"), "500000001");
  assert.equal(format.sanitizeLocalMobile("0500000001"), "500000001");
  assert.equal(format.sanitizeLocalMobile("٠٥٠٠٠٠٠٠٠١"), "500000001");
  assert.equal(format.sanitizeDigits("١٢a3٤٥٦", 4), "1234");
  assert.equal(
    format.composeNationalAddress({
      buildingNumber: "1234",
      street: "طريق الملك فهد",
      district: "العليا",
      city: "الرياض",
      postalCode: "12345",
      additionalNumber: "5678",
    }),
    "1234 طريق الملك فهد، العليا، الرياض 12345 - إضافي: 5678، المملكة العربية السعودية",
  );

  // ── Wire body: Registered dealer ─────────────────────────────────────────
  calls.length = 0;
  const res = await authApi.registerDealer({ ...valid, iban: "sa03 8000 0000 6080 1016 7519" });
  assert.equal(res.email, valid.email);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/auth/register/dealer");
  const reg = calls[0].body;
  assert.equal(reg.phoneNumber, "00966500000001");
  assert.match(reg.phoneNumber, /^009665\d{8}$/);
  assert.equal(reg.taxRegistrationStatus, 1);
  assert.equal(reg.vatNumber, "300000000000003");
  assert.equal(reg.iban, "SA0380000000608010167519");
  assert.equal("identityNumber" in reg, false, "empty identity number omitted");
  assert.equal("idenityNumber" in reg, false, "old misspelling never sent");
  assert.equal("role" in reg, false, "dealer endpoint takes no role");
  assert.equal(reg.termsOfServiceAccepted, true);
  for (const key of [
    "companyName",
    "commercialRegister",
    "city",
    "district",
    "street",
    "buildingNumber",
    "postalCode",
    "additionalNumber",
    "bankName",
    "bankAccountHolderName",
  ]) {
    assert.equal(typeof reg[key], "string", `${key} sent`);
  }

  // ── Wire body: Not-registered dealer ─────────────────────────────────────
  calls.length = 0;
  await authApi.registerDealer({
    ...valid,
    taxRegistrationStatus: 2,
    vatNumber: "300000000000003",
    identityNumber: " 1012345678 ",
  });
  const notReg = calls[0].body;
  assert.equal(notReg.taxRegistrationStatus, 2);
  assert.equal("vatNumber" in notReg, false, "VAT value never sent when Not registered");
  assert.equal(notReg.identityNumber, "1012345678");

  // ── Generic endpoint: explicit role, never Dealer ────────────────────────
  assert.deepEqual(GENERIC_REGISTER_ROLE, { workshop: 3, scrap: 4 });
  for (const [providerType, role] of [
    ["workshop", 3],
    ["scrap", 4],
  ]) {
    calls.length = 0;
    await authApi.registerProvider({
      providerType,
      companyName: "Shop",
      email: "w@example.com",
      phone: "500000002",
      password: "Passw0rd!",
      confirmPassword: "Passw0rd!",
      termsOfServiceAccepted: true,
    });
    assert.equal(calls[0].url, "/auth/register");
    assert.equal(calls[0].body.role, role, `${providerType} sends role ${role}`);
  }

  // ── Email OTP: dealer verify/resend paths (old /auth/verify-email-otp is 404) ──
  calls.length = 0;
  await authApi.verifyEmailOtp({ email: "d@example.com", otp: "123456" });
  await authApi.resendEmailOtp({ email: "d@example.com" });
  assert.deepEqual(calls, [
    { url: "/auth/register/dealer/verify", body: { email: "d@example.com", otp: "123456" } },
    { url: "/auth/register/dealer/resend-otp", body: { email: "d@example.com" } },
  ]);

  const configs = load("src/modules/auth/register/config/index.ts");
  assert.deepEqual(Object.keys(configs.providerRegisterConfigs).sort(), ["scrap", "workshop"]);

  // ── Server error routing ─────────────────────────────────────────────────
  const v400 = serverErrors.resolveDealerServerError(
    new AppError("Validation failed", "ERR", 400, undefined, [
      "IBAN must be a Saudi IBAN: SA followed by 22 digits, without spaces.",
      "Postal code must be exactly 5 digits.",
      "Something unexpected.",
    ]),
  );
  assert.equal(v400.messages.length, 3, "every message kept for the summary");
  assert.deepEqual(
    v400.fieldErrors.map((e) => e.field),
    ["iban", "postalCode"],
  );
  assert.equal(v400.targetStep, 2, "earliest step with a mapped field (address)");

  const c409Email = serverErrors.resolveDealerServerError(
    new AppError("البريد الإلكتروني مستخدم بالفعل", "ERR", 409),
  );
  assert.deepEqual(c409Email.fieldErrors, [
    { field: "email", message: "البريد الإلكتروني مستخدم بالفعل" },
  ]);
  assert.equal(c409Email.targetStep, 0);

  const cases = [
    ["Phone number is already used.", "phone", 0],
    ["رقم الجوال مستخدم من قبل", "phone", 0],
    ["Company name is already registered.", "companyName", 1],
    ["اسم المنشأة مستخدم مسبقاً", "companyName", 1],
    ["VAT number is already used.", "vatNumber", 1],
    ["الرقم الضريبي مستخدم مسبقاً", "vatNumber", 1],
    ["Commercial register is already used.", "commercialRegister", 1],
    ["السجل التجاري مسجل مسبقاً", "commercialRegister", 1],
    ["VAT number is required when the business is VAT registered.", "vatNumber", 1],
    ["الرمز البريدي يجب أن يكون 5 أرقام", "postalCode", 2],
    ["رقم الآيبان غير صحيح", "iban", 3],
  ];
  for (const [message, field, stepIndex] of cases) {
    const r = serverErrors.resolveDealerServerError(new AppError(message, "ERR", 409));
    assert.equal(r.fieldErrors[0]?.field, field, `"${message}" → ${field}`);
    assert.equal(r.targetStep, stepIndex, `"${message}" → step ${stepIndex}`);
  }

  const unknown = serverErrors.resolveDealerServerError(
    new AppError("Unknown business rule", "ERR", 400),
  );
  assert.deepEqual(unknown.fieldErrors, []);
  assert.equal(unknown.targetStep, schema.DEALER_REVIEW_STEP_INDEX);
  assert.deepEqual(unknown.messages, ["Unknown business rule"]);

  const network = serverErrors.resolveDealerServerError(
    new AppError("Network Error", "ERR_NETWORK"),
  );
  assert.deepEqual(network.messages, [], "no status → generic failure text");
  assert.equal(network.targetStep, schema.DEALER_REVIEW_STEP_INDEX);

  console.log("check-dealer-registration: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
