import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { readSessionIdentity } from "../src/utils/sessionIdentity.server.ts";

const visit = (token, forwarded) => ({
  cookies: { get: () => (token === undefined ? undefined : { value: token }) },
  headers: new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}),
});

/** An unsigned token claiming administrator rights. */
const forged = [
  { alg: "none" },
  { isAdmin: true, email: "admin@example.test", exp: 4102444800 },
]
  .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
  .concat("x")
  .join(".");

async function withApi(answer, run) {
  const seen = [];
  const server = createServer((request, response) => {
    seen.push({ url: request.url, headers: request.headers });
    const { status = 200, body = "", headers = {} } = answer(request);
    response.writeHead(status, {
      "content-type": "application/json",
      ...headers,
    });
    response.end(body);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const previous = process.env.API_URL;
  process.env.API_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(seen);
  } finally {
    if (previous === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous;
    await new Promise((resolve) => server.close(resolve));
  }
}

test("rights come from the API, never from the token", async () => {
  await withApi(
    () => ({ status: 401, body: "{}" }),
    async (seen) => {
      assert.equal(await readSessionIdentity(visit(forged)), null);
      assert.equal(seen[0].url, "/api/users/me");
      assert.equal(seen[0].headers.cookie, `access_token=${forged}`);
    },
  );
  await withApi(
    () => ({ body: JSON.stringify({ isAdmin: false, email: "a@b.test" }) }),
    async (seen) => {
      assert.deepEqual(await readSessionIdentity(visit(forged, "192.0.2.4")), {
        isAdmin: false,
        email: "a@b.test",
      });
      assert.equal(seen[0].headers["x-forwarded-for"], "192.0.2.4");
    },
  );
});

test("without a cookie nothing is asked", async () => {
  await withApi(
    () => ({ body: "{}" }),
    async (seen) => {
      assert.equal(await readSessionIdentity(visit(undefined)), null);
      assert.equal(seen.length, 0);
    },
  );
});

test("an unusable answer names nobody", async () => {
  for (const answer of [
    { body: "null" },
    { body: "not json" },
    { body: JSON.stringify({ isAdmin: "true", email: "a@b.test" }) },
    { body: JSON.stringify({ isAdmin: true }) },
    { status: 302, headers: { location: "/elsewhere" } },
    { status: 500, body: "{}" },
  ]) {
    await withApi(
      () => answer,
      async () => assert.equal(await readSessionIdentity(visit("t")), null),
    );
  }
});
