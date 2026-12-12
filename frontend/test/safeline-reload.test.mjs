import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import {
  isDownloadActive,
  trackDownload,
} from "../src/services/upload-state.service.ts";

const compiled = ts.transpileModule(
  readFileSync(
    new URL("../src/hooks/safelineReload.hook.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  },
).outputText;

function fixture({
  expired = false,
  pageExpired = expired,
  uploading = false,
  downloading = false,
  claim = true,
} = {}) {
  const handlers = new Map();
  const windowHandlers = new Map();
  const visits = [];
  let claims = 0;
  let pageChecks = 0;
  let cleanup;
  const location = {
    pathname: "/team/t1",
    search: "",
    hash: "",
    assign: (url) => visits.push(["assign", url]),
    reload: () => visits.push(["reload"]),
  };
  const modules = {
    react: { useEffect: (effect) => (cleanup = effect()) },
    "next/router": {
      useRouter: () => ({
        events: {
          on: (name, fn) => handlers.set(name, fn),
          off: (name) => handlers.delete(name),
        },
      }),
    },
    "upload-state.service": {
      isUploadActive: () => uploading,
      isDownloadActive: () => downloading,
    },
    "safelineChallenge.util": {
      isSafeLineSessionExpired: () => expired,
      checkSafeLinePageSession: async () => {
        pageChecks++;
        return pageExpired;
      },
      claimSafeLineReload: () => {
        claims++;
        return claim;
      },
    },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    window: {
      location,
      addEventListener: (name, fn) => windowHandlers.set(name, fn),
      removeEventListener: (name) => windowHandlers.delete(name),
    },
    require: (name) => {
      const found = modules[name] ?? modules[name.split("/").at(-1)];
      if (!found) throw new Error("Missing fixture dependency " + name);
      return found;
    },
  });
  exports.default();
  return {
    handlers,
    windowHandlers,
    visits,
    get claims() {
      return claims;
    },
    get pageChecks() {
      return pageChecks;
    },
    unmount: () => cleanup(),
    start: (url, shallow = false) =>
      handlers.get("routeChangeStart")(url, { shallow }),
    complete: (url, shallow = false) =>
      handlers.get("routeChangeComplete")(url, { shallow }),
  };
}

describe("page changes after the firewall session expired", () => {
  test("an expired session loads the target page as a new document", () => {
    const view = fixture({ expired: true });
    let aborted;
    assert.throws(() => {
      try {
        view.start("/team/t1/folder/f1");
      } catch (error) {
        aborted = error;
        throw error;
      }
    });
    assert.deepEqual(view.visits, [["assign", "/team/t1/folder/f1"]]);
    const rejection = (reason) => {
      let prevented = false;
      view.windowHandlers.get("unhandledrejection")({
        reason,
        preventDefault: () => (prevented = true),
      });
      return prevented;
    };
    assert.equal(rejection(aborted), true);
    assert.equal(rejection(new Error("Route change aborted.")), false);
  });

  test("a back navigation to the current address reloads it", () => {
    const view = fixture({ expired: true });
    assert.throws(() => view.start("/team/t1"));
    assert.deepEqual(view.visits, [["reload"]]);
  });

  test("every page change asks the firewall and a valid session keeps the client side navigation", async () => {
    const view = fixture();
    view.start("/team/t1/folder/f1");
    await view.complete("/team/t1/folder/f1");
    view.start("/upload");
    await view.complete("/upload");
    assert.equal(view.pageChecks, 2);
    assert.deepEqual(view.visits, []);
    assert.equal(view.claims, 0);
  });

  test("shallow changes and running transfers never reload", async () => {
    for (const options of [
      { expired: true, uploading: true },
      { expired: true, downloading: true },
    ]) {
      const view = fixture(options);
      view.start("/team/t1/folder/f1");
      await view.complete("/team/t1/folder/f1");
      assert.deepEqual(view.visits, []);
      assert.equal(view.claims, 0);
    }
    const view = fixture({ expired: true });
    view.start("/team/t1?tab=files", true);
    await view.complete("/team/t1?tab=files", true);
    assert.deepEqual(view.visits, []);
    assert.equal(view.pageChecks, 0);
  });

  test("a refused reload claim keeps the page", async () => {
    const view = fixture({ expired: true, claim: false });
    view.start("/team/t1/folder/f1");
    await view.complete("/team/t1/folder/f1");
    assert.deepEqual(view.visits, []);
  });

  test("an expiry found once the page changed reloads that page", async () => {
    const view = fixture({ pageExpired: true });
    view.start("/team/t1/folder/f1");
    await view.complete("/team/t1/folder/f1");
    assert.deepEqual(view.visits, [["reload"]]);
  });

  test("unmounting removes every listener", () => {
    const view = fixture();
    view.unmount();
    assert.equal(view.handlers.size, 0);
    assert.equal(view.windowHandlers.size, 0);
  });
});

test("downloads count as running until they settle", async () => {
  let finish;
  const running = trackDownload(() => new Promise((r) => (finish = r)));
  assert.equal(isDownloadActive(), true);
  finish("done");
  assert.equal(await running, "done");
  assert.equal(isDownloadActive(), false);
  await assert.rejects(
    trackDownload(async () => {
      throw new Error("cut");
    }),
    /cut/,
  );
  assert.equal(isDownloadActive(), false);
});
