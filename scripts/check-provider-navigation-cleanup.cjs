/**
 * @file check-provider-navigation-cleanup.cjs
 * @description Offline regression checks for the 2026-12-09 provider cleanup:
 *  - Western digits everywhere (runs the real `installLatinDigits` in Node),
 *  - Shipments fully removed from the dealer dashboard,
 *  - the generic provider shell (AppLayout, "خدماتي") is gone and each
 *    dashboard links to its own account page,
 *  - dealer products are gated on the backend commercial rate,
 *  - admin "الموردين - التجار" naming, slower provider shimmer.
 * No network, no browser.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${error.message}`);
  }
}

// ── Western digits ───────────────────────────────────────────────────────────
check("installLatinDigits forces 0-9 and Western separators in Arabic locales", () => {
  const code = ts.transpileModule(read("src/app/latinDigits.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", code)(module, module.exports);
  module.exports.installLatinDigits();
  module.exports.installLatinDigits(); // idempotent

  const arabicIndic = /[٠-٩٫٬۰-۹]/;
  const samples = [
    new Intl.NumberFormat("ar-SA", { minimumFractionDigits: 2 }).format(1234.5),
    Intl.NumberFormat("ar").format(12),
    (998.3).toLocaleString("ar-SA", { minimumFractionDigits: 2 }),
    new Date(Date.UTC(2026, 11, 9)).toLocaleDateString("ar-SA", { timeZone: "UTC" }),
    new Intl.DateTimeFormat("ar", { dateStyle: "long", timeZone: "UTC" }).format(new Date(0)),
    new Intl.RelativeTimeFormat("ar").format(-3, "day"),
  ];
  for (const sample of samples)
    assert.ok(!arabicIndic.test(sample), `Arabic digits in "${sample}"`);
  assert.equal(samples[0], "1,234.50");
  assert.equal(samples[2], "998.30");
  assert.ok(new Intl.NumberFormat("ar") instanceof Intl.NumberFormat);
  assert.deepEqual(Intl.NumberFormat.supportedLocalesOf(["ar"]), ["ar"]);
});

check("latin digits are installed before the app renders", () => {
  const main = read("src/main.tsx");
  assert.ok(main.indexOf("installLatinDigits();") > -1);
  assert.ok(main.indexOf("installLatinDigits();") < main.indexOf("createRoot("));
});

check("no Arabic-Indic digits are hardcoded in translations", () => {
  assert.ok(!/[٠-٩]/.test(read("src/app/i18n.ts")));
});

// ── Shipments removed ────────────────────────────────────────────────────────
check("dealer Shipments page, components, lifecycle and route are gone", () => {
  for (const file of [
    "src/modules/dealer/pages/DealerShipmentsPage.tsx",
    "src/modules/dealer/components/ShipmentCard.tsx",
    "src/modules/dealer/components/ShipmentList.tsx",
    "src/modules/dealer/components/ShipmentDetailDialog.tsx",
    "src/modules/dealer/shipmentLifecycle.ts",
  ]) {
    assert.ok(!exists(file), `${file} still exists`);
  }
  assert.ok(!/shipments/.test(read("src/app/router.tsx")), "router still has a shipments route");
  assert.ok(!/shipments/.test(read("src/modules/dealer/components/layout/DealerSidebar.tsx")));
  assert.ok(!/Shipment/.test(read("src/modules/dealer/api/dealerApi.ts")));
  assert.ok(!/Shipment/.test(read("src/modules/dealer/types.ts")));
  assert.ok(!/shipment/i.test(read("src/shared/components/StatusBadge.tsx")));
  assert.ok(
    !/dealer\/shipments|shipmentId|ShipmentStatus/.test(
      read("src/shared/mocks/handlers/dealer.handlers.ts"),
    ),
  );
});

// ── Generic provider shell removed ───────────────────────────────────────────
check("the generic AppLayout shell and the 'My services' pages are gone", () => {
  for (const file of [
    "src/shared/components/layout/AppLayout.tsx",
    "src/modules/providers/pages/ProviderServicesPage.tsx",
    "src/modules/providers/pages/AddProviderServicePage.tsx",
    "src/modules/providers/pages/EditProviderServicePage.tsx",
    "src/modules/providers/components/ProviderServiceCard.tsx",
    "src/modules/providers/components/ProviderServiceForm.tsx",
  ]) {
    assert.ok(!exists(file), `${file} still exists`);
  }
  const router = read("src/app/router.tsx");
  const liveCode = router
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  assert.ok(!/AppLayout/.test(liveCode), "router still uses AppLayout outside the frozen comment");
  assert.ok(!/ProviderServicesPage|AddProviderServicePage|EditProviderServicePage/.test(router));
});

check("each dashboard opens the account page inside its own layout", () => {
  const router = read("src/app/router.tsx");
  assert.match(router, /path: "profile",[\s\S]{0,200}DealerProfilePage/);
  // Scrap renders ProviderAccountPage directly; workshop wraps it in
  // WorkshopAccountPage to turn on the workshop-only working-hours section.
  assert.equal((router.match(/path: "account",[\s\S]{0,200}ProviderAccountPage/g) ?? []).length, 1);
  assert.match(router, /path: "account",[\s\S]{0,200}WorkshopAccountPage/);
  assert.match(
    read("src/modules/workshop/pages/WorkshopAccountPage.tsx"),
    /<ProviderAccountPage showWorkingHours \/>/,
  );
  assert.match(
    read("src/modules/dealer/components/layout/DealerTopbar.tsx"),
    /"\/provider\/dealer\/profile"/,
  );
  assert.match(
    read("src/modules/workshop/components/layout/WorkshopTopbar.tsx"),
    /"\/provider\/workshop\/account"/,
  );
  assert.match(
    read("src/modules/scrap/components/layout/ScrapTopbar.tsx"),
    /"\/provider\/scrap\/account"/,
  );
  assert.match(
    read("src/modules/dealer/components/layout/DealerSidebar.tsx"),
    /\/provider\/dealer\/profile/,
  );
});

check("workshop and scrap each have a single profile, reached from the header menu", () => {
  const router = read("src/app/router.tsx");
  assert.ok(!exists("src/modules/workshop/pages/WorkshopProfilePage.tsx"));
  assert.ok(!exists("src/modules/scrap/pages/ScrapProfilePage.tsx"));
  assert.match(router, /element: <Navigate to="\/provider\/workshop\/account" replace \/>/);
  assert.match(router, /element: <Navigate to="\/provider\/scrap\/account" replace \/>/);
  assert.doesNotMatch(read("src/modules/workshop/components/layout/WorkshopSidebar.tsx"), /\/profile"/);
  assert.doesNotMatch(read("src/modules/scrap/components/layout/ScrapSidebar.tsx"), /\/profile"/);
});

check("retired /provider/* links fall back to the provider's own dashboard, never a loop", () => {
  const router = read("src/app/router.tsx");
  assert.match(router, /\{ path: "\*", element: <ProviderIndexRedirect \/> \}/);
  const guard = read("src/shared/guards/RoleGuard.tsx");
  assert.ok(
    !/"\/provider\/services"/.test(guard),
    "providerHomeFor must not point to a retired page",
  );
  assert.ok(
    !/"\/provider\/services"/.test(read("src/modules/providers/pages/ProviderRegisterPage.tsx")),
  );
});

// ── Dealer commercial rate ───────────────────────────────────────────────────
check("dealer products are only fetched and shown with a backend commercial rate", () => {
  // The null → "missing" rule moved to lib/commercialRate.ts (profile
  // `miqwadPercentage` first, summary fallback); behaviour is covered by
  // scripts/check-commission-setup-alert.cjs.
  const hook = read("src/modules/dealer-finance/hooks/useDealerCommercialRate.ts");
  assert.match(hook, /currentCommercialRate/);
  assert.match(hook, /miqwadPercentage/);
  const rule = read("src/modules/dealer-finance/lib/commercialRate.ts");
  assert.match(rule, /rate === null\s*\?\s*"missing"/);
  assert.match(
    read("src/modules/dealer/hooks/useDealerQueries.ts"),
    /enabled: rateStatus === "set"/,
  );
  assert.match(read("src/modules/dealer/hooks/useDealerDashboardQuery.ts"), /rateStatus === "set"/);
  const page = read("src/modules/dealer/pages/DealerProductsPage.tsx");
  assert.match(page, /const canShowProducts = commercialRate\.status === "set"/);
  assert.match(page, /\{canShowProducts && \(/);
  assert.match(
    read("src/modules/dealer/pages/DealerDashboardPage.tsx"),
    /commercialRate\.status === "set" \?/,
  );
});

check("dealer profile shows the commercial rate", () => {
  // The dealer profile is its own page since Dec 2026 (business data from
  // /api/profile/dealer); it still renders the read-only rate card.
  assert.match(
    read("src/modules/dealer/pages/DealerProfilePage.tsx"),
    /<DealerCommercialRateCard \/>/,
  );
});

// ── Admin naming + shimmer ───────────────────────────────────────────────────
check("admin section is named 'الموردين - التجار' (ar) / 'Suppliers - Dealers' (en)", () => {
  const i18n = read("src/app/i18n.ts");
  assert.match(i18n, /title: "الموردين - التجار"/);
  assert.match(i18n, /title: "Suppliers - Dealers"/);
  assert.ok(!/أرصدة التجار"/.test(i18n));
});

check("every skeleton shares one calm 1.5–2s pace", () => {
  const css = read("src/styles/globals.css");
  const match = /--dur-shimmer:\s*([\d.]+)s/.exec(css);
  assert.ok(match, "--dur-shimmer token missing");
  const seconds = Number(match[1]);
  assert.ok(seconds >= 1.5 && seconds <= 2, `shimmer is ${seconds}s`);
  assert.match(read("src/shared/provider-ui/ProviderSkeleton.tsx"), /provider-skeleton/);
  assert.match(css, /\.provider-skeleton \{\s*animation: provider-shimmer var\(--dur-shimmer\)/);
  // The gradient is 200% wide: a wider range would sweep twice per cycle.
  assert.match(css, /0%\s+\{ background-position: -100% 0; \}\s+100% \{ background-position:\s+100% 0; \}/);
});

check("no skeleton hardcodes its own pace", () => {
  assert.match(read("src/styles/globals.css"), /--animate-pulse: pulse var\(--dur-shimmer\)/);
  assert.match(read("src/modules/tow-truck/towTruck.css"), /provider-shimmer var\(--dur-shimmer\)/);
  for (const file of [
    "components/RegisterStepServices.tsx",
    "pages/OnboardingAccountPage.tsx",
    "pages/OnboardingDocumentsPage.tsx",
    "pages/OnboardingReviewPage.tsx",
  ]) {
    const source = read(`src/modules/providers/onboarding/${file}`);
    assert.ok(!/ulse [\d.]+m?s/.test(source), `${file} sets its own duration`);
  }
});

check("mock handlers stay out of the production bundle", () => {
  const main = read("src/main.tsx");
  assert.ok(!/^import .*shared\/mocks/m.test(main));
  assert.match(main, /import\.meta\.env\.DEV && mockModeEnabled/);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
