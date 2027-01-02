import "reflect-metadata";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ExecutionContext } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { withoutObscuredValues } from "src/config/obscuredValues.util";
import { OAuthGuard } from "src/oauth/guard/oauth.guard";
import {
  clearProviderPkce,
  createPkcePair,
  isPkceVerifier,
  pkceChallengeOf,
  startProviderPkce,
} from "src/oauth/pkce.util";
import {
  BridgeUploadTokenDTO,
  CompleteShareDTO,
} from "src/share/dto/shareActions.dto";
import {
  MemberPermissionsDTO,
  RenameFolderDTO,
  WrappedTeamKeyDTO,
} from "src/team/dto/team.dto";
import { requireSecureUrl } from "src/oauth/provider/genericOidc.provider";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("OAuth callback hardening");

testCase(
  "rollout mode stops new challenges and clears the verifier cookie",
  () => {
    const original = process.env.OAUTH_PROVIDER_PKCE_ENABLED;
    const cookies = new Map<string, string>();
    const response = {
      cookie: (name: string, value: string, options: object) => {
        assert.deepEqual(options, {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          maxAge: 600_000,
        });
        cookies.set(name, value);
      },
      clearCookie: (name: string, options: object) => {
        assert.deepEqual(options, {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
        });
        cookies.delete(name);
      },
    } as unknown as Parameters<typeof startProviderPkce>[0];
    try {
      delete process.env.OAUTH_PROVIDER_PKCE_ENABLED;
      const challenge = startProviderPkce(response, "oidc", 600_000, true);
      const [[cookieName, verifier]] = [...cookies];
      assert.equal(cookieName, "oauth_oidc_verifier");
      assert.ok(isPkceVerifier(verifier));
      assert.equal(challenge, pkceChallengeOf(verifier));

      process.env.OAUTH_PROVIDER_PKCE_ENABLED = "false";
      assert.equal(
        startProviderPkce(response, "oidc", 600_000, true),
        undefined,
      );
      assert.equal(cookies.has("oauth_oidc_verifier"), false);
      assert.ok(isPkceVerifier(verifier));

      process.env.OAUTH_PROVIDER_PKCE_ENABLED = "true";
      assert.ok(startProviderPkce(response, "oidc", 600_000, true));
      clearProviderPkce(response, "oidc", true);
      assert.equal(cookies.has("oauth_oidc_verifier"), false);
    } finally {
      if (original === undefined)
        delete process.env.OAUTH_PROVIDER_PKCE_ENABLED;
      else process.env.OAUTH_PROVIDER_PKCE_ENABLED = original;
    }
  },
);

const callback = (cookies: Record<string, unknown>, query: unknown) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        params: { provider: "oidc" },
        cookies,
        query,
      }),
    }),
  }) as unknown as ExecutionContext;

const guard = new OAuthGuard();
const STATE = "AbCdEfGhIjKlMnOp";

testCase("a callback without the state cookie is refused", () => {
  assert.equal(guard.canActivate(callback({}, { state: "" })), false);
  assert.equal(guard.canActivate(callback({}, {})), false);
  assert.equal(
    guard.canActivate(callback({ oauth_oidc_state: "" }, { state: "" })),
    false,
  );
});

testCase("only the exact state of this browser passes", () => {
  const cookies = { oauth_oidc_state: `${STATE}|nonce-value` };
  assert.equal(guard.canActivate(callback(cookies, { state: STATE })), true);
  assert.equal(
    guard.canActivate(callback(cookies, { state: STATE.toLowerCase() })),
    false,
  );
  assert.equal(
    guard.canActivate(callback(cookies, { state: [STATE, STATE] })),
    false,
  );
});

testCase("PKCE pairs use S256 over a fresh verifier", () => {
  const first = createPkcePair();
  const second = createPkcePair();
  assert.notEqual(first.verifier, second.verifier);
  assert.equal(isPkceVerifier(first.verifier), true);
  assert.equal(
    first.challenge,
    createHash("sha256").update(first.verifier).digest("base64url"),
  );
  assert.equal(pkceChallengeOf(first.verifier), first.challenge);
  assert.equal(isPkceVerifier("short"), false);
  assert.equal(isPkceVerifier({ toString: () => first.verifier }), false);
});

const errors = (cls: new () => object, body: unknown) =>
  validateSync(plainToInstance(cls, body ?? {}) as object);

testCase("request bodies refuse objects where text is expected", () => {
  assert.notEqual(errors(CompleteShareDTO, { e2eKey: { not: "" } }).length, 0);
  assert.notEqual(errors(CompleteShareDTO, { e2eKey: "a b" }).length, 0);
  assert.equal(errors(CompleteShareDTO, {}).length, 0);
  assert.equal(
    errors(CompleteShareDTO, { e2eKey: createPkcePair().verifier }).length,
    0,
  );
  assert.notEqual(errors(BridgeUploadTokenDTO, { label: ["x"] }).length, 0);
  assert.notEqual(
    errors(RenameFolderDTO, { name: { contains: "" } }).length,
    0,
  );
  assert.notEqual(errors(RenameFolderDTO, { name: "x".repeat(101) }).length, 0);
  assert.notEqual(errors(WrappedTeamKeyDTO, { keyVersion: "2" }).length, 0);
  assert.notEqual(
    errors(MemberPermissionsDTO, { pushNotifMode: "ALL" }).length,
    0,
  );
  assert.notEqual(
    errors(MemberPermissionsDTO, { canViewActivity: "true" }).length,
    0,
  );
});

testCase("obscured settings reach the page without their value", () => {
  const [hidden, empty, shown] = withoutObscuredValues([
    { obscured: true, value: "smtp-value", defaultValue: "fallback" },
    { obscured: true, value: null, defaultValue: "" },
    { obscured: false, value: "visible", defaultValue: "" },
  ]);
  assert.deepEqual(hidden, {
    obscured: true,
    value: "",
    defaultValue: "",
    isSet: true,
  });
  assert.equal("isSet" in empty && empty.isSet, false);
  assert.equal(shown.value, "visible");
});

testCase("provider metadata is only read over HTTPS", () => {
  for (const url of [
    "http://idp.example.test/.well-known/openid-configuration",
    "http://localhost.example.test/",
    "ftp://idp.example.test/",
    undefined,
  ]) {
    assert.throws(() => requireSecureUrl(url), /OIDC metadata/);
  }
  for (const url of ["https://idp.example.test/", "http://127.0.0.1:8080/"]) {
    assert.equal(requireSecureUrl(url), url);
  }
});

void run();
