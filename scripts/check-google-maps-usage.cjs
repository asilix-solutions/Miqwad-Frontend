/**
 * Offline checks that Google Maps is only requested when needed (each map and each
 * Directions request is billable). Runs routeMapSession against a fake google.maps.
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
  console.log(`PASS ${name}`);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function loadSessionModule() {
  const module = { exports: {} };
  const code = ts.transpileModule(read("src/modules/tow-truck/lib/routeMapSession.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const local = () => ({ googleDirectionsUrl: (a, b) => JSON.stringify([a, b]) });
  new Function("require", "module", "exports", code)(local, module, module.exports);
  return module.exports;
}

function fakeMaps() {
  const calls = { map: 0, directions: 0, line: 0, removed: 0 };
  const control = { fail: false };
  class Overlay {
    setMap(map) {
      if (map === null) calls.removed++;
    }
  }
  const routes = {
    DirectionsService: class {
      async route() {
        calls.directions++;
        if (control.fail) throw Object.assign(new Error("denied"), { code: control.fail });
        return {
          routes: [{ legs: [{ distance: { text: "5 km" }, duration: { text: "9 min" } }] }],
        };
      }
    },
    DirectionsRenderer: class extends Overlay {
      setDirections() {}
    },
  };
  const maps = {
    Map: class {
      constructor() {
        calls.map++;
      }
      fitBounds() {}
    },
    Marker: Overlay,
    Polyline: class extends Overlay {
      constructor() {
        super();
        calls.line++;
      }
    },
    importLibrary: async () => routes,
  };
  return { maps, calls, control };
}

(async () => {
  global.document = { createElement: () => ({ style: {}, remove() {} }) };
  const { createRouteMapSession } = loadSessionModule();
  const container = { appendChild() {} };
  const start = (fake) => {
    const outcomes = [];
    const session = createRouteMapSession({
      maps: fake.maps,
      origin: { lat: 24.7, lng: 46.6 },
      destination: { lat: 24.8, lng: 46.7 },
      routeColor: "#000",
      onRoute: (summary) => outcomes.push(summary.distance),
      onRouteFailed: () => outcomes.push("failed"),
    });
    return { session, outcomes };
  };

  await test("creating a session requests nothing until it is shown", async () => {
    const fake = fakeMaps();
    start(fake);
    await settle();
    assert.deepEqual([fake.calls.map, fake.calls.directions], [0, 0]);
  });

  await test("reopening reuses the map and the route, also while the route is loading", async () => {
    const fake = fakeMaps();
    const { session, outcomes } = start(fake);
    session.attach(container);
    session.detach();
    session.attach(container);
    await settle();
    session.detach();
    session.attach(container);
    await settle();
    assert.deepEqual([fake.calls.map, fake.calls.directions], [1, 1]);
    assert.deepEqual(outcomes, ["5 km"]);
  });

  await test("a failed route is retried on reopening, on the same map", async () => {
    const fake = fakeMaps();
    fake.control.fail = "UNKNOWN_ERROR";
    const { session, outcomes } = start(fake);
    session.attach(container);
    await settle();
    session.detach();
    fake.control.fail = false;
    session.attach(container);
    await settle();
    assert.deepEqual([fake.calls.map, fake.calls.directions, fake.calls.line], [1, 2, 1]);
    assert.equal(fake.calls.removed, 1, "straight line removed once the road route is drawn");
    assert.deepEqual(outcomes, ["failed", "5 km"]);
  });

  await test("no road between the points is final: reopening does not ask again", async () => {
    const fake = fakeMaps();
    fake.control.fail = "ZERO_RESULTS";
    const { session, outcomes } = start(fake);
    session.attach(container);
    await settle();
    session.detach();
    session.attach(container);
    await settle();
    assert.equal(fake.calls.directions, 1);
    assert.deepEqual(outcomes, ["failed"]);
  });

  await test("a disposed session reports nothing", async () => {
    const fake = fakeMaps();
    const { session, outcomes } = start(fake);
    session.attach(container);
    session.dispose();
    await settle();
    assert.deepEqual(outcomes, []);
    assert.equal(fake.calls.directions, 0);
  });

  await test("city form re-renders do not rebuild the Google search box or map", () => {
    const dir = "src/modules/admin/components/reference/";
    assert.ok(
      read(`${dir}CityGooglePlacesAutocomplete.tsx`).includes(
        "[isReady, countryCode, hasActivePlace]",
      ),
    );
    assert.ok(read(`${dir}CityMapPicker.tsx`).includes("}, [isGoogleReady]);"));
  });

  await test("the loader waits for Google's ready callback, not the script load event", () => {
    const hook = read("src/modules/admin/hooks/useGooglePlacesApi.ts");
    assert.ok(hook.includes("&loading=async&callback=${READY_CALLBACK}"));
    assert.ok(!hook.includes('addEventListener("load"'), "load fires before google.maps is usable");
    assert.ok(hook.includes("!maps?.Map || !maps.places?.PlaceAutocompleteElement"));
  });

  await test("the search box unmounts itself without wiping what React shows next", () => {
    const search = read("src/modules/admin/components/reference/CityGooglePlacesAutocomplete.tsx");
    assert.ok(search.includes('key="google-search"') && search.includes("element?.remove();"));
    assert.ok(search.includes("[&_gmp-place-autocomplete]:h-12"), "widget needs a fixed height");
  });

  console.log(`\n${passed} checks passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
