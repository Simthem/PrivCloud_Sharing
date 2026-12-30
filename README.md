<h1 align="center">PrivCloud Sharing</h1>

<div align="center">

[![Release][release-badge]][releases] &ensp; [![Release Gate][gate-badge]][gate] &ensp; [![Docker Pulls][docker-badge]][docker] &ensp; [![License][license-badge]][license]

</div>

<p align="center">
  <a href="https://share.privcloud.fr/">
    <img src="https://img.shields.io/badge/Hosted%20SaaS-Try%20PrivCloud-0d9488?style=flat&amp;labelColor=30363d&amp;logo=googlechrome&amp;logoColor=white" alt="Try PrivCloud">
  </a>
  &ensp;
  <a href="https://github.com/sponsors/Simthem">
    <img src="https://img.shields.io/badge/sponsor-GitHub-db2777?style=flat&amp;logo=githubsponsors&amp;logoColor=white&amp;labelColor=30363d" alt="Sponsor PrivCloud Sharing">
  </a>
</p>

[release-badge]: https://img.shields.io/github/v/release/Simthem/PrivCloud_Sharing?sort=semver&style=flat&logo=github&logoColor=white&label=release&labelColor=30363d&color=3b82f6
[gate-badge]: https://img.shields.io/github/actions/workflow/status/Simthem/PrivCloud_Sharing/open-source-release-gate.yml?branch=main&style=flat&logo=githubactions&logoColor=white&label=release%20gate&labelColor=30363d
[docker-badge]: https://img.shields.io/docker/pulls/simthem/privcloud-sharing?style=flat&logo=docker&logoColor=white&label=docker%20pulls&labelColor=30363d&color=0284c7
[license-badge]: https://img.shields.io/badge/license-AGPL--3.0--only-64748b?style=flat&labelColor=30363d
[sponsor-badge]: https://img.shields.io/badge/sponsor-GitHub-db2777?style=flat&logo=githubsponsors&logoColor=white&labelColor=30363d

[releases]: https://github.com/Simthem/PrivCloud_Sharing/releases/latest
[gate]: https://github.com/Simthem/PrivCloud_Sharing/actions/workflows/open-source-release-gate.yml
[docker]: https://hub.docker.com/r/simthem/privcloud-sharing
[license]: ./LICENSE
[website]: https://share.privcloud.fr/
[sponsor]: https://github.com/sponsors/Simthem

---

PrivCloud Sharing is a self-hosted, end-to-end encrypted file sharing platform
for private uploads, reverse shares, team workspaces, WebDAV imports and
eIDAS-oriented PDF signing.

This public edition is designed for open-source self-hosting. Collaboration
limits are controlled by instance configuration, not by hard-coded tiers.

**Want to use PrivCloud without self-hosting?**
Try the [official hosted service](https://share.privcloud.fr/).

## What Is Included

- Link-based file sharing with expiration dates, visitor limits and passwords.
- Authenticated and anonymous reverse shares.
- Client-side AES-256-GCM encryption before upload, in the E2EE content
  format v2 for every new file. Historical v1 files remain readable.
- A random key per new personal E2E share, and encrypted file names, folder
  paths and share titles for new personal, team folder and reverse-share
  uploads.
- E2E encrypted reverse-share uploads with per-link keys in URL fragments.
- Team workspaces with shared folders, member management and access logs.
- Granular team permissions for folders, files, downloads, deletes, E2E sharing
  and signature requests.
- Team notification feed with unread counts, Web Push and encrypted metadata.
- Per-member push preferences: all file events or direct shares only.
- E2EE identity keys, access grants, enrollment tokens and ML-KEM public-key
  metadata for post-quantum-ready key exchange plumbing.
- Electronic PDF signing with standard e-mail verification or reinforced
  WebAuthn confirmation, multi-signer order, approvers, CC recipients,
  tamper-evident audit trails and PAdES-B-B/PAdES-B-T signing support.
- Public signing links for external recipients without account registration;
  OTP is required before previewing, signing, rejecting or downloading PDFs.
  The standard level therefore needs SMTP. Without it, only reinforced
  requests can be created. A link accepts five wrong codes per code and
  fifteen in total before the sender has to send a new invitation.
- E2E signing links keep their decryption key in the URL fragment, including
  encrypted Team notification actions and final signed-file downloads.
- WebDAV/Nextcloud import through local PrivCloud Companion.
- Local PrivCloud Companion for managed WebDAV uploads and Native Messaging
  integrations.
- Browser, Thunderbird, Outlook, Google Workspace and desktop integration
  scaffolds.
- OIDC and LDAP authentication.
- ClamAV integration for uploaded-file scanning.
- Local filesystem and S3-compatible storage providers.
- Progressive PDF, Office, OpenDocument, image, video and source-code previews,
  with local E2E decryption, document zoom and video fullscreen controls.
- Temporary preview-only access for external contractors, with individually
  encrypted, watermarked copies and a verifiable issuance register.
- Account passkeys for sign-in and confirmation of sensitive actions, plus
  linked-provider re-authentication for accounts without a local password.
- Server-controlled adaptive upload windows with fair sharing between active
  files, bounded resource pressure, distributed idempotent finalization and
  S3-backed multipart recovery after an application restart or replacement.
- Ordered parallel S3 range downloads with bounded memory and byte-accurate
  browser resume for individual files, including E2E streams.

See [contractor access and evidence](./docs/EXTERNAL_ACCESS.md) and
[document preview behavior](./docs/DOCUMENT_PREVIEWS.md) for their security
boundaries, configuration and limits.

## Versioning

The self-hosted edition includes the direct and resumable transfer pipeline,
Companion integrations, electronic signatures and team collaboration. Instance
settings control transfer and collaboration limits. No payment service is required.

See [CHANGELOG.md](./CHANGELOG.md) for the full list of features, fixes and CVE
patches included in the public release.

## Security Model

### End-To-End Encryption

Files are encrypted client-side using AES-256-GCM through the Web Crypto API.

- Every new file is written in the E2EE content format v2, specified in
  [docs/E2EE_CONTENT_V2.md](./docs/E2EE_CONTENT_V2.md). Its key is derived
  with HKDF-SHA256 for that file alone, and its 1,000,000-byte records are
  bound to the file identifier, their position and the end of the content. A
  record that is altered, removed, reordered, truncated or appended fails to
  decrypt. New share, Team and reverse-share keys carry a v2 floor, so
  content under them is never read as v1. The format does not prove
  freshness: an older complete state of a file under the same key still
  reads.
- Historical v1 files, shares, reverse links and Team keys are kept as they
  are. New files added to them are written in v2, nothing is re-encrypted or
  recreated.
- User uploads create or reuse a per-user master key stored in the browser.
  The server stores only verification metadata, never the cleartext key.
- Share links carry the decryption key in the URL fragment (`#key=...`), which
  browsers do not send to the server. The key only passes through the server
  when the owner chooses to include it in the recipient e-mail. The link
  e-mailed to a reverse-share owner after a deposit carries no key.
- Each new personal E2E share gets its own random key (`SHARE_DEK_V1`).
  The browser generates a 256-bit key for the share, the recipient
  link carries that key only, and the server stores it wrapped by the owner's
  master key with the share id authenticated. A master key rotation only
  rewraps it, so files are never re-encrypted and recipient links keep
  working.
- On top of that, file names and folder paths are encrypted with the share
  key before upload (`FILE_META_V1`), padded to 64-byte steps
  and bound to the share and file ids. The share title and description are
  then encrypted the same way. The server, its logs and its database only see
  a neutral `encrypted-file-<id>` name and no title, and database triggers
  refuse a readable name for such a file or a readable title next to an
  encrypted one. Recipients and owners get the real values back in the
  browser. For a signature request on such a PDF, the owner discloses its
  name for that request only.
- The same encryption covers team folder uploads, with the team key, and
  uploads to an encrypted reverse share, with its key. A team key rotation
  re-encrypts each name together with its file.
- Names stay readable for shares and uploads created before, or by an older
  client without these flags. The updated Companion encrypts names for FILE_META_V1 imports on
  direct S3 and relay routes. An older Companion is refused before the job.
- Team and folder names remain readable. Reverse-link names can be encrypted
  with K_rs, and team request subjects and notes with K_team, using the same
  respective metadata flags. Existing readable labels are not converted.
- Reverse shares generate a per-reverse-share key. The owner keeps an encrypted
  copy server-side and senders encrypt files with the key from the link
  fragment.
- Access grants carry encrypted key material for the recipient, using X25519
  and ML-KEM-768 when an active compatible recipient PQ key is available.
  Other recipients get the classical X25519 format until their browser wraps
  it again with ML-KEM-768.
- The public crypto layer stores X25519 identity keys and ML-KEM-768
  public-key metadata. Notification actions use hybrid ML-KEM/X25519
  encryption unless a team administrator turns it off.

The current web app uses per-share keys and encrypted names whatever the
flags below say, and the backend accepts them from every client that writes
v2. The flags still decide it for older clients, and select the accounts
whose reverse-link names and team request subjects are encrypted. For every
account:

```yaml
- SHARE_DEK_V1_WRITE=true
- SHARE_DEK_V1_CANARY_USERS=*
- FILE_META_V1_WRITE=true
- FILE_META_V1_CANARY_USERS=*
- FILE_META_V1_TEAM_WRITE=true
- FILE_META_V1_REVERSE_SHARE_WRITE=true
```

Existing shares keep their key and their file names. Turning a flag off later
only affects new shares: a share created with encrypted names keeps
encrypting the names of the files added to it.

The `share.contentV2Writes` and `share.contentV2Floor` settings, with their
deployment defaults `E2EE_CONTENT_V2_WRITES` and `E2EE_CONTENT_V2_FLOOR`
(both `false`), only concern older clients. With writes on, the backend
refuses their v1 uploads with `e2ee_content_v2_required`. Turning a setting
off never makes v2 content unreadable and never lifts the floor of a key.
Deployment order and rollback:
[docs/E2EE_CONTENT_V2_ROLLOUT.md](./docs/E2EE_CONTENT_V2_ROLLOUT.md).

### Encrypted Metadata And Notifications

The current web app encrypts the file names of new E2E uploads, and the title
and description of new personal shares, with the key of their share, Team
(`K_team`) or reverse share (`K_rs`). Team file request subjects and notes use
`K_team` when `FILE_META_V1_TEAM_WRITE` is selected for their creator. Upload
link names use `K_rs` when `FILE_META_V1_REVERSE_SHARE_WRITE` is selected for
the link owner. Existing readable metadata is not automatically converted.

The server still reads account and recipient addresses, team membership, team
and team folder names, sizes, counts and dates, and document names explicitly
submitted for signing. Server-generated team alerts, push messages and team
audit emails use generic text and opaque navigation identifiers. Browser-
encrypted notification details are opened only by their recipients. Team access
logs do not record an IP address. Authentication and signature evidence retain
their own IP handling.

Access grants combine X25519 and ML-KEM-768 when the recipient has an active
ML-KEM-768 key. Recipients without that key get the X25519 path, and their
browser wraps the grant again with ML-KEM-768 once they hold one. This grant
choice is independent from the team's hybrid notification setting, on by
default.
Old grants remain readable. Team key rotation stages encrypted share titles
and request subjects and commits them atomically with the new key. A failed or
incomplete metadata rotation prevents completion and can be resumed.

Direct S3 download URLs are temporary authorizations to fetch an object.
They are unrelated to electronic document signatures. For E2E files they
contain a neutral file identifier and a generic content type, never a readable
file name or decryption key. The storage provider still sees sizes and transfers.

Deploy migrations `20261002120000_extend_file_meta_v1` and
`20261002140000_e2e_metadata_hardening` before starting the updated backend.
The latter also replaces names in older server-generated team notifications
with generic text. Convert any legacy signing P12 as documented before deployment.

### Public Signing Links

Signing URLs are public no-login recipient flows. Standard requests verify
mailbox control with a short-lived e-mail code; reinforced requests bind the
decision to an authenticated account and a fresh WebAuthn assertion over the
exact displayed document, versioned consent and action. PrivCloud's reinforced
profile implements an advanced electronic signature in accordance with the
requirements of Article 26 of the eIDAS Regulation and produces an
exportable, platform-signed evidence bundle. It is not a qualified electronic
signature (QES). Signing API and PDF responses set no-store and noindex headers
to reduce accidental indexing and caching.

### Direct WebDAV Transfers

Companion can upload file bytes directly to S3 using the existing direct-upload
configuration and a share-scoped token. The API checks authorization, quotas,
part lengths and finalization. It does not receive the WebDAV credentials or
the E2E key. File names are encrypted locally when FILE_META_V1 is selected.
Local storage and older or relay-only servers retain the established upload
route. Small WebDAV download packets are combined into bounded native frames.

Install the updated Companion together with the updated API. Package builders
and Linux installers include its new `direct-upload.mjs` runtime module.

### WebDAV And Companion

WebDAV imports run locally through PrivCloud Companion. The application server
never contacts the WebDAV target and never receives its credentials.

PrivCloud Companion runs locally on the user's device. It receives a local
browser token and a short-lived share-scoped Bridge upload token, never the web
app cookies. WebDAV credentials are kept in memory for the active job.

### Dependency Hardening

The Docker build and package manifests include targeted security pins and
overrides. Current hardening includes:

- OpenSSL 3.6.4 branch-snapshot runtime, with exact artifact checks, dynamic
  Node linkage validation in cache mode and compile-time validation in full
  source mode, for CVE-2026-2673.
- Caddy built from source with patched Go dependencies.
- Go 1.26.5 builder stages.
- `golang.org/x/sys@v0.47.0` for CVE-2026-39824 scanner findings.
- `brace-expansion` 5.1.6 in the backend, frontend and docs lockfiles and 5.0.13
  in the Docker-bundled npm copy, for CVE-2026-45149, CVE-2026-102276,
  CVE-2026-102277 and CVE-2026-102278.
- Backend and docs `qs>=6.15.2` for the Dependabot `qs#67` advisory.
- Pinned overrides for vulnerable transitive packages used by backend,
  frontend, docs and Docker-bundled npm tooling.

## Quick Start

### Docker Compose

1. Copy or edit `docker-compose.yaml`.
2. Set `APP_URL` to the public URL of your instance.
3. Set the signing certificate variables if you want PDF signing.
4. Start the service:

```bash
docker compose up -d
```

By default the compose example binds the application to
`127.0.0.1:3000`. Put a reverse proxy such as Caddy, Nginx or Traefik in front
of it for public HTTPS traffic.

Compose persists its SQLite database in the repository-level
`./data/pingvin-share.db`. A plain `npx prisma migrate deploy` launched from
`backend/` targets the separate development database at
`backend/data/pingvin-share.db`. To migrate the Compose database explicitly,
use the unambiguous root command:

```bash
npm run db:compose:migrate
```

### Run Without Root

The container starts as root only to give the mounted folders to `PUID:PGID`
(`1000:1000` by default). It then drops every privilege for good: the
application, the migrations and the health probe never run as root. This start
is the default because Docker creates a missing `./data` folder as root, which
an unprivileged container could not write to.

To start without root at all, prepare the folder once:

```bash
docker compose down
mkdir -p data/images
sudo chown -R 1000:1000 data
```

Then edit the service in `docker-compose.yaml`: uncomment
`user: "1000:1000"`, delete the `cap_add` list and run `docker compose up -d`.
With this setting `PUID` and `PGID` are ignored. Use the IDs of the owner of
the folder in `user` if they are not `1000:1000`. Caddy then logs that it
cannot save its own state, which has no effect here since it holds no
certificate.

### Local Development Build

```bash
docker compose build
docker compose up -d
```

The default `Dockerfile` uses OpenSSL/Node builder cache images pinned by
registry manifest digest. The cache registry for this repository is
`simthem/privcloud-sharing`. Refresh the caches from `Dockerfile.full-build`, whose
exported stages contain verified OpenSSL 3.5.10 LTS and Node.js 24.24.0 builds
and upgraded Debian packages:

```bash
docker buildx build --platform linux/amd64 --pull --no-cache \
  -f Dockerfile.full-build --target openssl-builder \
  --build-arg BUILD_JOBS=4 --provenance=false --load \
  -t simthem/privcloud-sharing:openssl-builder-cache .
docker buildx build --platform linux/amd64 \
  --no-cache-filter node-source-builder,node-builder \
  -f Dockerfile.full-build --target node-builder \
  --build-arg BUILD_JOBS=4 --provenance=false --load \
  -t simthem/privcloud-sharing:node-builder-cache .
trivy image --scanners vuln simthem/privcloud-sharing:openssl-builder-cache
trivy image --scanners vuln simthem/privcloud-sharing:node-builder-cache
```

`BUILD_JOBS` bounds parallel C/C++ compilation (default: 4). Both caches
start from clean Debian stages, without the compiler dependencies. The Node
cache includes its shared OpenSSL libraries and checks its version and linkage.
Rebuild the exported stages without cache to refresh Debian security updates.

For a local build with an already loaded Node builder cache, map the pinned
reference to it with
`--build-context simthem/privcloud-sharing:node-builder-cache@sha256:<NODE_BUILDER_SHA256>=docker-image://privcloud-node-builder:24.24.0-local`.
The Dockerfile checks the Node and OpenSSL versions and shared-library paths.
For a release build, set the reference to the verified registry manifest digest.

After reviewing the scans and publishing the two cache images, retrieve their
**registry manifest digests** with `docker buildx imagetools inspect`. Update
`OPENSSL_BUILDER_SHA256` and `NODE_BUILDER_SHA256` and the OpenSSL/Node version assertions in `Dockerfile`
together. A local image ID is a configuration digest and cannot replace a
registry manifest digest. Republishing a tag alone does not update a pinned build.

To build the complete application directly from source, use:

```bash
docker build -f Dockerfile.full-build -t privcloud-sharing:full-build .
```

Cache-stage validation does not replace building and testing the final application
image after updating its cache references.

## Local release checks

Use Node.js 24.15 or later, Python 3, OpenSSL and Google Chrome. Install the
locked dependencies before running checks:

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm --prefix docs ci
npm --prefix scripts ci
npm --prefix verification/contractor ci
npm run test:release
npm run security:audit
npm run lint
npm --prefix backend run build
npm --prefix frontend run build
npm --prefix docs run build
npm run build:client-tools -- --base-url https://files.example.org
```

The release suite creates disposable SQLite databases and synthetic HTTPS
fixtures. The verification suite includes CPU-intensive measurements. It does
not connect to an operator's application or publish release artifacts.

## Configuration

Common environment variables:

| Variable | Description | Default |
|---|---|---|
| `APP_URL` | Public URL used in emails, signing links and integrations | _(required for production)_ |
| `TRUST_PROXY` | Set to `true` when the container is behind a reverse proxy | `false` |
| `CADDY_DISABLED` | Disable the built-in Caddy reverse proxy | `false` |
| `TEAM_MAX_MEMBERS` | Max members per team, `0` means unlimited | `30` in compose example |
| `TEAM_MAX_OWNED_TEAMS` | Max teams a user can own, `0` means unlimited | `0` |
| `TEAM_MAX_FOLDERS` | Max shared folders per team, `0` means unlimited | `10` in compose example |
| `TEAM_MAX_EXTERNAL_SEATS` | Max active or pending contractor accesses per team, `0` means unlimited | `0` |
| `TEAM_MAX_SHARE_SIZE` | Max bytes per team share, unset or `0` means unlimited | _(none)_ |
| `TEAM_TOTAL_STORAGE_BYTES` | Total bytes per team, unset or `0` means unlimited | _(none)_ |
| `NODE_MAX_OLD_SPACE_SIZE` | Backend V8 heap size in MB | `3072` |
| `UPLOAD_MAX_CHUNK_BYTES` | Process-wide upload chunk safety ceiling | `50000000` |
| `UPLOAD_ANONYMOUS_MAX_CHUNK_BYTES` | Max accepted upload chunk body size without an authenticated account | `35000000` |
| `UPLOAD_AUTHENTICATED_MAX_CHUNK_BYTES` | Max accepted upload chunk body size for authenticated users | `50000000` |
| `S3_PROXY_URL` | Optional dedicated proxy for public S3 endpoints; `NO_PROXY` remains authoritative | _(none)_ |
| `S3_MAX_CONCURRENT_UPLOADS` | Adaptive global UploadPart ceiling | `6` |
| `S3_MIN_CONCURRENT_UPLOADS` | Minimum upload window under resource pressure | `2` |
| `S3_MAX_CONCURRENT_PER_FILE` | Maximum slots one otherwise-idle file can borrow | `6` |
| `S3_MAX_CONCURRENT_DOWNLOADS` | Adaptive global S3 range-read ceiling | `6` |
| `S3_MAX_CONCURRENT_PER_DOWNLOAD` | Maximum range reads for one large download | `6` |
| `S3_HTTP_SOCKET_BUFFER_BYTES` | Bounded high-water mark for the explicit production proxy transport | `1048576` |
| `AWS_REQUEST_CHECKSUM_CALCULATION` | SDK request checksum policy; `WHEN_REQUIRED` avoids the optional single-threaded CRC32 transform | `WHEN_REQUIRED` |
| `AWS_RESPONSE_CHECKSUM_VALIDATION` | SDK response checksum policy; required checks remain enabled without optional CRC validation | `WHEN_REQUIRED` |
| `S3_DIRECT_BROWSER_UPLOAD_ENABLED` | Authorize short-lived, exact-length browser `UploadPart` URLs and fall back idempotently to the Nest relay when the endpoint/CORS is unavailable | `false` |
| `S3_DIRECT_BROWSER_UPLOAD_ADDRESSING_MODE` | Browser upload addressing: `path`, `virtual-host` or `dual` | `path` |
| `S3_DIRECT_BROWSER_CONNECTIONS_PER_ORIGIN` | Maximum HTTP/1.1 upload requests assigned to each browser-visible S3 origin | `6` |
| `S3_DIRECT_BROWSER_MAX_CONCURRENCY` | Safety ceiling across all direct upload parts in one browser page; the effective value is also bounded by the available origins | `32` |
| `S3_DIRECT_BROWSER_UPLOAD_ENDPOINTS` | Up to four optional comma-separated, browser-visible HTTPS S3 endpoints/CNAMEs that target the same account and bucket | _(none)_ |
| `S3_DIRECT_BROWSER_URL_TTL_SECONDS` | Lifetime of one exact-part signed URL (bounded to 60-900 seconds) | `300` |
| `S3_DIRECT_BROWSER_DOWNLOAD_ENABLED` | Authorize one-object direct browser GETs while keeping access checks, counters, notifications and Team audit in Nest | `false` |
| `S3_DIRECT_BROWSER_DOWNLOAD_MAX_CONCURRENCY` | Maximum direct S3 ranges fetched concurrently, bounded to six per signed origin and by the browser buffer | `24` |
| `S3_DIRECT_BROWSER_DOWNLOAD_PART_BYTES` | Direct-browser range size; E2E ranges are aligned to encryption records | `33554432` |
| `S3_DIRECT_BROWSER_DOWNLOAD_THRESHOLD_BYTES` | File size from which the streaming direct-browser path uses parallel ranges | `67108864` |
| `S3_DIRECT_BROWSER_DOWNLOAD_MAX_BUFFER_BYTES` | Hard cap for completed out-of-order ranges in browser memory | `201326592` |
| `S3_DIRECT_BROWSER_DOWNLOAD_URL_TTL_SECONDS` | Lifetime of a resumable direct GET URL (bounded to 60-3600 seconds) | `900` |
| `S3_ALLOW_OPTIONAL_CHECKSUMS` | Explicit opt-in required before optional SDK checksums can be enabled | `false` |
| `S3_ADAPTIVE_PRESSURE_SAMPLES` | Consecutive CPU/event-loop pressure samples required before reducing the window | `3` |
| `S3_PARALLEL_DOWNLOAD_ENABLED` | Aggregate ordered S3 ranges for large full-file downloads | `true` |
| `S3_DOWNLOAD_PART_BYTES` | S3 download range size | `16777216` |
| `S3_HEALTH_TIMEOUT_MS` | Timeout for the readiness probe using the real S3 data-plane client | `10000` |
| `S3_DOWNLOAD_MAX_BUFFER_BYTES` | Per-flow download prefetch memory ceiling | `134217728` |
| `S3_MULTIPART_RECOVERY_ENABLED` | Recover multipart state from S3 after an application restart or replacement | `true` |
| `S3_MULTIPART_STALE_ABORT_HOURS` | Minimum S3 age before a demonstrably orphaned multipart may be aborted | `48` |
| `SIGNING_CERTIFICATE_PATH` | Path to P12/PFX signing certificate | _(none)_ |
| `SIGNING_CERTIFICATE_PASSWORD` | Password for the signing certificate | _(none)_ |
| `SIGNING_TSA_URL` | RFC 3161 timestamp authority URL | optional |
| `SIGNING_TSA_TRUSTED_LIST_URL` | Trusted List checked every day for the pinned TSA certificate authority, trace e-mailed to the administrators | _(none, check disabled)_ |
| `SIGNING_TSA_LOTL_URL` | EU List of Trusted Lists that must authorize the signer of that Trusted List | `https://ec.europa.eu/tools/lotl/eu-lotl.xml` |
| `SIGNING_TSA_REQUIRE_QUALIFIED_STATUS` | `true` refuses to timestamp unless a recent check confirmed the TSA as a granted qualified service | `false` |
| `SIGNING_TSA_TRUSTED_LIST_MAX_AGE_DAYS` | Maximum age of that confirmation | `7` |
| `SIGNING_EVIDENCE_RETENTION_YEARS` | Finalized PDF/evidence retention after source deletion (1-30) | `10` |
| `SHARE_DEK_V1_WRITE` | `true` lets the selected accounts create personal E2E shares with their own random key from an older client. The current web app always does | `false` |
| `SHARE_DEK_V1_CANARY_USERS` | Accounts selected for `SHARE_DEK_V1_WRITE`: comma-separated user ids or e-mail addresses, `*` for all | _(none)_ |
| `SHARE_DEK_V1_ROLLOUT_PERCENT` | Additional stable share of accounts (0-100), from a hash of their id | `0` |
| `SHARE_DEK_V1_READ` | `false` stops serving wrapped share keys to owners, recipient links keep working | `true` |
| `FILE_META_V1_WRITE` | `true` also encrypts file names and folder paths of those shares from an older client, for the selected accounts | `false` |
| `FILE_META_V1_CANARY_USERS` | Accounts selected for `FILE_META_V1_WRITE`, which must also be selected for `SHARE_DEK_V1` | _(none)_ |
| `FILE_META_V1_ROLLOUT_PERCENT` | Additional stable share of accounts, independent of the `SHARE_DEK_V1` one | `0` |
| `FILE_META_V1_TEAM_WRITE` | `true` encrypts team file request subjects and notes, and the names of E2E team folder uploads from an older client, with the team key, when the creator is selected for `FILE_META_V1_WRITE` | `false` |
| `FILE_META_V1_REVERSE_SHARE_WRITE` | `true` encrypts upload link names, and the names of uploads to an E2E reverse share from an older client, with its key, when its owner is selected for `FILE_META_V1_WRITE` | `false` |
| `E2EE_CONTENT_V2_WRITES` | Default of `share.contentV2Writes`: `true` refuses v1 uploads from older clients with `e2ee_content_v2_required` | `false` |
| `E2EE_CONTENT_V2_FLOOR` | Default of `share.contentV2Floor`: `true` makes intermediate clients create keys that only accept v2 | `false` |
| `HTTP_PROXY` / `HTTPS_PROXY` | System proxy for outbound traffic | _(none)_ |
| `GLOBAL_AGENT_HTTP_PROXY` | Node.js global-agent proxy URL | _(none)_ |
| `GLOBAL_AGENT_NO_PROXY` / `NO_PROXY` | Hosts that bypass the proxy | _(none)_ |

With `dual`, a path-style endpoint
`https://<region-endpoint>/<bucket>/...` and virtual-host endpoint
`https://<bucket>.<region-endpoint>/...` form two distinct browser origins. Six
HTTP/1.1 connections per origin provide a 12-request page window without
raising the usual six-connection pool on either origin. Optional CNAMEs must
resolve to the same S3-compatible storage service and bucket and use a valid
TLS certificate; virtual-host-style custom domains may also require wildcard
DNS and TLS configuration. Consult the storage provider's addressing and CORS
documentation before exposing an additional browser origin.

Configure the S3 bucket CORS policy with the exact public application origin
(never `*` when the deployment can avoid it), methods `PUT`, `GET` and `HEAD`,
and the request headers required by the storage provider. Expose `ETag`,
`Content-Length`, `Content-Range`, `Content-Disposition` and `Content-Type`;
direct ranged download resumption needs `Content-Range`. Every additional
browser-visible S3 origin must also be allowed by the application's CSP
`connect-src` when a strict CSP is deployed.

Successful direct uploads and downloads keep large bodies off Nest, SafeLine
and the application server NIC. Authentication, configured size limits,
authorization and idempotent finalization remain server-side. The 12-upload
window belongs to one browser page and is shared by that page's active files;
it is not a global
cluster scheduler. Each browser therefore keeps an independent direct window,
while actual and aggregate throughput still depends on client hardware, the
network and S3 endpoint capacity.

`ETag` is diagnostic only for uploads: the backend finalizes from S3's
authoritative `ListParts` response. A transient failure opens a circuit breaker
only for the affected origin/candidate; the page can keep using the healthy
origin. The Worker switches the part to the Nest relay only after a durable
CORS/protocol incompatibility or when no direct candidate remains. The part
number is safely replaced, not duplicated, and relay concurrency stays
separate behind the server's adaptive slots, queues and memory limits.

`UPLOAD_MAX_CHUNK_BYTES` is the process-wide safety ceiling. Each effective
anonymous or authenticated limit is the lower of that ceiling and its profile
value. Raise both explicitly when testing a profile above 50 MB; `/api/configs`
publishes the result, and the backend independently enforces it on every
request. Keep reverse-proxy request-body ceilings above the selected value as
well; the application still rejects streams above its configured profile.

For production, also configure SMTP, OIDC/LDAP, storage provider settings,
ClamAV and legal pages from the admin UI or generated configuration.

+Account verification, administrator invitations and team invitations use a
transactional, encrypted email outbox. Apply the bundled Prisma migrations
before starting the new backend, and configure every replica with the same
stable `JWT_SECRET`: it derives the outbox encryption key. Before rotating that
secret, let rows with `EmailOutbox.sentAt IS NULL` drain or retain the old
secret until they have been delivered. Delivery is intentionally at-least-once
with a stable `Message-ID`; after the rare crash between SMTP acceptance and
the database acknowledgement, a relay that does not deduplicate that ID may
deliver one duplicate. Monitor the generic `Queued email delivery failed`
warning and the pending row count; recipient addresses, links and temporary
passwords remain encrypted in the database.


## Proxy Support

If the server reaches the internet through an HTTP proxy, set both the system
proxy variables and the Node.js global-agent variables:

```yaml
environment:
  - GLOBAL_AGENT_HTTP_PROXY=http://your-proxy:3128
  - GLOBAL_AGENT_NO_PROXY=localhost,127.0.0.1,::1
  - HTTP_PROXY=http://your-proxy:3128
  - HTTPS_PROXY=http://your-proxy:3128
  - NO_PROXY=localhost,127.0.0.1,::1
```

The entrypoint preloads `/opt/app/backend/global-agent-bootstrap.js` for the
backend automatically. Remove any old `NODE_OPTIONS` setting that preloads
`global-agent/bootstrap` before recreating the container.

If you build the image behind a proxy, pass build args too:

```yaml
build:
  context: .
  args:
    HTTP_PROXY: http://your-proxy:3128
    HTTPS_PROXY: http://your-proxy:3128
```

## WebDAV And PrivCloud Companion

The upload page can import files from WebDAV/Nextcloud accounts.

- PrivCloud Companion runs locally on the client device for WebDAV imports,
  local encryption and Native Messaging integrations.
- The Docker image exposes install assets under `/install/...` when built with
  the integration sources.

Companion source and setup notes live in [bridge/README.md](./bridge/README.md).

## Integrations

The `integrations/` folder contains publishable scaffolds:

- browser extension;
- Thunderbird extension;
- Outlook add-in;
- Google Workspace add-on;
- Windows and macOS Native Messaging registration helpers.

Generate versioned, instance-bound artifacts and their checksums with:

```bash
npm run build:companion
npm run build:integrations -- --base-url https://share.your-domain.example
```

To generate everything in one pass:

```bash
PRIVCLOUD_BASE_URL=https://share.your-domain.example npm run build:client-tools
```

Only browser, mail and desktop Companion artifacts are produced. Review
[integrations/PUBLISHING.md](./integrations/PUBLISHING.md) before publishing
them.

## Electronic Signature Setup

PDF signing requires a P12/PFX certificate:

```yaml
environment:
  - SIGNING_CERTIFICATE_PATH=/opt/app/backend/data/signing/certificate.p12
  - SIGNING_CERTIFICATE_PASSWORD=${SIGNING_CERTIFICATE_PASSWORD}
  - SIGNING_EVIDENCE_RETENTION_YEARS=10
  # - SIGNING_TSA_URL=https://freetsa.org/tsr
```

Put the password in a `.env` file next to `docker-compose.yaml`, between single
quotes so that a `$` is kept as is, and run `chmod 600 .env`:

```bash
SIGNING_CERTIFICATE_PASSWORD='change-me'
```

Generate the seal certificate with `scripts/generate-signing-cert.sh`. It
builds a three-level PKI and never prompts:

```text
PrivCloud Root CA                  (20 years, keep offline)
  +-- PrivCloud Signing CA         (10 years)
        +-- PrivCloud Sharing PDF Signing   (5 years, certificate.p12)
```

```bash
CA_KEY_PASSWORD=change-me ./scripts/generate-signing-cert.sh ./data/signing "$SIGNING_CERTIFICATE_PASSWORD"
```

The similarly named output files have different roles; the two private keys
are not duplicates:

| File | Private? | Production VM after generation |
| --- | --- | --- |
| `certificate.p12` | Yes: document-seal key | **Keep**; this is the only private-key file the running service reads. Protect it with a strong, unique `SIGNING_CERTIFICATE_PASSWORD`. |
| `ca/root-ca.key` | Yes: root CA key | **Remove after a verified offline backup.** It is needed only on an isolated issuance machine when a new Signing CA must be created. Compromise would allow a new trusted CA chain to be forged. |
| `ca/signing-ca.key` | Yes: intermediate CA key | **Remove from production too.** Archive it offline if the same intermediate may issue another seal certificate; otherwise destroy it after the P12 and backups have been verified. The current script creates a new intermediate on each run. |
| `ca/root-ca.pem` | No | Public root certificate used while generating the chain; safe to retain. |
| `root-ca.pem` | No | Intentional copy of `ca/root-ca.pem`, published as the verifier trust anchor; safe to retain. |
| `ca/signing-ca.pem` | No | Public intermediate certificate; safe to retain, though runtime signing does not require it separately because it is included in the P12. |

After generation, verify the P12 and chain, copy the CA material to encrypted
offline media, verify that backup and its recorded root fingerprint, then
remove both `ca/*.key` files from the production VM. Also remove them from VM
snapshots, deployment bundles and ordinary backups; deleting the live files
does not remove existing copies. The runtime needs only `certificate.p12`, its
password, and optionally the public `root-ca.pem`. `CA_KEY_PASSWORD` is an
issuance secret and must not be configured in the running application.

Perform renewals on the isolated issuance machine: restore the backed-up
`ca/root-ca.key` and matching `ca/root-ca.pem`, run the script there, verify
that the root fingerprint is unchanged, and deploy only the new
`certificate.p12` plus public certificates. Never regenerate a lost root key
under the same name: that creates a different trust anchor. Public TLS
authorities such as Let's Encrypt only issue server certificates and cannot
issue this document-signing certificate.

The backend reads only a P12 protected by PBES2 with AES and a SHA-256 (or
stronger) MAC, which is the profile the script exports. A P12 made by an
earlier version of the script (PBE-SHA1-3DES with a SHA-1 MAC) or by another
tool with RC2 is refused, and the backend reports it at startup. Convert it
once, keeping its password, key and chain:

```bash
SIGNING_CERTIFICATE_PASSWORD=change-me ./scripts/convert-signing-p12.sh ./data/signing/certificate.p12 ./data/signing/certificate-aes.p12
```

Then point `SIGNING_CERTIFICATE_PATH` at the new file, or replace the old file
with it, and restart the backend.

Every accepted timestamp is archived with its raw request (`.tsq`) and response
(`.tsr`). The attestation and the forensic dossier downloads carry these
exchanges, so the request nonce and the untouched TSA answer stay checkable.

With `SIGNING_TSA_TRUSTED_LIST_URL` set (the Spanish list,
`https://tsl.digital.gob.es/TSL.xml`, for the configured Sectigo service), a
daily job downloads the Trusted List, checks its XML signature and that the EU
List of Trusted Lists, itself signed, authorizes its signer for its territory,
then checks that every certificate pinned in
`SIGNING_TSA_TRUSTED_CERT_SHA256` still belongs to a granted qualified time
stamp service (QTST) and that the list is not past its announced next update.
The trace (list SHA-256, sequence number, list and LOTL signers, status of each
pinned certificate) is
stored, joined to the attestation and the forensic dossier of every request
finalized afterwards, and e-mailed to the instance administrators every day,
flagged as an alert when the result is not OK. Without SMTP it stays in the
database and in the logs. A failed download is retried an hour later,
and the trace records its cause. The instance must reach
`tsl.digital.gob.es` and `ec.europa.eu` over HTTPS, so an egress proxy has to
allow them next to `timestamp.sectigo.com`. `SIGNING_TSA_REQUIRE_QUALIFIED_STATUS=true` then
refuses to timestamp, so to finalize, until a check younger than
`SIGNING_TSA_TRUSTED_LIST_MAX_AGE_DAYS` confirms the qualified status. The
list to use is the one of the country where the TSA provider is established and
supervised, whatever the country of the platform or of the signers: a
qualified timestamp has the same effect in every Member State (eIDAS Article
41). Sectigo (Europe) SL is supervised in Spain, hence the Spanish list.

For production, use an appropriate certificate and timestamp authority for your
legal context. The built-in flow creates PAdES-B-B signatures and upgrades them
to PAdES-B-T when a validated RFC 3161 timestamp service is configured. Legal
qualification depends on the certificate, identity process and trust service
you configure.

A signer who lost a passkey removes it from the "Signing passkeys" section of
the account, or enrolls a new one from the signing page under the same
conditions as the first. An administrator can reset every signing passkey of an
account from the user form. Documents already signed keep their evidence, since
the public key and the sealed enrollment are copied on each signer when they
sign.

Evidence is split in two platform-signed objects. The forensic dossier, kept
by PrivCloud, freezes at each decision what attributes it: IP address, user
agent, account and directory identifiers (OIDC subject, LDAP DN), raw WebAuthn
values, public key, signed passkey enrollment, transaction manifest and the full
audit trail. The attestation, given to every party, holds the identity needed
(name, e-mail), a random evidence identifier, the date, the method, the
document and consent hashes, and the salted SHA-256 of each signer's forensic
record and of the whole dossier. The PDF certificate page shows the same data
and "IP address: recorded in the forensic dossier". The salt and the random
identifier keep the published hashes useless for guessing an identifier.

Parties download the attestation from the document page. A signer with an
account also gets their own forensic record there (right of access). An
instance administrator exports the complete dossier for a dispute or a legal
request through `GET /api/signing/admin/documents/:id/forensic`, and each
export is recorded in the audit trail. Verify offline from `backend/` with
`npm run verify:evidence -- attestation.json signed.pdf`, and add
`--forensic forensic.json` to re-verify the WebAuthn assertions, account
binding, contributions and audit chain against the hashes the parties hold.
Add `--ca root.pem` to validate the platform certificate chain as well as the
attestation, dossier and embedded PAdES signatures. The file may hold several
PEM certificates, for instance the current root and the certificate that sealed
records before a change of PKI. `--trusted-list` takes the national Trusted
List of the TSA (`https://tsl.digital.gob.es/TSL.xml` for Sectigo), not the EU
List of Trusted Lists, which only points to the national lists and goes with
`--lotl eu-lotl.xml`. The sealed PDF carries the exact source approved by
the signers as the `privcloud-source.pdf` attachment, and the verifier checks it
against every signed WebAuthn manifest (`--source source.pdf` checks a separate
copy instead).

#### Verifying a signature for an expert or a court

The verifier is part of the public repository, runs offline and never contacts
PrivCloud. Its point is that the expert does not have to trust PrivCloud: the
dossier kept by PrivCloud is checked against copies that the parties hold.

1. Gather the files, each from the source indicated:

   | File | Provided by | Holds |
   |------|-------------|-------|
   | `signed.pdf` | any party (their own copy) | the sealed PDF and the approved source attached as `privcloud-source.pdf` |
   | `attestation.json` | any party (document page, "Evidence attestation") | identities, dates, hashes, the hash of the forensic dossier and the raw RFC 3161 exchanges of the seals, signed by PrivCloud |
   | `forensic.json` | the PrivCloud administrator, on request (`GET /api/signing/admin/documents/:id/forensic`) | IP addresses, account and directory identifiers, raw WebAuthn assertions, full audit trail |
   | `root-ca.pem` | PrivCloud operator (`data/signing/root-ca.pem`) | the PrivCloud Root CA, trust anchor of every seal |
   | `tl.xml` | the Trusted List of the TSA's country, listed in the EU List of Trusted Lists (`https://ec.europa.eu/tools/lotl/eu-lotl.xml`) | the certificate of the qualified TSA and its status over time |
   | `eu-lotl.xml` | the EU List of Trusted Lists | which certificate may sign each national list |

   The Trusted List is itself the trust anchor of a qualified TSA: it
   publishes the TSA certificate authority, so no separate TSA root is needed.
   The configured Sectigo qualified TSA is listed by Spain:

   ```bash
   curl -o tl.xml https://tsl.digital.gob.es/TSL.xml
   curl -o eu-lotl.xml https://ec.europa.eu/tools/lotl/eu-lotl.xml
   ```

   The verifier checks the XML signature of both lists, that the EU list
   authorizes the signer of the national one, and prints the signer of the EU
   list with the Official Journal publication its certificate can be compared
   with. For a TSA that is not qualified, pass its root instead with
   `--tsa-ca tsa-root.pem`, taken from the certificate repository of that TSA.

2. Install the verifier (Node.js 24 and OpenSSL are required):

   ```bash
   git clone https://github.com/Simthem/PrivCloud_Sharing.git
   cd PrivCloud_Sharing/backend
   npm ci
   ```

3. Check the attestation alone, which is what every party can do:

   ```bash
   npm run verify:evidence -- /path/attestation.json /path/signed.pdf --ca /path/root-ca.pem
   ```

4. Check everything, with the detailed report:

   ```bash
   npm run verify:evidence -- /path/attestation.json /path/signed.pdf --forensic /path/forensic.json --ca /path/root-ca.pem --trusted-list /path/tl.xml --lotl /path/eu-lotl.xml --verbose
   ```

The command prints `PrivCloud evidence: VALID` and exits with code 0, or
prints `PrivCloud evidence: INVALID` with the failed check and exits with
code 1. With `--verbose` it also prints a report section by section
(Attestation, Forensic, WebAuthn and Manifest per signer, CMS, Timestamp per
seal, Trusted List, EU List of Trusted Lists), including after a failure, so an auditor can follow every check without
reading the code. What a valid result establishes:

| Check | Establishes |
|-------|-------------|
| Attestation and dossier CMS signatures, `--ca` chain | both files were issued by the platform and not modified |
| Seal chain PrivCloud Sharing PDF Signing > PrivCloud Signing CA > PrivCloud Root CA | every seal ends at the published trust anchor |
| Final PDF hash, ByteRange and embedded PAdES seal | the PDF is the finalized one, unchanged since sealing |
| Embedded source against every manifest | each signer approved exactly this source document |
| Every signer signed | the request was complete when sealed |
| Dossier hash against the attestation | the dossier is the one frozen at finalization, not rebuilt later: the hash comes from a copy held by a party |
| Each signer record against its hash (also printed in the PDF) | network data and identifiers were not altered after the signature |
| WebAuthn assertion, challenge, RP ID, origin, UP and UV flags | the signer's private key signed this transaction with user verification |
| Signed passkey enrollment against the manifest account | this public key belongs to the account that signed |
| Consent hash and applied contribution against the manifest | the consent text, signature image and field values shown are the approved ones |
| Recomputed audit chain | no event was inserted, removed or altered |
| RFC 3161 token, imprint, nonce against the archived request, archived `.tsr` | each seal was timestamped at the stated time by that TSA |
| TSA critical `timeStamping` EKU, validity and chain at generation time, up to a certificate the Trusted List publishes | the TSA certificate was entitled to issue the token when it did |
| Trusted List service type and status at generation time | the TSA was a qualified time stamp service (QTST) with a granted status on that date |
| XML signature of the Trusted List, signer authorized by the signed EU List of Trusted Lists | the list read is the one the supervisory body published, unmodified |

The last link, from the signer of the EU List of Trusted Lists to the
certificates the Commission publishes in the Official Journal of the European
Union, is left to the expert: the report prints that certificate and the
Official Journal reference.

Two exports of `forensic.json` requested at different dates are identical: the
exported dossier is the one frozen at finalization and its hash never changes.
Each export is still recorded in the live audit trail of the request.

With several signers, each one approves the same source and their own
contribution (signature image, type and field values). Before sealing, the
server, or the requester's browser for an end-to-end encrypted request, rebuilds
every contribution and refuses to finalize if one differs from the manifest that
signer approved. The evidence bundle carries these applied contributions and the
verifier checks each of them, as well as that every signer signed. Each signer
also gets a visual block of their own: a detected or shared signature area is
split between the signers, and signers without a field are laid out in a grid,
so handwritten or uploaded signatures never overlap.

## Repository Layout

| Path | Purpose |
|---|---|
| `backend/` | NestJS API, Prisma schema, signing, teams and storage services |
| `frontend/` | Next.js web app |
| `bridge/` | Local PrivCloud Companion source and Native Messaging templates |
| `integrations/` | Browser, mail and desktop integration scaffolds |
| `docs/` | Documentation tooling |
| `scripts/` | Docker and operational helper scripts included in the public build |

## Upgrade Notes

When upgrading an existing instance:

1. Back up the `data/` directory and database.
2. Pull the new image or rebuild locally.
3. Start the container and let Prisma migrations run.
4. Check the logs for compatibility warnings.
5. Verify login, upload, team folders, WebDAV import and signing flows.

The `v1.26.0` migrations are additive. They record the declared content format
in `File.contentScheme` and add email-change requests, login-token attempts,
step-up grants and recipient signing sessions. Follow
[docs/E2EE_CONTENT_V2_ROLLOUT.md](./docs/E2EE_CONTENT_V2_ROLLOUT.md) to
deploy the backend, web app and Companion together.

The `v1.24.0` migrations preserve existing shares while adding resumable upload
state, explicit completion markers, E2E key-generation preferences and opaque
administrator audit references.

## Documentation

- [CHANGELOG.md](./CHANGELOG.md)
- [docs/E2EE_CONTENT_V2.md](./docs/E2EE_CONTENT_V2.md)
- [docs/E2EE_CONTENT_V2_ROLLOUT.md](./docs/E2EE_CONTENT_V2_ROLLOUT.md)
- [integrations/README.md](./integrations/README.md)
- [integrations/PUBLISHING.md](./integrations/PUBLISHING.md)
- [bridge/README.md](./bridge/README.md)

## License and credits

PrivCloud Sharing is distributed under **GNU AGPLv3-only** from the release
that introduces this licensing change, while preserving the original BSD
2-Clause terms for inherited code and the licenses of other third-party
components. See [`LICENSE`](./LICENSE) and [`LICENSING.md`](./LICENSING.md).

A separate commercial license may be negotiated for eligible contributions.
See [`COMMERCIAL_LICENSING.md`](./COMMERCIAL_LICENSING.md).

PrivCloud Sharing derives from [OttrBox](https://github.com/aottr/ottrbox),
which derives from [Pingvin Share](https://github.com/stonith404/pingvin-share).
Original attribution to Elias Schneider and A. Ottr - ShorkBytes is preserved
in [`LICENSES/BSD-2-Clause-PingvinShare-OttrBox.txt`](./LICENSES/BSD-2-Clause-PingvinShare-OttrBox.txt).
