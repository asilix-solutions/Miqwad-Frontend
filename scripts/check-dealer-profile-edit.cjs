/**
 * @file check-dealer-profile-edit.cjs
 * @description Offline checks for editing the dealer's business record
 * (PUT /api/profile/dealer). Transpiles the real TS modules in memory,
 * stubs transport, no network, no browser.
 * Covers: finding stored values the backend refuses, sending only the
 * dealer's changes on top of the latest record, the full wire body, the
 * payout confirmation trigger, rejected envelopes and error → field routing.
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
let reply = { success: true, data: {} };

const send = (method) => (url, body) => {
  calls.push({ method, url, body });
  return Promise.resolve({ data: reply });
};

function load(file) {
  const base = path.resolve(root, file);
  file = [base, `${base}.ts`, `${base}.tsx`].find(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
  if (!file) throw new Error(`Module missing: ${base}`);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name === "@shared/lib/axios") {
      const client = { get: send("GET"), post: send("POST"), put: send("PUT") };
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
const edit = load("src/modules/dealer/lib/businessProfileEdit.ts");
const { dealerProfileApi } = load("src/modules/dealer/api/dealerProfileApi.ts");

const record = {
  companyName: "Test Parts Co",
  commercialRegister: "1010123456",
  taxRegistrationStatus: 1,
  vatNumber: "300000000000003",
  composedAddress: "x",
  city: "الرياض",
  district: "العليا",
  street: "طريق الملك فهد",
  buildingNumber: "4501",
  postalCode: "12211",
  additionalNumber: "5678",
  shortNumber: "RRRD2929",
  latitude: 24.7,
  longitude: 46.6,
  bankName: "SNB",
  bankAccountHolderName: "Test Parts Co",
  iban: "SA03 8000 0000 6080 1016 7519",
};

async function main() {
  const initial = edit.toBusinessEditValues(record);
  assert.deepEqual(edit.invalidBusinessFields(initial), [], "a complete record blocks nothing");

  // An older account: placeholder commercial register, no additional number.
  assert.deepEqual(
    edit.invalidBusinessFields(
      edit.toBusinessEditValues({
        ...record,
        commercialRegister: "string",
        additionalNumber: null,
      }),
    ),
    ["commercialRegister", "additionalNumber"],
  );
  assert.ok(
    edit
      .invalidBusinessFields(edit.toBusinessEditValues({ ...record, vatNumber: null }))
      .includes("vatNumber"),
  );
  assert.equal(edit.invalidBusinessFields(edit.toBusinessEditValues(null)).length, 12);

  // Only real changes count; whitespace and IBAN grouping do not.
  assert.deepEqual(edit.businessChanges(initial, { ...initial, city: " الرياض " }), {});
  const changes = edit.businessChanges(initial, { ...initial, street: "شارع التحلية" });
  assert.deepEqual(changes, { street: "شارع التحلية" });
  assert.equal(edit.changesPayoutAccount(changes), false);
  assert.equal(edit.changesPayoutAccount({ iban: "SA1" }), true);

  // The PUT keeps what was changed elsewhere since the page loaded.
  const newerIban = "SA4420000001234567891234";
  const body = edit.applyBusinessChanges({ ...record, iban: newerIban }, changes);
  assert.deepEqual(body, {
    companyName: "Test Parts Co",
    commercialRegister: "1010123456",
    taxRegistrationStatus: 1,
    vatNumber: "300000000000003",
    city: "الرياض",
    district: "العليا",
    street: "شارع التحلية",
    buildingNumber: "4501",
    postalCode: "12211",
    additionalNumber: "5678",
    bankName: "SNB",
    bankAccountHolderName: "Test Parts Co",
    iban: newerIban,
    shortNumber: "RRRD2929",
    latitude: 24.7,
    longitude: 46.6,
  });
  assert.ok(!("vatNumber" in edit.applyBusinessChanges(record, { taxRegistrationStatus: 2 })));
  assert.equal(edit.applyBusinessChanges(record, { shortNumber: "" }).shortNumber, null);
  assert.throws(() => edit.applyBusinessChanges(null, {}));

  await dealerProfileApi.updateBusinessProfile(body);
  await dealerProfileApi.createBusinessProfile(body);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    ["PUT /profile/dealer", "POST /profile/dealer"],
  );

  // HTTP 200 with success:false is a rejection, routed to its field.
  reply = { success: false, message: "Invalid data.", errors: ["رقم السجل التجاري غير صحيح"] };
  const rejected = await dealerProfileApi.updateBusinessProfile(body).catch((e) => e);
  const failure = edit.resolveBusinessSaveError(rejected);
  assert.equal(failure.banner.titleKey, "providerService.saveError.title");
  assert.deepEqual(failure.fieldErrors, [
    { field: "commercialRegister", message: "رقم السجل التجاري غير صحيح" },
  ]);

  // No response / 5xx: may have been applied. A failed re-read: nothing sent.
  for (const error of [new AppError("Network Error"), new AppError("x", "E", 500)]) {
    const { banner } = edit.resolveBusinessSaveError(error);
    assert.equal(banner.fallbackKey, "dealer.profile.saveUnconfirmed");
  }
  assert.equal(
    edit.resolveBusinessSaveError(new AppError("x", edit.BUSINESS_PROFILE_NOT_SENT)).banner
      .fallbackKey,
    "dealer.profile.saveNotSent",
  );

  console.log("check-dealer-profile-edit: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
