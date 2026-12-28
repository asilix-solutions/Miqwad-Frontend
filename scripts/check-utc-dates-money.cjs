/**
 * @file check-utc-dates-money.cjs
 * @description Offline regression checks: zoneless backend dates are read as UTC
 * by every shared formatter, coupon dates round-trip as UTC, and riyal amounts
 * keep their halalas. Runs in Asia/Riyadh; transpiles the real TS modules in
 * memory; no network.
 */
process.env.TZ = "Asia/Riyadh";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const req = createRequire(path.join(root, "package.json"));
const ts = req("typescript");

function load(file) {
  file = path.resolve(root, file);
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = (name) => {
    if (name.startsWith("@shared/")) return load(`src/shared/${name.slice(8)}.ts`);
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const { asUtcTimestamp } = load("src/shared/lib/utcTimestamp.ts");
const { formatDate } = load("src/shared/lib/formatDate.ts");
const { formatOrderDate } = load("src/shared/lib/formatOrderDate.ts");
const { formatRelativeTime } = load("src/shared/lib/formatRelativeTime.ts");
const { formatCurrency } = load("src/shared/lib/formatCurrency.ts");
const { formatFinanceDateTime } = load("src/modules/dealer-finance/lib/financeFormat.ts");
const coupon = load("src/modules/coupons/lib/couponPresentation.ts");
const { couponFiltersParams, defaultCouponFilters } = load(
  "src/modules/coupons/lib/couponFilters.ts",
);

const bare = (ms) => new Date(ms).toISOString().slice(0, 19);

const checks = {
  "only zoneless date-times are marked as UTC": () => {
    assert.equal(asUtcTimestamp("2026-12-28T09:30:00"), "2026-12-28T09:30:00Z");
    assert.equal(asUtcTimestamp("2026-12-28T09:30:00.1234567"), "2026-12-28T09:30:00.1234567Z");
    for (const kept of ["2026-12-28T09:30:00Z", "2026-12-28T09:30:00+03:00", "2026-12-28", "x"])
      assert.equal(asUtcTimestamp(kept), kept);
  },
  "a record created now is not hours old": () => {
    const now = bare(Date.now());
    for (const area of ["orders", "addresses", "attachments"]) {
      const { formatRelativeDate } = load(`src/modules/${area}/lib/formatRelativeDate.ts`);
      assert.doesNotMatch(formatRelativeDate(now, "en"), /hour/);
    }
    assert.doesNotMatch(formatRelativeTime(now, "en"), /hour/);
  },
  "absolute dates show the local day and hour": () => {
    assert.match(formatOrderDate("2026-12-28T09:30:00", "en"), /12:30/);
    assert.match(formatFinanceDateTime("2026-12-28T09:30:00", "en"), /12:30/);
    assert.match(formatDate("2026-12-28T22:00:00", "en"), /29/);
    assert.match(formatDate("2026-12-28", "en"), /28/);
  },
  "coupon dates are edited in local time and saved in UTC": () => {
    assert.equal(coupon.couponDateInput("2026-12-28T07:00:00"), "2026-12-28T10:00");
    assert.equal(coupon.couponWriteDate("2026-12-28T10:00"), "2026-12-28T07:00:00.000Z");
    assert.equal(
      coupon.couponWriteDate("2026-12-28T10:00", "2026-12-28T07:00:42.5"),
      "2026-12-28T07:00:42.5Z",
    );
  },
  "a coupon starts and ends at the server's instant": () => {
    const now = Date.parse("2026-12-28T07:00:00Z");
    const row = (startDate, endDate) => ({ isActive: true, startDate, endDate });
    assert.equal(coupon.couponLifecycle(row("2026-12-28T06:59:00", null), now), "active");
    assert.equal(coupon.couponLifecycle(row("2026-12-28T07:01:00", null), now), "scheduled");
    assert.equal(
      coupon.couponLifecycle(row("2026-12-01T00:00:00", "2026-12-28T06:59:00"), now),
      "expired",
    );
  },
  "coupon creation filters are sent in UTC": () => {
    const params = couponFiltersParams({ ...defaultCouponFilters, fromDate: "2026-12-28T00:00" });
    assert.equal(params.fromDate, "2026-12-27T21:00:00.000Z");
    assert.equal(params.toDate, undefined);
  },
  "riyal amounts keep two decimals and grouping": () => {
    assert.match(formatCurrency(1149.5, "en"), /1,149\.50/);
    assert.match(formatCurrency(100, "en"), /100\.00/);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(checks)) {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}
console.log(`\n${Object.keys(checks).length - failed} passed, ${failed} failed`);
if (failed) process.exit(1);
