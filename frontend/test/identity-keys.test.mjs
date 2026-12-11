import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let calls, identities, pq, publicKeys, classicalPages;
const api = {
  get: async (url) => {
    if (url === "crypto/identity/keys/me") return { data: identities };
    if (url === "crypto/identity/pq-keys/me") return { data: pq ?? null };
    if (url.startsWith("crypto/grants/me/classical")) {
      calls.push(["get", url]);
      return { data: classicalPages.shift() ?? { grants: [], next: null } };
    }
    throw new Error(`Unexpected fixture GET ${url}`);
  },
  post: async (url, data) => {
    calls.push(["post", url, data]);
    if (url === "crypto/identity/keys") return { data: { ...data, id: "k" } };
    if (url === "crypto/identity/keys/batch") return { data: publicKeys };
    if (url === "crypto/grants/bulk")
      return { data: { total: data.grants.length } };
    if (url === "crypto/grants/upgrade")
      return { data: { upgraded: data.grants.length } };
    throw new Error(`Unexpected fixture POST ${url}`);
  },
  put: async (url, data) => {
    calls.push(["put", url, data]);
    return { data: { ...data, previousVersion: 1 } };
  },
};

function load(path, mocks) {
  const module = { exports: {} };
  const source = fs.readFileSync(
    new URL(`../src/${path}`, import.meta.url),
    "utf8",
  );
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  new Function("require", "module", "exports", output)(
    (id) => mocks[id] ?? require(id),
    module,
    module.exports,
  );
  return module.exports;
}

const cryptoService = load("services/crypto.service.ts", {
  "./api.service": { __esModule: true, default: api },
  "../utils/apiPath.util": {
    apiPathSegment: (value) => encodeURIComponent(value),
  },
  "../utils/pqNotification.util": load("utils/pqNotification.util.ts", {}),
});

const masterKey = () =>
  crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
const encode = (bytes) => Buffer.from(bytes).toString("base64url");

test.beforeEach(() => {
  calls = [];
  identities = [];
  pq = null;
  publicKeys = [];
  classicalPages = [];
});

test("a new account registers an X25519 identity key and no Ed25519 key", async () => {
  const result = await cryptoService.initializeIdentityKeys(await masterKey());

  const registered = calls.filter(([, url]) => url === "crypto/identity/keys");
  assert.deepEqual(
    registered.map(([, , data]) => data.keyType),
    ["X25519"],
  );
  assert.deepEqual(Object.keys(result), ["x25519"]);
  assert.equal(typeof cryptoService.generateEd25519KeyPair, "undefined");
});

test("key repair renews an unreadable X25519 key and leaves an older Ed25519 key alone", async () => {
  const lost = await masterKey();
  const sealed = (bytes) => cryptoService.encryptPrivateKey(bytes, lost);
  identities = [
    {
      id: "x",
      keyType: "X25519",
      algorithm: "x25519",
      version: 1,
      encryptedPrivateKey: await sealed(new Uint8Array(32).fill(1)),
    },
    {
      id: "e",
      keyType: "Ed25519",
      algorithm: "ed25519",
      version: 1,
      encryptedPrivateKey: await sealed(new Uint8Array(32).fill(2)),
    },
  ];

  await cryptoService.replaceUnreadableIdentityKeys(await masterKey());

  assert.deepEqual(
    calls.map(([method, url, data]) => [method, url, data.keyType]),
    [["put", "crypto/identity/keys/rotate", "X25519"]],
  );
});

test("Team notifications are hybrid by default and every recipient opens them", async () => {
  const member = async (hybrid) => {
    const master = await masterKey();
    const pair = await cryptoService.generateX25519KeyPair();
    const entry = {
      userId: randomUUID(),
      x25519: { publicKey: encode(pair.publicKey), version: 1 },
      pqKey: null,
    };
    const keys = {
      master,
      identities: [
        {
          keyType: "X25519",
          version: 1,
          encryptedPrivateKey: await cryptoService.encryptPrivateKey(
            pair.privateKey,
            master,
          ),
        },
      ],
      pq: null,
    };
    if (hybrid) {
      const kem = await cryptoService.generateMLKEMKeyPair();
      entry.pqKey = { publicKey: encode(kem.publicKey), variant: "ML-KEM-768" };
      keys.pq = {
        encryptedPrivateKey: await cryptoService.encryptPrivateKey(
          kem.privateKey,
          master,
        ),
      };
    }
    return { entry, keys };
  };
  const withPq = await member(true);
  const classical = await member(false);
  publicKeys = [withPq.entry, classical.entry];

  await cryptoService.grantFileAccessToTeam(
    crypto.getRandomValues(new Uint8Array(32)),
    publicKeys.map(({ userId }) => ({ userId })),
    { teamFileId: "file" },
    { fileName: "report.pdf" },
  );

  const [, , { grants }] = calls.find(
    ([, url]) => url === "crypto/grants/bulk",
  );
  const opened = [];
  for (const [grant, recipient] of [
    [grants[0], withPq],
    [grants[1], classical],
  ]) {
    identities = recipient.keys.identities;
    pq = recipient.keys.pq;
    opened.push([
      JSON.parse(grant.encryptedNotification).algorithm,
      await cryptoService.decryptNotificationMetadata(
        grant.encryptedNotification,
        recipient.keys.master,
      ),
    ]);
  }
  assert.deepEqual(opened, [
    ["x25519-mlkem768-aes256gcm", { fileName: "report.pdf" }],
    ["x25519-aes256gcm", { fileName: "report.pdf" }],
  ]);
});

async function pqAccount() {
  const master = await masterKey();
  const x25519 = await cryptoService.generateX25519KeyPair();
  const kem = await cryptoService.generateMLKEMKeyPair();
  return {
    master,
    x25519,
    kem,
    identities: [
      {
        keyType: "X25519",
        version: 1,
        publicKey: encode(x25519.publicKey),
        encryptedPrivateKey: await cryptoService.encryptPrivateKey(
          x25519.privateKey,
          master,
        ),
      },
    ],
    pq: {
      variant: "ML-KEM-768",
      publicKey: encode(kem.publicKey),
      encryptedPrivateKey: await cryptoService.encryptPrivateKey(
        kem.privateKey,
        master,
      ),
    },
  };
}

test("classical grants are wrapped again with ML-KEM-768 and open to the same key", async () => {
  const account = await pqAccount();
  const stranger = await pqAccount();
  identities = account.identities;
  pq = account.pq;
  const dek = crypto.getRandomValues(new Uint8Array(32));
  const mine = await cryptoService.wrapDEKForRecipient(
    dek,
    encode(account.x25519.publicKey),
  );
  const theirs = await cryptoService.wrapDEKForRecipient(
    dek,
    encode(stranger.x25519.publicKey),
  );
  classicalPages = [
    { grants: [{ id: "g1", ...mine }], next: "g1" },
    { grants: [{ id: "g2", ...theirs }], next: null },
  ];

  assert.equal(await cryptoService.upgradeClassicalGrants(account.master), 1);

  const posts = calls.filter(([, url]) => url === "crypto/grants/upgrade");
  assert.equal(posts.length, 1);
  const [sent] = posts[0][2].grants;
  assert.deepEqual(
    [
      sent.id,
      sent.previousEncryptedFileKey,
      sent.previousEphemeralPublicKey,
      sent.previousNonce,
    ],
    ["g1", mine.encryptedFileKey, mine.ephemeralPublicKey, mine.nonce],
  );
  assert.deepEqual(
    await cryptoService.hybridUnwrapDEK(
      sent,
      account.x25519.privateKey,
      account.kem.privateKey,
    ),
    dek,
  );
  assert.deepEqual(
    calls.filter(([method]) => method === "get").map(([, url]) => url),
    ["crypto/grants/me/classical", "crypto/grants/me/classical?cursor=g1"],
  );
});

test("nothing is replaced when the server hands out a public key the account cannot open", async () => {
  const account = await pqAccount();
  const stranger = await pqAccount();
  identities = [
    {
      ...account.identities[0],
      publicKey: encode(stranger.x25519.publicKey),
    },
  ];
  pq = account.pq;
  const dek = crypto.getRandomValues(new Uint8Array(32));
  classicalPages = [
    {
      grants: [
        {
          id: "g1",
          ...(await cryptoService.wrapDEKForRecipient(
            dek,
            encode(account.x25519.publicKey),
          )),
        },
      ],
      next: null,
    },
  ];

  assert.equal(await cryptoService.upgradeClassicalGrants(account.master), 0);
  assert.equal(
    calls.some(([, url]) => url === "crypto/grants/upgrade"),
    false,
  );
});

test("an account without an ML-KEM key leaves its grants untouched", async () => {
  const account = await pqAccount();
  identities = account.identities;
  pq = null;

  assert.equal(await cryptoService.upgradeClassicalGrants(account.master), 0);
  assert.deepEqual(calls, []);
});
