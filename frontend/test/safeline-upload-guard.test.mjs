import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { createUploadSessionGuard } from "../src/utils/safelineUploadGuard.util.ts";

function fixture({
  expired = true,
  files = false,
  busy = false,
  editing = false,
  claim = true,
  silent = true,
} = {}) {
  const calls = { checks: 0, silent: 0, window: 0, reloads: 0 };
  const states = [];
  const page = { expired, files, busy, editing, claim, silent };
  let windowResult;
  const guard = createUploadSessionGuard({
    hasFiles: () => page.files,
    isBusy: () => page.busy,
    isEditing: () => page.editing,
    onState: (state) => states.push(state),
    isSessionExpired: async () => {
      calls.checks++;
      return page.expired;
    },
    solveSilently: async () => {
      calls.silent++;
      if (page.silent) page.expired = false;
      return page.silent;
    },
    solveWithWindow: () => {
      calls.window++;
      return new Promise((resolve, reject) => {
        windowResult = (ok) => {
          if (ok) page.expired = false;
          (ok ? resolve : reject)(new Error("closed"));
        };
      });
    },
    claimReload: () => page.claim,
    reload: () => calls.reloads++,
  });
  return {
    guard,
    calls,
    states,
    page,
    finishWindow: (ok) => windowResult(ok),
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe("upload page with an expired firewall session", () => {
  test("a valid session changes nothing", async () => {
    const view = fixture({ expired: false, files: true });
    await view.guard.check();
    assert.equal(await view.guard.ready(), true);
    assert.deepEqual(view.states, []);
    assert.equal(view.calls.reloads + view.calls.silent, 0);
  });

  test("with nothing selected the page reloads at once", async () => {
    const view = fixture();
    await view.guard.check();
    assert.equal(view.calls.reloads, 1);
    assert.equal(view.calls.silent, 0);
    assert.deepEqual(view.states, []);
  });

  test("a field being filled in, such as the key prompt, postpones it", async () => {
    const view = fixture({ editing: true });
    await view.guard.check();
    assert.equal(view.calls.reloads + view.calls.silent, 0);
    view.page.editing = false;
    await view.guard.check();
    assert.equal(view.calls.reloads, 1);
  });

  test("a reload refused by the spacing renews the session in place", async () => {
    const view = fixture({ claim: false });
    await view.guard.check();
    assert.equal(view.calls.reloads, 0);
    assert.deepEqual(view.states, ["verifying", "ok"]);
  });

  test("selected files stay and the session renews in the background", async () => {
    const view = fixture({ files: true });
    await view.guard.check();
    assert.equal(view.calls.reloads, 0);
    assert.equal(view.calls.window, 0);
    assert.deepEqual(view.states, ["verifying", "ok"]);
    assert.equal(view.guard.state(), "ok");
  });

  test("when the background check fails one click opens the window during the click", async () => {
    const view = fixture({ files: true, silent: false });
    await view.guard.check();
    assert.equal(view.guard.state(), "confirm");
    const upload = view.guard.ready();
    const confirming = view.guard.confirm();
    assert.equal(view.calls.window, 1, "window opened before any await");
    assert.equal(view.guard.state(), "verifying");
    view.finishWindow(true);
    await confirming;
    assert.equal(await upload, true);
    assert.equal(view.guard.state(), "ok");
    assert.equal(view.calls.reloads, 0);
  });

  test("a failed or blocked window lets the user retry, then the upload goes on", async () => {
    const view = fixture({ files: true, silent: false });
    await view.guard.check();
    const upload = view.guard.ready();
    let confirming = view.guard.confirm();
    view.finishWindow(false);
    await confirming;
    assert.equal(view.guard.state(), "failed");
    confirming = view.guard.confirm();
    assert.equal(view.calls.window, 2);
    view.finishWindow(true);
    await confirming;
    assert.equal(await upload, true);
  });

  test("an upload started after expiry waits for the renewal", async () => {
    const view = fixture({ files: true });
    assert.equal(await view.guard.ready(), true);
    assert.equal(view.calls.silent, 1);
    assert.deepEqual(view.states, ["verifying", "ok"]);
  });

  test("reloading the page abandons the waiting upload", async () => {
    const view = fixture({ files: true, silent: false });
    const upload = view.guard.ready();
    await tick();
    assert.equal(view.guard.state(), "confirm");
    view.guard.abandon();
    assert.equal(await upload, false);
    assert.equal(view.calls.reloads, 1);
  });

  test("running transfers and a check already in progress are left alone", async () => {
    const view = fixture({ busy: true });
    await view.guard.check();
    assert.equal(view.calls.checks, 0);
    view.page.busy = false;
    view.page.files = true;
    view.page.silent = false;
    await view.guard.check();
    assert.equal(view.guard.state(), "confirm");
    await view.guard.check();
    assert.equal(view.calls.checks, 1);
    assert.equal(view.calls.silent, 1);
  });

  test("confirm does nothing while the session is fine", async () => {
    const view = fixture({ expired: false });
    await view.guard.confirm();
    assert.equal(view.calls.window, 0);
  });
});

test("the upload page waits for the guard and locks its inputs while blocked", () => {
  const source = readFileSync(
    new URL("../src/pages/upload/index.tsx", import.meta.url),
    "utf8",
  );
  const permission = source.indexOf("requestNotificationPermission();\n");
  const ready = source.indexOf("await uploadSession.guard.ready()");
  const keys = source.indexOf("let cryptoKey: CryptoKey | null = null;");
  assert.ok(permission > 0 && permission < ready && ready < keys);
  assert.match(source, /<UploadSessionNotice[\s\S]*?<Dropzone/);
  assert.equal(
    source.match(/uploadSession\.blocked/g)?.length,
    4,
    "share button, cloud import, dropzone and modal callback",
  );
});
