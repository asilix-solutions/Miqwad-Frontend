/**
 * @file check-system-settings.cjs
 * @description Offline checks for the platform settings save: the server
 * replaces every text, so each save must carry all of them. No network.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");

function load(file, mocks = {}) {
  const module = { exports: {} };
  const source = fs
    .readFileSync(path.join(root, file), "utf8")
    .replaceAll("import.meta.env", "({})");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("require", "module", "exports", code)(
    (name) => mocks[name] ?? req(name),
    module,
    module.exports,
  );
  return module.exports;
}

const lib = load("src/modules/settings/lib/systemSettings.ts");
const legal = load("src/modules/settings/lib/legalHtml.ts");
const types = load("src/shared/types/api.ts");
const confirmed = load("src/shared/lib/confirmedMutation.ts", { "@shared/types/api": types });
const { systemSettingsSchema } = load("src/modules/settings/schemas/systemSettings.schema.ts");

const stored = {
  websiteNameAr: "مقود",
  websiteNameEn: "Miqwad",
  brandImageUrl: "/files/logo.png",
  supportEmail: "support@example.com",
  privacyPolicyAr: "<h2>{{WebsiteName}}</h2>",
  privacyPolicyEn: null,
  termsAndConditionsAr: "terms ar",
  termsAndConditionsEn: "terms en",
  websiteConditionsAr: null,
  websiteConditionsEn: "conditions en",
};

function api(handlers) {
  const puts = [];
  const apiClient = {
    get: async () => ({ data: handlers.get() }),
    put: async (url, form, config) => {
      puts.push({ url, form, config });
      return handlers.put?.() ?? { status: 200, data: { success: true } };
    },
  };
  const { systemSettingsApi } = load("src/modules/settings/api/systemSettingsApi.ts", {
    "@shared/lib/axios": { apiClient },
    "@shared/lib/confirmedMutation": confirmed,
    "@shared/types/api": types,
    "../lib/systemSettings": lib,
  });
  return { systemSettingsApi, puts };
}

const checks = {
  "missing texts become empty and a relative logo uses the API origin": () => {
    const settings = lib.adaptSystemSettings(stored, "https://api.example.com/api");
    assert.equal(settings.texts.privacyPolicyEn, "");
    assert.equal(settings.logoUrl, "https://api.example.com/files/logo.png");
    assert.equal(lib.adaptSystemSettings({ brandImageUrl: "javascript:alert(1)" }).logoUrl, null);
  },
  "one edited text still sends all nine, from the latest server copy": async () => {
    const { systemSettingsApi, puts } = api({ get: () => ({ success: true, data: stored }) });
    await systemSettingsApi.update({ texts: { supportEmail: "help@example.com" } });
    assert.equal(puts.length, 1);
    assert.equal(puts[0].url, "/system-settings");
    assert.deepEqual(Object.fromEntries(puts[0].form), {
      WebsiteNameAr: "مقود",
      WebsiteNameEn: "Miqwad",
      SupportEmail: "help@example.com",
      PrivacyPolicyAr: "<h2>{{WebsiteName}}</h2>",
      PrivacyPolicyEn: "",
      TermsAndConditionsAr: "terms ar",
      TermsAndConditionsEn: "terms en",
      WebsiteConditionsAr: "",
      WebsiteConditionsEn: "conditions en",
    });
  },
  "a new logo is sent only when picked": () => {
    const { texts } = lib.adaptSystemSettings(stored);
    const logo = new File(["x"], "logo.png", { type: "image/png" });
    assert.equal(lib.buildSettingsForm(texts, { texts: {} }).has("BrandImageFile"), false);
    assert.equal(
      lib.buildSettingsForm(texts, { texts: {}, logo }).get("BrandImageFile").name,
      "logo.png",
    );
  },
  "nothing is saved when the current texts cannot be read": async () => {
    for (const data of [{ success: true, data: null }, { success: false, data: stored }, ""]) {
      const { systemSettingsApi, puts } = api({ get: () => data });
      await assert.rejects(systemSettingsApi.update({ texts: { websiteNameAr: "x" } }));
      assert.equal(puts.length, 0);
    }
  },
  "a lost reply counts as saved only when the server has the edit": async () => {
    const lost = () => {
      throw new types.AppError("timeout", "ECONNABORTED");
    };
    let data = stored;
    const { systemSettingsApi } = api({
      get: () => ({ success: true, data }),
      put: () => {
        data = { ...stored, supportEmail: "help@example.com" };
        return lost();
      },
    });
    const texts = { supportEmail: "help@example.com" };
    await systemSettingsApi.update({ texts });
    await assert.rejects(systemSettingsApi.update({ texts, logo: new File(["x"], "l.png") }));
    const unsaved = api({ get: () => ({ success: true, data: stored }), put: lost });
    await assert.rejects(unsaved.systemSettingsApi.update({ texts }));
  },
  "an unconfirmed save is an error": async () => {
    const { systemSettingsApi } = api({
      get: () => ({ success: true, data: stored }),
      put: () => ({ status: 200, data: { success: false } }),
    });
    await assert.rejects(systemSettingsApi.update({ texts: { websiteNameAr: "x" } }));
  },
  "only edited texts count as changes, clearing included": () => {
    const { texts } = lib.adaptSystemSettings(stored);
    assert.deepEqual(
      lib.changedTexts({ ...texts, termsAndConditionsAr: "" }, { termsAndConditionsAr: true }),
      { termsAndConditionsAr: "" },
    );
  },
  "names and email are required, documents are not": () => {
    const { texts } = lib.adaptSystemSettings(stored);
    assert.equal(systemSettingsSchema.safeParse(texts).success, true);
    for (const bad of [
      { websiteNameAr: " " },
      { websiteNameEn: "x".repeat(151) },
      { supportEmail: "nope" },
    ])
      assert.equal(systemSettingsSchema.safeParse({ ...texts, ...bad }).success, false);
  },
  "placeholders become chips in text, stay put in link addresses, and come back": () => {
    const stored =
      '<p>{{WebsiteName}} <a href="mailto:{{SupportEmail}}">{{SupportEmail}}</a> {{Other}}</p>';
    const edited = legal.toEditorHtml(stored);
    assert.match(edited, /<p><span data-variable="WebsiteName">/);
    assert.match(edited, /href="mailto:\{\{SupportEmail\}\}"/);
    assert.equal(legal.fromEditorHtml(edited), stored);
  },
  "list items keep their stored shape": () => {
    assert.equal(
      legal.fromEditorHtml("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>"),
      "<ul><li>a<ul><li>b</li></ul></li></ul>",
    );
    const two = "<ul><li><p>a</p><p>b</p></li></ul>";
    assert.equal(legal.fromEditorHtml(two), two);
  },
  "a split section does not repeat its id and an empty page is empty": () => {
    assert.equal(
      legal.fromEditorHtml('<section id="x"><p>1</p></section><section id="x"><p>2</p></section>'),
      '<section id="x"><p>1</p></section><section><p>2</p></section>',
    );
    assert.equal(legal.fromEditorHtml("<p></p>"), "");
  },
  "plain stored text becomes paragraphs": () => {
    assert.equal(legal.toEditorHtml("a & b\n\nc < d"), "<p>a &amp; b</p><p>c &lt; d</p>");
  },
  "link addresses are completed, and unsafe ones refused": () => {
    assert.equal(legal.toLinkAddress("help@miqwad.com"), "mailto:help@miqwad.com");
    assert.equal(legal.toLinkAddress("miqwad.com/a"), "https://miqwad.com/a");
    assert.equal(legal.toLinkAddress("https://miqwad.com"), "https://miqwad.com");
    for (const bad of ["", "hello", "a b.com", "javascript:alert(1)//a.b"])
      assert.equal(legal.toLinkAddress(bad), null);
  },
};

(async () => {
  let failed = 0;
  for (const [name, run] of Object.entries(checks)) {
    try {
      await run();
      console.log(`PASS ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n${error.stack}`);
    }
  }
  console.log(`${Object.keys(checks).length - failed}/${Object.keys(checks).length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
