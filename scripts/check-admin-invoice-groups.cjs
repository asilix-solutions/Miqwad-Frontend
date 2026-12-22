/**
 * @file check-admin-invoice-groups.cjs
 * @description Offline regression checks for the admin invoice register split
 * (dealer invoices / general invoices). Transpiles the real TS modules in
 * memory, stubs transport, no network.
 */
process.env.TZ = "Asia/Riyadh";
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
  const local = (name) => {
    if (name === "@shared/lib/axios") {
      return {
        apiClient: {
          get: async (url, config) => {
            calls.push({ url, config });
            return respond(url, config);
          },
        },
      };
    }
    for (const alias of ["modules", "shared"]) {
      if (name.startsWith(`@${alias}/`))
        return load(`src/${alias}/${name.slice(alias.length + 2)}.ts`);
    }
    if (name.startsWith(".")) return load(`${path.resolve(path.dirname(file), name)}.ts`);
    return req(name);
  };
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

const register = load("src/modules/invoices/api/adminInvoiceRegister.ts");
const groups = load("src/modules/invoices/lib/adminInvoiceGroups.ts");

const invoice = (id, over = {}) => ({
  id,
  invoiceNumber: `INV-${id}`,
  sellerId: null,
  buyerId: null,
  isSelfBilled: false,
  totalPrice: id,
  items: [],
  facilityInformation: { name: "Miqwad" },
  ...over,
});
const supplier = (id, name = `Dealer ${id}`) => ({
  id,
  name,
  isActive: true,
  totalPurchases: 0,
  totalPaid: 0,
});
const envelope = (all, config) => {
  const pageNumber = config.params.PageNumber ?? config.params.pageNumber;
  const pageSize = config.params.PageSize ?? config.params.pageSize;
  return {
    data: {
      success: true,
      message: null,
      errors: null,
      data: {
        items: all.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
        pageNumber,
        pageSize,
        totalCount: all.length,
        totalPages: Math.ceil(all.length / pageSize),
      },
    },
  };
};
const serve = (invoices, suppliers) => {
  calls.length = 0;
  // Same rule as the live API: exact id match on one field.
  respond = (url, config) => {
    if (url !== "/Invoices") return envelope(suppliers, config);
    const { FilterBy, FilterValue } = config.params;
    const rows = FilterBy ? invoices.filter((row) => row[FilterBy] === FilterValue) : invoices;
    return envelope(rows, config);
  };
};
const state = (over = {}) => ({
  group: "dealers",
  dealerId: null,
  buyerId: null,
  sort: "default",
  page: 1,
  ...over,
});
const ids = (rows) => rows.map((row) => row.id);

const tests = {
  "a dealer invoice is one the dealer sells on": () => {
    const dealers = new Set([7]);
    const group = (over) => groups.invoiceGroup(invoice(1, over), dealers);
    assert.equal(group({ isSelfBilled: true, sellerId: 7 }), "dealers");
    assert.equal(group({ isSelfBilled: true }), "dealers");
    assert.equal(group({ sellerId: 7 }), "dealers", "standalone invoice");
    assert.equal(group({}), "general", "Miqwad sells to the customer");
    assert.equal(group({ sellerId: 99 }), "general", "seller is not a dealer");
    assert.equal(group({ buyerId: 7 }), "general", "a dealer's subscription");
  },
  "every invoice lands in exactly one section": () => {
    const all = [invoice(3, { sellerId: 7 }), invoice(2), invoice(1, { isSelfBilled: true })];
    const split = groups.splitInvoices(all, [{ id: 7, name: "A" }]);
    assert.deepEqual(ids(split.dealers), [3, 1]);
    assert.deepEqual(ids(split.general), [2]);
  },
  "reads every page of both lists in the server's order": async () => {
    const all = Array.from({ length: 730 }, (_, index) => invoice(730 - index));
    serve(
      all,
      Array.from({ length: 130 }, (_, index) => supplier(index + 1)),
    );
    const result = await register.fetchAdminInvoiceRegister();
    assert.deepEqual(ids(result.invoices), ids(all));
    assert.equal((await register.fetchInvoiceDealers()).length, 130);
    assert.equal(result.isTruncated, false);
    assert.equal(calls.filter((call) => call.url === "/Invoices").length, 8);
  },
  "a row shifted onto the next page is not listed twice": async () => {
    const all = Array.from({ length: 150 }, (_, index) => invoice(150 - index));
    all[100] = all[99];
    serve(all, []);
    const result = await register.fetchAdminInvoiceRegister();
    assert.equal(new Set(ids(result.invoices)).size, result.invoices.length);
  },
  "stops at the ceiling and says so": async () => {
    const all = Array.from({ length: 10_050 }, (_, index) => invoice(index + 1));
    serve(all, []);
    const result = await register.fetchAdminInvoiceRegister();
    assert.equal(result.invoices.length, 10_000);
    assert.equal(result.serverTotal, 10_050);
    assert.equal(result.isTruncated, true);
  },
  "a failed page fails the register instead of hiding invoices": async () => {
    serve(
      Array.from({ length: 150 }, (_, index) => invoice(index + 1)),
      [],
    );
    const ok = respond;
    respond = (url, config) => {
      if (config.params.PageNumber === 2) throw new Error("boom");
      return ok(url, config);
    };
    await assert.rejects(register.fetchAdminInvoiceRegister(), /boom/);
  },
  "a seller or buyer is filtered by the server, across pages": async () => {
    const all = Array.from({ length: 250 }, (_, index) =>
      invoice(index + 1, { sellerId: index < 150 ? 7 : 73, buyerId: index % 2 ? 43 : 4 }),
    );
    serve(all, []);
    const seller = groups.toPartyFilter(state({ dealerId: 7 }));
    const bySeller = await register.fetchAdminInvoiceRegister(seller);
    assert.equal(bySeller.invoices.length, 150);
    assert.deepEqual(
      calls.map(({ config }) => [
        config.params.FilterBy,
        config.params.FilterValue,
        config.params.PageNumber,
      ]),
      [
        ["sellerId", 7, 1],
        ["sellerId", 7, 2],
      ],
    );
    const buyer = groups.toPartyFilter(state({ group: "general", buyerId: 43 }));
    assert.deepEqual(buyer, { by: "buyerId", id: 43 });
    assert.equal((await register.fetchAdminInvoiceRegister(buyer)).invoices.length, 125);
    assert.equal(groups.toPartyFilter(state()), undefined);
    calls.length = 0;
    await register.fetchAdminInvoiceRegister();
    assert.equal(calls[0].config.params.FilterBy, undefined);
  },
  "picker options and sort": () => {
    const all = [
      invoice(1, { sellerId: 7, totalPrice: 5 }),
      invoice(2, { sellerId: 8, totalPrice: 50, isSelfBilled: true }),
      invoice(3, { sellerId: 7, totalPrice: 20 }),
      invoice(4, { buyerId: 43, customerName: " " }),
      invoice(5, { buyerId: 43, customerName: "Sara" }),
      invoice(6),
    ];
    const dealers = [
      { id: 7, name: "B" },
      { id: 8, name: "A" },
      { id: 9, name: "C" },
    ];
    const split = groups.splitInvoices(all, dealers);
    assert.deepEqual(groups.dealersWithInvoices(split.dealers, dealers), [
      { id: 8, name: "A", count: 1 },
      { id: 7, name: "B", count: 2 },
    ]);
    assert.deepEqual(groups.buyersWithInvoices(split.general), [
      { id: 43, name: "Sara", count: 2 },
    ]);
    assert.deepEqual(ids(groups.sortInvoices(split.dealers, "desc")), [2, 3, 1]);
    assert.deepEqual(ids(split.dealers), [1, 2, 3], "sorting must not reorder the cached rows");
  },
  "a page past the end shows the last page": () => {
    const rows = Array.from({ length: 45 }, (_, index) => invoice(index + 1));
    const last = groups.invoicePage(rows, 99);
    assert.deepEqual([last.page, last.totalPages, last.rows.length], [3, 3, 5]);
    assert.deepEqual(groups.invoicePage([], 1), { page: 1, totalPages: 1, rows: [] });
  },
  "URL state: defaults, junk, and page reset": () => {
    const read = (search) => groups.readInvoicesState(new URLSearchParams(search));
    const write = (from, change) => groups.writeInvoicesState(from, change).toString();
    assert.deepEqual(read(""), state());
    assert.deepEqual(read("tab=x&dealer=-1&sort=up&page=0"), state());
    assert.deepEqual(read("tab=general&dealer=7"), state({ group: "general" }));
    assert.deepEqual(read("buyer=43"), state());
    assert.deepEqual(read("tab=general&buyer=43"), state({ group: "general", buyerId: 43 }));
    assert.equal(write(state({ group: "general" }), { buyerId: 43 }), "tab=general&buyer=43");
    assert.equal(write(state({ dealerId: 7, page: 3 }), { sort: "asc" }), "dealer=7&sort=asc");
    assert.equal(write(state({ dealerId: 7 }), { page: 2 }), "dealer=7&page=2");
    assert.equal(
      write(state({ dealerId: 7, page: 4 }), { group: "general", dealerId: null }),
      "tab=general",
    );
  },
};

(async () => {
  let failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`  FAIL: ${name}\n${error.stack}`);
    }
  }
  console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
})();
