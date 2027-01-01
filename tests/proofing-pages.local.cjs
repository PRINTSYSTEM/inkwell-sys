// Local only. Load the real hook functions with an in-memory HTTP adapter.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { transformSync } = require("esbuild");
let get;
function load(path, adapters = {}) {
  const exports = {};
  const { code } = transformSync(fs.readFileSync("src/" + path + (path.endsWith(".tsx") ? "" : ".ts"), "utf8"), {
    loader: "tsx", jsx: "automatic", format: "cjs",
  });
  const mod = { exports };
  const dependencies = {
    "@tanstack/react-query": { useQuery: options => options },
    "@/lib/http": { apiRequest: { get: (...args) => get(...args) } },
    "./use-base": { createCrudHooks: () => ({ keys: { all: ["proofing-orders"] } }) },
    ...adapters,
  };
  new Function("module", "exports", "require", code)(mod, exports, name => dependencies[name] ?? {});
  return mod.exports;
}
const api = load("apis/util.api");
const adapters = { "@/apis": api, "@/apis/util.api": api };
const pages = load("hooks/proofing-pages", adapters);
const hooks = load("hooks/use-proofing-order", { ...adapters, "./proofing-pages": pages });
const signal = new AbortController().signal;
const run = options => options.queryFn({ signal });
const calls = [];
function fixture(total, make = id => ({ id })) {
  calls.length = 0;
  get = async (url, options) => {
    assert.ok(url.startsWith("/"));
    assert.equal(options.signal, signal);
    calls.push(options.params);
    const { pageNumber: page, pageSize } = options.params;
    const start = (page - 1) * pageSize;
    const items = Array.from({ length: Math.min(pageSize, total - start) }, (_, i) => make(start + i + 1));
    return { data: { items, total, totalPages: Math.ceil(total / pageSize), page } };
  };
}
async function main() {
  for (const status of ["not_completed", "production_returned"]) {
    fixture(10023);
    const result = await run(pages.useProofingWork(status, { code: "BB" }, true));
    assert.equal(result.items.length, 10023);
    assert.equal(result.items.at(-1).id, 10023);
    assert.equal(calls.length, 101);
    assert.ok(calls.every(p => p.code === "BB" && p.status === status && !p.fromDate && !p.toDate));
  }
  fixture(22);
  const range = { fromDate: "2026-12-31", toDate: "2027-01-01" };
  for (const pageNumber of [1, 2, 3]) {
    const page = await run(pages.useCompletedProofingPage({ ...range, pageNumber }));
    assert.equal(page.items.length, pageNumber === 3 ? 2 : 10);
    assert.deepEqual(calls.at(-1), { ...range, pageNumber, status: "completed", pageSize: 10 });
  }
  assert.equal(calls.length, 3);
  fixture(1002, id => ({ id, readyDesignId: id, designId: 9,
    design: { id: 9, code: "X", designTypeId: 4, designType: { name: "Nhãn" } },
    availableFrontQty: 0, availableBackQty: id > 1000 ? 1 : 0 }));
  const options = hooks.useAvailableOrderDetailsForProofing({ designCode: "X", isMetaline: true });
  const result = await run(options);
  assert.equal(calls.length, 11);
  assert.deepEqual(result.designs.map(d => d.readyDesignId), [1001, 1002]);
  assert.equal(result.total, 2);
  assert.ok(result.designs.every(d => d.designTypeId === 999001));
  assert.equal(hooks.useAvailableOrderDetailsForProofing().enabled, false);
  fixture(1, id => ({ id, readyDesignId: id, designId: id, design: {
    id, designType: { name: "Túi" }, materialType: { name: "Giấy", code: "METALIZE" },
  }}));
  assert.equal((await run(hooks.useAvailableOrderDetailsForProofing({}))).designs[0].designTypeId, 999002);
  // The first delivery is complete, but only half of this order has been proofed.
  fixture(4, id => ({
    id, designId: id, readyDesignId: id, status: "completed", orderDetailStatus: "completed",
    isCompleted: true, quantity: 10000, proofedQuantity: id === 1 ? 5000 : 10000,
    design: { id, code: "X" + id, availableQuantityForProofing: id === 1 ? 5000 : 0 },
    ...(id > 2 ? { availableFrontQty: 0, availableBackQty: id === 3 ? 5000 : 0 } : {}),
  }));
  const partial = await run(hooks.useAvailableOrderDetailsForProofing({ designTypeId: 4 }));
  assert.equal(partial.total, 2);
  assert.deepEqual(partial.designs.map(d => d.readyDesignId), [1, 3]);
  assert.equal(partial.designs[0].availableQuantity, 5000);
  assert.equal(partial.designs[1].availableBackQty, 5000);
  const filters = { designCode: "X", materialTypeId: 18 };
  const summary = hooks.useProofingAvailableOrderDetailsDesignTypeSummary(true, filters);
  assert.notDeepEqual(summary.queryKey, hooks.useProofingAvailableOrderDetailsDesignTypeSummary().queryKey);
  get = async (_, options) => {
    assert.deepEqual(options.params, filters);
    return { data: [{ designTypeId: 4, count: 2 }] };
  };
  assert.equal((await run(summary))[0].count, partial.total);
  fixture(1, id => ({ id, designId: id }));
  await assert.rejects(run(options), /thiết kế/);
  get = async url => {
    assert.equal(url, "/proofing-orders/available-order-details/design-type-summary");
    return { data: [{ designTypeId: 999001, count: 10023 }] };
  };
  assert.equal((await run(hooks.useProofingAvailableOrderDetailsDesignTypeSummary()))[0].count, 10023);
  fixture(0);
  assert.equal((await run(options)).total, 0);
  for (const fail of ["duplicate", "empty", "drift", "network", "page"]) {
    fixture(201);
    const normal = get;
    get = async (...args) => {
      const { data } = await normal(...args);
      if (data.page === 3) {
        if (fail === "network") throw Error("offline");
        if (fail === "duplicate") data.items[0].id = 1;
        if (fail === "empty") data.items = [];
        if (fail === "drift") data.total++;
        if (fail === "page") data.page--;
      }
      return { data };
    };
    const work = pages.useProofingWork("not_completed", {}, true);
    await assert.rejects(run(work));
    get = normal;
    assert.equal((await run(work)).total, 201);
  }
  fixture(221);
  for (const query of [pages.useProofingTypes(), pages.useProofingMaterials(), hooks.usePaperSizes()]) {
    const rows = await run(query);
    assert.equal((rows.items ?? rows).length, 221);
  }
  const dies = load("hooks/use-die", { ...adapters, "./proofing-pages": pages });
  fixture(325);
  const list = await run(dies.useSearchDies({ q: "K", isUsable: true }, true));
  assert.equal(list.items.length, 325);
  assert.ok(calls.every(p => p.q === "K" && p.isUsable === true));
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { PrepressOrdersHeader } = load("pages/prepress/components/PrepressOrdersHeader.tsx", {
    react: React, "react/jsx-runtime": require("react/jsx-runtime"),
    "@/components/proofing/FilterSection": { FilterSection: () => null },
    "@/components/proofing/DesignTable": { DesignTable: ({ designs }) => "designs=" + designs.length },
    "./PrepressOrdersTable": { PrepressOrdersTable: ({ orders, headerActions }) =>
      React.createElement("section", null, "rows=" + orders.length, headerActions) },
    "@/components/forms/DateRangePicker": { DateRangePicker: () => "date-filter" },
    "lucide-react": { ChevronLeft: () => null, ChevronRight: () => null },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
  });
  const render = overrides => renderToStaticMarkup(React.createElement(PrepressOrdersHeader, {
    debouncedDesignCode: "", designs: Array(1201), incompleteOrders: Array(10023),
    productionReturnedOrders: Array(221), completedOrders: Array(10),
    incompleteTotalCount: 10023, productionReturnedTotalCount: 221, completedTotalCount: 22,
    completedPage: 2, completedTotalPages: 3, itemsPerPage: 10, ...overrides,
  }));
  const html = render({});
  assert.match(html, /rows=221</);
  assert.match(html, /rows=10023</);
  assert.match(html, /rows=10date-filter/);
  assert.equal(html.match(/<input/g).length, 1);
  assert.match(render({ hasActiveFilters: true }), /designs=1201/);
  assert.doesNotMatch(render({ hasActiveFilters: true, designError: true }), /Không tìm thấy/);
  assert.match(render({ completedTotalCount: 0, completedOrders: [], debouncedDesignCode: "X",
    completedDateRange: { from: new Date(2027, 0, 1) } }), /date-filter/);
  console.log("Proofing queues, completed pages, designs, summary, lookups and failure recovery passed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
