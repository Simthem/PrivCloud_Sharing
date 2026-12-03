import assert from "node:assert/strict";
import test from "node:test";
import { smtpUnverifiedCertificatesWithCredentials } from "../src/utils/smtpSettings.util.ts";

const settings = (values, extra = {}) =>
  Object.entries({
    "smtp.allowUnauthorizedCertificates": "false",
    "smtp.username": "",
    "smtp.password": "",
    "smtp.generalEmail": "",
    "smtp.generalUsername": "",
    ...values,
  }).map(([key, value]) => ({ key, value, ...(extra[key] ?? {}) }));

test("unverified certificates with a username are reported", () => {
  const variables = settings({
    "smtp.allowUnauthorizedCertificates": "true",
    "smtp.username": "relay",
  });
  assert.equal(smtpUnverifiedCertificatesWithCredentials(variables, []), true);
});

test("a stored password counts until the field is cleared", () => {
  const variables = settings(
    { "smtp.allowUnauthorizedCertificates": "true" },
    { "smtp.password": { isSet: true } },
  );
  assert.equal(smtpUnverifiedCertificatesWithCredentials(variables, []), true);
  assert.equal(
    smtpUnverifiedCertificatesWithCredentials(variables, [
      { key: "smtp.password", value: "" },
    ]),
    false,
  );
});

test("the general account counts only with its own address", () => {
  const unverified = { "smtp.allowUnauthorizedCertificates": "true" };
  assert.equal(
    smtpUnverifiedCertificatesWithCredentials(
      settings({ ...unverified, "smtp.generalUsername": "noreply" }),
      [],
    ),
    false,
  );
  assert.equal(
    smtpUnverifiedCertificatesWithCredentials(
      settings({
        ...unverified,
        "smtp.generalEmail": "noreply@example.test",
        "smtp.generalUsername": "noreply",
      }),
      [],
    ),
    true,
  );
});

test("a relay without credentials may keep the option", () => {
  const variables = settings({ "smtp.allowUnauthorizedCertificates": "true" });
  assert.equal(smtpUnverifiedCertificatesWithCredentials(variables, []), false);
});
