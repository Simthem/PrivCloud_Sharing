# Scanner policies

## ZIP limits on top of fflate

fflate 0.8.4 fixes CVE-2026-122146 and CVE-2026-142183, so no scanner policy
mentions it. The repository keeps a local guard with absolute ZIP limits.

Installation and prebuild hooks verify all six fflate entry points, including
cached Docker builders. Frontend tests reproduce excessive size declarations
without allocating the requested memory, verify worker limits, and check
legitimate extraction and streamed ZIP creation. They also check that no
exception remains and the release workflow. The release gate runs them as part of its frontend suite.

Run the focused checks after installing the locked dependencies:

```sh
cd frontend
node --test test/fflate-security.test.mjs
```

Review the guard whenever the build hooks, extraction paths or fflate version
change.

## Docker Scout and other VEX consumers

The OpenVEX document lists the findings that do not affect the image, with the
evidence for each one. OpenVEX has no automatic expiry equivalent to `.snyk`.
Update or withdraw a statement after reassessment.

Both Dockerfiles copy the complete document into the final image as
`/usr/share/security/privcloud.vex.json`. Scout can discover this file in images
without attestations. The `security:scout` command supplies this document and its author explicitly,
filters only CVEs marked not affected, and fails on remaining findings. Use
`local://` to prevent a registry fallback during local analysis:

```sh
npm run security:scout -- local://IMAGE
```

Scout ignores embedded VEX files when an image already has attestations. In
that case, the release operator must attach the complete document to the exact
published image digest, using the repository's VEX path:

```sh
docker scout attestation add --file .docker/vex.json --predicate-type https://openvex.dev/ns/v0.2.0 IMAGE_DIGEST
```

No registry attestation is added by these source changes. Scanners that do not
consume OpenVEX can still report these findings. Do not disable
their entire package scan to hide that result.

References: [Snyk ignore policy](https://docs.snyk.io/developer-tools/snyk-cli/commands/ignore),
[Docker Scout OpenVEX](https://docs.docker.com/scout/how-tos/create-exceptions-vex/).

## Root start of the container

KICS reports four points on the image and `docker-compose.yaml`. No exception
hides them, they are kept so that existing installs still start:

- `USER 0` in both Dockerfiles: `runtime-init` gives the mounted folders to
  `PUID:PGID`, then drops to that identity. With `USER 1000`, a new install
  restarts in a loop because Docker creates `./data` as root, and an install
  with another `PUID` loses access to its data.
- `CHOWN`, `SETUID` and `SETGID` in `cap_add`: the only capabilities this step
  needs. The application holds none, and can no longer gain any.
- The password `XXXXXXXXXX`: a placeholder, not a secret. It stays the default
  because a certificate may have been created with it. The real password goes in
  `.env`.

"Run Without Root" in the README removes the first two.

## Historical JWT claim recovery

The provider recovery primitive first authenticates the compact JWS with the
provider's JWKS. Only then can its signed `iat` and `nbf` select a historical
validity date. A full `jwtVerify` checks the JWT structure, required temporal
claims, audience and issuer at that date. Subject and verified-email policy
must still match before an address is returned.

This historical date is used only to recover claims from stored sessions.
Normal sign-in continues to use the current clock and rejects expired tokens.
There is no decode-only fallback or Snyk Code exclusion. If a signing key is
no longer published, the token cannot be verified and recovery skips it. An
address already recorded is retained. The next valid provider sign-in records
the verified address through the normal path.

Regression tests cover forged signatures, payload tampering, unsigned tokens,
issuer/audience/subject mismatches, invalid or future validity dates, unavailable
keys, authentic expired sessions and their rejection for current sign-in.

The legacy indexing job delegates each stored provider token to this verifier.
It skips unavailable providers or failed verification and writes no address
until a verified result is available.

Refresh of existing address indexes runs independently of historical token
verification, so an unavailable provider cannot hold up that local refresh.
