import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { connect } from "node:net";
import test from "node:test";
import { proxyToApi } from "../src/utils/apiProxy.server.ts";

const listen = (handler) =>
  new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
const urlOf = (server) => `http://127.0.0.1:${server.address().port}`;

const withProxy = async (backend, run, base = "") => {
  const api = await listen(backend);
  const proxy = await listen((req, res) =>
    proxyToApi(req, res, `${urlOf(api)}${base}`),
  );
  try {
    await run(proxy, api);
  } finally {
    for (const server of [proxy, api]) {
      server.closeAllConnections();
      server.close();
    }
  }
};

const readBody = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const raw = (server, text) =>
  new Promise((resolve, reject) => {
    const socket = connect(server.address().port, "127.0.0.1");
    let answer = "";
    socket.on("data", (data) => (answer += data));
    socket.on("end", () => resolve(answer));
    socket.on("error", reject);
    socket.write(text);
  });

test("a Trailer header cannot stop the proxy", async () => {
  let seen;
  await withProxy(
    (req, res) => {
      seen = req.headers;
      res.end("ok");
    },
    async (proxy) => {
      const answer = await raw(
        proxy,
        "GET /api/configs HTTP/1.1\r\nHost: share.test\r\nTrailer: X-Any\r\nX-Hop: 1\r\nConnection: close, X-Hop\r\n\r\n",
      );
      assert.match(answer, /^HTTP\/1\.1 200 /);
      assert.equal(seen.trailer, undefined);
      assert.equal(seen["x-hop"], undefined);
      assert.equal(seen.host, "share.test");
      assert.equal((await fetch(`${urlOf(proxy)}/api/configs`)).status, 200);
    },
  );
});

test("method, path, cookies, body and answer go through unchanged", async () => {
  const body = Buffer.alloc(3 * 1024 * 1024, 7);
  await withProxy(
    async (req, res) => {
      const received = await readBody(req);
      res.writeHead(201, [
        ["Set-Cookie", "a=1"],
        ["Set-Cookie", "b=2"],
        ["X-Seen", `${req.method} ${req.url} ${req.headers.cookie}`],
        ["X-Client", req.headers["x-forwarded-for"]],
      ]);
      res.end(received);
    },
    async (proxy) => {
      for (const sized of [true, false]) {
        const answer = await fetch(`${urlOf(proxy)}/api/shares?a=%2F&b=1`, {
          method: "POST",
          headers: { cookie: "s=1", "x-forwarded-for": "203.0.113.9" },
          body: sized ? body : new Blob([body]).stream(),
          duplex: "half",
        });
        assert.equal(answer.status, 201);
        assert.deepEqual(answer.headers.getSetCookie(), ["a=1", "b=2"]);
        assert.equal(
          answer.headers.get("x-seen"),
          "POST /base/api/shares?a=%2F&b=1 s=1",
        );
        assert.equal(answer.headers.get("x-client"), "127.0.0.1");
        assert.ok(body.equals(Buffer.from(await answer.arrayBuffer())));
      }
    },
    "/base/",
  );
});

test("answers without a body and redirects are relayed as they are", async () => {
  await withProxy(
    (req, res) => {
      if (req.method === "HEAD") res.writeHead(200, { "Content-Length": 42 });
      else if (req.url === "/api/same") res.writeHead(304, { ETag: '"1"' });
      else res.writeHead(302, { Location: "https://idp.test/" });
      res.end();
    },
    async (proxy) => {
      const head = await fetch(`${urlOf(proxy)}/api`, { method: "HEAD" });
      assert.equal(head.headers.get("content-length"), "42");
      assert.equal((await fetch(`${urlOf(proxy)}/api/same`)).status, 304);
      const moved = await fetch(`${urlOf(proxy)}/api`, { redirect: "manual" });
      assert.equal(moved.status, 302);
      assert.equal(moved.headers.get("location"), "https://idp.test/");
    },
  );
});

test("an API server that is down gives 502 and the proxy keeps serving", async () => {
  const api = await listen(() => undefined);
  const target = urlOf(api);
  await new Promise((resolve) => api.close(resolve));
  const proxy = await listen((req, res) => proxyToApi(req, res, target));
  try {
    for (let attempt = 0; attempt < 2; attempt++)
      assert.equal((await fetch(`${urlOf(proxy)}/api`)).status, 502);
  } finally {
    proxy.closeAllConnections();
    proxy.close();
  }
});

test(
  "a cut on either side ends the other one",
  { timeout: 10_000 },
  async () => {
    let closed;
    const backendClosed = new Promise((resolve) => (closed = resolve));
    await withProxy(
      (req, res) => {
        res.write("partial");
        if (req.url === "/api/cut") setTimeout(() => res.destroy(), 50);
        else res.once("close", closed);
      },
      async (proxy) => {
        const cut = await fetch(`${urlOf(proxy)}/api/cut`);
        await assert.rejects(cut.text());
        const client = connect(proxy.address().port, "127.0.0.1");
        client.write("GET /api/slow HTTP/1.1\r\nHost: share.test\r\n\r\n");
        await once(client, "data");
        client.destroy();
        await backendClosed;
      },
    );
  },
);
