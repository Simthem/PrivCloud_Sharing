## [1.27.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.27.2...v1.27.3) (2027-01-02)

### Security

- glob 15.0.20 in the backend build tools, for four advisories on ignored paths.
  It is not part of the running application.
- A file whose access is refused to a team member no longer appears among the
  files they can choose to have signed, even when its folder is open to them.
  Creating the signature request was already refused.
- A push notification subscription must name an HTTPS host. An IP address is
  refused, so that a signed-in user cannot make the server call an internal
  machine. The push services of the browsers all use names.
- The address to return to after sign-in is checked again once its dot segments
  are resolved. No way to leave the site was found, the router already removed
  the double slash that could remain.
- https-proxy-agent 7.0.7 and 5.0.2. A proxy that did not answer 200 to CONNECT
  could reply in place of the server of an HTTPS request.
- altcha-lib 2.10.0. Challenges issued by the previous version stay valid, so
  both versions can run side by side during an update.

### Maintenance

- The npm lock files of the root, docs, frontend and scripts folders use format 3
  again, which Snyk can read. Every package keeps its version and checksum.
- The two SheetJS alerts of Snyk are recorded as reviewed. The vendored 0.20.3
  already contains both fixes.
- The documentation tools move to serialize-javascript 7.1.7, image-size 2.4.0,
  webpack-dev-server 6.4.1 and open 11.0.4, and read addresses with fast-uri
  instead of uri-js. They only run while the documentation is built.
- The Snyk exception on pg-protocol now ends on 2027-04-01. Version 1.16.1 does
  not change the startup message, and no visitor can write into it.

## [1.27.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.27.1...v1.27.2) (2026-12-30)

### Bug Fixes

- Files picked in a Chromium installed with Flatpak are accepted again.
  Chromium 158 refused them as system files, because Flatpak hands them over
  from /run. The upload area now opens the standard file picker.

### Security

- pgx 5.14.1 in Caddy (CVE-2026-160082, critical, and GHSA-m6r9-8553-h4xj). It
  comes with smallstep/certificates. Caddy never connects to PostgreSQL, so the
  flaws were not reachable.
- OpenTelemetry-Go 1.48.0 in Caddy, with its log exporters 0.24.0, gRPC 1.85.0
  and grpc-gateway 2.34.0 (CVE-2026-162186, CVE-2026-162188, CVE-2026-162195).
  The PrivCloud Caddyfiles do not turn tracing on, so the flaws were not
  reachable.
- ws 7.5.16 and 8.23.4 in the documentation development server
  (CVE-2026-162250 to CVE-2026-162253). The application does not use ws.
- minimatch 11.0.31 and @isaacs/nonrecursive-glob-match 1.1.14
  (CVE-2026-162207, CVE-2026-162208, CVE-2026-162209, CVE-2026-162211,
  CVE-2026-162249), with brace-expansion 5.1.6 that they require. The backend
  gets them through archiver and never gives it a pattern, so the flaws were
  not reachable. The frontend and the documentation only use them in
  development tools.
- html-minifier-terser has no release without known flaws (GHSA-8hjf-fpv2-qp3w,
  GHSA-fqqw-8w82-9whr and 6 others) and is gone from the documentation build. A
  local module returns the pages unchanged, so they are no longer compacted.

## [1.27.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.27.0...v1.27.1) (2026-12-28)

### Security

- nodemailer 11.4.1 (CVE-2026-160626). The flaw is in its named service presets,
  which PrivCloud does not use: the SMTP server is always set by address.
- markdown-to-jsx 9.12.1 (CVE-2026-160210). Raw HTML was already disabled in the
  legal texts and the text preview, so the flaw was not reachable.
- http-proxy (CVE-2023-54429) has no fixed release and is gone. The frontend only
  used it to relay `/api` without Caddy, mostly in development, and a small relay
  on the Node.js HTTP client replaces it. The documentation server uses
  http-proxy-middleware 4, which no longer needs it.
- A confirmation to link a sign-in provider, mailed before the account changed
  address, could still be opened from the old mailbox for 30 minutes. It is
  now void as soon as the address changes, by the user or an administrator,
  or once the account becomes an administrator or turns on 2FA. Links mailed
  before this update must be requested again.
- Node.js 24.24.0 fixes 16 vulnerabilities, 4 of them high (CVE-2026-143941,
  CVE-2026-143942, CVE-2026-143943, CVE-2026-143948). OpenSSL 3.5.10 fixes 13
  low severity ones. The runtime image compiles both from source, so image
  scanners do not list them.
- Caddy 2.11.9 fixes CVE-2026-55458 and 8 other advisories
  (GHSA-6365-7ppr-5r92, GHSA-r766-rf9f-588h, GHSA-f278-mgc7-46j3,
  GHSA-25cw-38mq-q7m6, GHSA-69hv-5jfc-mvmv, GHSA-jf74-f69g-hcj9,
  GHSA-q34h-28rj-5hjm, GHSA-mgcc-cww5-fp2q). It now closes a transfer that
  stays silent for 1 minute. The Caddyfiles raise that limit to 10 minutes, so
  a paused upload or download still resumes.
- fflate 0.8.4 (CVE-2026-122146, CVE-2026-142183) and highlight.js 11.13.0
  (CVE-2026-133937) replace scanner exceptions with the upstream fixes. The
  local ZIP limits stay in place. The picomatch exception is gone too, its
  advisory was withdrawn.
- glibc has no Debian fix for CVE-2026-148716 yet. It needs the resolver option
  no-aaaa, which the image never sets, and the VEX document says so.
- bowser 2.15.1, used by the AWS SDK of the backend, fixes a regular
  expression denial of service (CVE-2026-156956).
- Documentation build: domutils (GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w,
  GHSA-f3vc-4w2g-4762, GHSA-5pwf-qwq7-cwxj, GHSA-pvqx-4ghw-x6gp,
  GHSA-67qx-9g9r-35qr) and parse5 (GHSA-wp8c-jm64-5g84) came from cheerio,
  which no release moves to domutils 4 or parse5 8.1.1. Docusaurus only loads
  it for the blog feed, disabled here, so a local package with no
  dependencies replaces it and fails the build if the blog is ever enabled.
  Every other copy is domutils 4.1.2 and parse5 8.1.1, the Snyk exceptions
  for the blog feed are removed, and `npm audit` is clean again.
- postcss-selector-parser 7.1.8 in the documentation build fixes a quadratic
  selector parsing time (GHSA-67xj-gfww-g738).
- The container health probe ran as root every 10 seconds. With the
  `NODE_OPTIONS` line suggested in `docker-compose.yaml`, it loaded a file the
  application can write, so a compromised application could run code as root
  in the container. The probe now drops to `PUID:PGID` first and ignores
  `NODE_OPTIONS`. Remove any `healthcheck` with its own `test` from your
  Compose file to benefit from it.
- The application can no longer gain privileges, even in a container started
  without the `no-new-privileges` option.
- The container can start without root, see "Run Without Root" in the README.
  Nothing changes for existing installs: volumes, `PUID`, `PGID` and Compose
  files keep working as they are.
- `docker-compose.local.yml` drops unused capabilities, and the ports of the
  local and development Compose files only listen on `127.0.0.1`. Change them
  if you reach these services from another machine.

### Bug Fixes

- A first start or a long migration no longer marks the container unhealthy
  during the first 60 seconds.
- Prisma 7.10.1 (from 7.9.1) fixes transactions that could run inside the one
  of another request, and updates its dependencies.
- SQLite writes made while another request had a transaction open joined it and
  were lost if it rolled back. They now wait for it to end. A failed commit no
  longer blocks the following transactions.

## [1.27.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.16...v1.27.0) (2026-12-17)

### Security

- A signature request is only attached to an account that proved the
  recipient's address: confirmation link, administrator, directory or sign-in
  provider vouching for that very address. An account opened in advance with
  someone else's address no longer lists the request, gets no notification
  and cannot open the signed document. The recipient still signs from the
  link they receive by e-mail. Requests created before are not changed.
- Accounts older than address verification can ask for a confirmation link
  from the verification page, like the others.
- Page routing no longer reads rights from the content of the session token.
  The administration pages and the maintenance access list ask the API, which
  verifies the token. `jwt-decode` is removed.
- The evidence pages of an end-to-end encrypted request state that the final
  pages and their hash come from the requester's browser and were not verified
  by PrivCloud. At the standard level, the hash of the encrypted file is no
  longer presented as the hash of the approved document.
- The certificate of a copy issued to a contractor states that its hashes,
  mark and page count were computed by the browser of the person who approved
  it.
- A removed team member who comes back loses the folder and file rights left by
  an older version.
- Update Next.js to 16.5.2, Nodemailer to 10.6.7 and tar-fs to 2.1.6
  (CVE-2026-145489).

## [1.26.16](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.15...v1.26.16) (2026-12-16)

### Security

- Caddy and runtime-init are built with Go 1.27.5 (CVE-2026-97050,
  `encoding/json`). Go 1.27 runs `encoding/json` on its v2 decoder, so the
  build check that refused `encoding/json/v2` and the matching VEX entry are
  removed.
- No release of axios fixes CVE-2026-151520 (SNYK-JS-AXIOS-24427179) yet. It
  only affects the Fetch adapter used with `maxContentLength`, and the
  frontend uses neither. A test keeps it that way, and the exception expires
  on 2027-01-16.
- NestJS is raised to 11.2.12, nodemailer to 10.6.5 and brace-expansion to
  5.0.13, in the application, the documentation and the npm bundled in the
  images (GHSA-c8fr-c7pf-58pf, GHSA-jgpx-8x6j-fcpf, GHSA-w5r8-mmxv-957g,
  GHSA-qmf5-h269-h7pm, GHSA-6jwq-xf8q-xcwh).
- semver is raised to 7.8.6 and 6.3.2 in every lockfile (CVE-2026-137201,
  GHSA-rfgr-cjwv-66j6), a denial of service when parsing crafted ranges.

### Bug Fixes

- Finalizing an end-to-end encrypted signature request no longer blocks the
  SQLite database. The final document was stored inside a transaction that
  opened a second one for the audit trail, and both waited for each other.
  Two simultaneous finalizations store the document once, and a request
  cancelled meanwhile stays cancelled.

## [1.26.15](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.14...v1.26.15) (2026-12-12)

### Features

- The upload page keeps an open selection when the SafeLine session expires.
  The page checks the session when it comes back to the foreground, every
  two minutes and before each share. With nothing selected and no field
  being filled in, it reloads itself. With files selected, the session is
  first renewed in the background, and if the firewall asks for the user, a
  notice above the drop zone locks the selection and the share button until
  one click on Confirm opens the verification window, which closes itself.
  The files and the share settings are kept, and reloading the page stays
  available as a fallback.

### Bug Fixes

- Once the SafeLine session has expired, a page change now reloads the page.
  SafeLine lets most API routes through without its session, so the team
  notification polling kept answering in the background and the check never
  reached the firewall. Each page change now asks the firewall through
  `/?_sl=`, which Caddy answers itself once the request is admitted, and
  reloads the page on a challenge. API answers no longer count as proof of
  the session, a fresh answer is reused for 20 seconds, and the reload still
  waits for running transfers and comes at most once every 10 minutes.

## [1.26.14](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.13...v1.26.14) (2026-12-11)

### Features

- Team notifications use hybrid X25519 + ML-KEM-768 envelopes by default.
  New teams start with the option on and existing teams are switched on,
  except those whose administrator turned it off, as the team access log
  records. A member without an ML-KEM key keeps X25519. A team created by the
  previous colour during a rolling upgrade keeps the option off until an
  administrator turns it on.
- An access grant wrapped with X25519 alone is wrapped again with X25519 and
  ML-KEM-768 once its recipient holds an ML-KEM key. The recipient's browser
  does it after loading its keys, up to 250 grants per page load, and opens
  each new wrap with its own keys before sending it. The server replaces a
  wrap only if it still holds the one the browser read, the recipient has an
  active ML-KEM key and the ciphertext keeps its length
  (`GET /api/crypto/grants/me/classical`, `POST /api/crypto/grants/upgrade`).
- The browser registers only the X25519 identity key. The Ed25519 key it also
  generated signed nothing. Ed25519 keys already registered stay stored and
  accepted, and the key repair no longer asks for one.

### Security

- The runtime image moves to the distroless Debian 13 digest with libc6
  2.41-12+deb13u6, which fixes CVE-2026-136270 (high) as well as
  CVE-2026-84243, CVE-2026-100290, CVE-2026-115819, CVE-2026-121757,
  CVE-2026-121758, CVE-2026-124024 and CVE-2026-126765. The VEX drops these
  statements and covers CVE-2026-145112, CVE-2026-146837 and CVE-2026-146838,
  which Debian has not fixed yet: no binary in the image imports the regex or
  catopen functions, and the image ships no locale data. `.snyk` drops the
  glibc ignores fixed since deb13u4.
- Caddy and runtime-init are built with Go 1.26.12 (CVE-2026-97044,
  CVE-2026-97047, CVE-2026-97048, CVE-2026-97049, CVE-2026-97053) and
  golang.org/x/net 0.64.0 (GO-2026-7051, GO-2026-7052), with x/crypto
  0.60.0, x/sys 0.50.0 and x/text 0.44.0 that it requires. CVE-2026-97050
  only affects `encoding/json/v2`, which Go 1.26 compiles only under
  `GOEXPERIMENT=jsonv2`. The build fails if either binary links it, and the
  VEX records it.
- No release of `diff` fixes CVE-2026-147505 (SNYK-JS-DIFF-24169313), a
  denial of service when applying crafted patches. The backend and the
  scripts use `backend/vendor/safe-diff`, jsdiff 8.0.4 with the upstream fix,
  through an npm override, and the images copy it. A test applies 20,000
  sections and checks the wiring.
- css-what 8.1.0 in the docs through an npm override (GHSA-4x64-245j-54h4,
  GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff). The built site is unchanged and
  the docs dependency test requires it.
- picomatch 4.0.7 is still affected by CVE-2026-112366 (ReDoS) and no release
  fixes it. The web app, the backend, the docs and the scripts patch it at
  install with `scripts/patch-picomatch.cjs`. The image patches the copy npm
  installs and the copy compiled into Next.js, and ships no other one. The
  security tests of the web app and the backend check the patch.

### Bug Fixes

- Once the SafeLine session has expired, the next page change loads the page
  again as a full document, so the challenge runs at top level instead of
  failing on the next API call or upload. When no API answer confirmed the
  session in the last 3 minutes, the page asks `/api/configs` after the
  change and reloads if the session is gone. No reload happens during an
  upload or a download handled by the page, and at most one every 10 minutes
  per tab.

## [1.26.13](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.12...v1.26.13) (2026-12-07)

### Features

- Creating an upload link asks its owner how long the files dropped
  through it stay available, with nothing prefilled, and the link list lets
  the owner change it later. A drop expires that long after its own upload,
  within the owner's current limit, whatever the uploader sends. Links
  created before keep their behaviour: a limited link keeps its files until
  it ends and a permanent one keeps the uploader's request, both within the
  owner's limit. Only the administrator is offered years and never.
- In a team folder, the selection bar downloads the selected files and a
  Download all button above the list downloads the whole folder. Several
  files arrive in one zip that reads each file from its own share, decrypts
  the end-to-end encrypted ones with the team key and numbers identical
  names. Only the files the member may download are included, and the
  member is told how many were left out. Download all follows the extension
  filter, and on a phone the filter and the button share one line.
- A team file request asks its requester how long the files received through
  it stay available, with nothing prefilled and within the requester's own
  limit. The member who uploads no longer chooses it, and a request created
  before keeps the uploader's choice.
- The lifetime an owner gives the files of an upload link or a file request
  counts from the end of each upload, so a long transfer loses none of it.

### Security

- axios 1.22.0 in the web app and the backend (pinned and overridden):
  CVE-2026-144616, a server-side request forgery (SNYK-JS-AXIOS-23776539).
  It no longer needs proxy-from-env, and the dependency tests require it.
- undici 7.30.4 in the backend, the web app (through isomorphic-dompurify
  and jsdom) and the docs and scripts overrides: CVE-2026-129981,
  CVE-2026-132045, CVE-2026-133890, CVE-2026-135194, CVE-2026-137980,
  CVE-2026-137987, CVE-2026-139823, CVE-2026-139829, CVE-2026-139839,
  CVE-2026-139849, CVE-2026-141996, CVE-2026-141997 and CVE-2026-144348
  (SNYK-JS-UNDICI-23775807 to 23775847). The dependency tests require it.
- A visitor could get a share that never expires despite the anonymous
  limit, because the check compared two dates by reference. The
  share.maxExpiration limit set by the administrator now also applies to
  signed-in accounts and to uploads through every upload link, 0 keeping
  shares unlimited. The administrator is never limited, and the upload page
  offers them the never expires box whatever the limit.
- domutils CVE-2026-145158, CVE-2026-145164 to CVE-2026-145168
  (SNYK-JS-DOMUTILS-23745866, 23745867, 23745869, 23745872, 23745877 and
  23745880, unbounded allocation, quadratic searches and unbounded
  recursion): @mantine/emotion 8.3.18 pulls html-react-parser 5, whose
  htmlparser2 10 brings domutils 3.2.2. A scoped override moves it to
  html-react-parser 6.1.10, with htmlparser2 12 and domutils 4.1.2. The
  parser only reads back the Emotion style tags rendered by the server,
  never user input. The web app dependency tests check every domutils copy.
  The docs override domutils to 4.1.2 and css-select to 7.0.0 for
  html-webpack-plugin and SVGO. cheerio 1.0.0-rc.12 keeps domutils 3.2.2,
  since no cheerio release supports domutils 4. It only serves the blog
  feed, which the docs disable. The docs Snyk policy records it until
  2027-03-05, and the docs dependency tests check every other copy.

### Bug Fixes

- An upload link that ends no longer takes its received files with it. It
  stays in the owner's list, marked ended and without its copy and QR code
  actions, until the last of its files has expired, as it holds the key that
  opens them. An upload already started may still finish within a day of the
  link end, and no new upload can start.
- Deleting an upload link, or a selection of them, states how many received
  files will be permanently deleted and asks to confirm with Delete the link
  and its files.

## [1.26.12](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.11...v1.26.12) (2026-12-03)

### Features

- Mails follow the recipient's language: the account remembers French or
  English from the site language (or the device language for the app), and
  the Team audit report, the Team key rotation reminder, the Team invitation,
  the passkey notice and every configurable template (download
  notifications and summaries, Team shares, password reset, provider link,
  reverse share) go out in that language alone. A template's default text
  keeps its language and its configured translation serves the other one.
  A recipient without an account or a known language still gets both
  languages. The User table gets a nullable language column, filled in as
  accounts use the site.
- Download and Team share notifications include English templates by
  default. The weekly download summary keeps failed deliveries eligible
  for retry, and mail providers receive generic names for encrypted shares.

### Security

- DOMPurify 3.5.0 through the frontend override, used by the web app and by
  isomorphic-dompurify 3.19.0 (sanitizer advisory fixed in 3.5.0, with a
  public proof of concept). The web app dependency tests check it.
- fflate CVE-2026-142183 (SNYK-JS-FFLATE-23401432, ZIP64 entry count
  driving the central directory loop): no fixed release exists. The local
  ZIP preflight already refuses such an archive before the loop starts. A
  regression test rejects the 98-byte proof of concept in all six entry
  points, sync and async, and the Snyk policy and the VEX document record
  it. Both fflate exceptions are reviewed until 2027-01-07.
- pg-protocol CVE-2026-142201 (SNYK-JS-PGPROTOCOL-23400642, NUL bytes in
  startup parameters): no fixed release exists. This edition stores its
  data in SQLite and never loads pg-protocol. Recorded in the
  root and backend Snyk policies, since Snyk reads the one next to each
  manifest, and in the VEX document.
- The provider PKCE verifier cookie is HttpOnly and follows the secure
  cookie setting, like the state cookie.
- Team rotations record the first content rewrite before changing stored
  files. A rotation that may have rewritten files retains its wrapped
  recovery material and cannot be cancelled or cleared through the Team
  key reset action.
- A signing request addressed by e-mail only accepts the key of an account
  whose address is proven (mailed link, administrator, directory or
  provider). The automatic exemption of an instance without SMTP no longer
  counts as proof.
- A signature request on a Team folder share follows the Team rules from
  every page, so a refusal on the file also applies to its uploader.
- Changing the settings or the seats of a Team from the administration
  asks for a step-up confirmation.
- A provider sign-in only joins an existing local account whose address
  was proven by a mailed link or an administrator, which closes the
  takeover of an account created in advance under the victim's address.
  A provider re-authentication from the future or without a valid time is
  refused.
- A TOTP backup code is spent once even when two requests present it at
  the same time.
- OAuth callbacks require the state cookie of the browser that started the
  flow, compared in constant time. An empty state with no cookie used to
  pass, which allowed a forced sign-in. The OIDC nonce is always read from
  that cookie and must be present, ID tokens are only accepted with an
  asymmetric signature, and Google, Microsoft, OIDC providers announcing
  S256 and GitHub now use PKCE. GitHub receives its client secret in the
  request body instead of the URL.
  During the first rolling upgrade, `OAUTH_PROVIDER_PKCE_ENABLED=false`
  can defer new provider challenges until the rollback image supports
  them. Callbacks can complete PKCE exchanges in either mode.
- A signing passkey of an account with an authenticator app can no longer
  be enrolled with a mailed code alone: the confirmation asks for the
  password and authentication code, a passkey or a fresh provider sign-in.
- The administration no longer receives the stored value of secret
  settings (SMTP, directory and signing passwords, keys). The page shows
  that a value is set, a new value still replaces it.
- Request bodies of share completion, upload tokens, Team folder renaming,
  deletion confirmations, Team keys and member preferences are validated:
  an object or an oversized value in place of text is refused.
- pdfjs-dist 6.5.438 (AIKIDO-2026-169371 CSS injection through font names
  and super-linear parsing, AIKIDO-2026-990697 unbounded AcroForm font
  sizing). The vector reader of the signature placement follows the new
  path format.
- Node.js 24.22.3 (CVE-2026-123862 to CVE-2026-123877, CVE-2026-106071,
  CVE-2026-126051), source archive checked against the GPG signed release
  checksums.
- Removing a file from a share stored on disk also deletes the prepared
  archive and upload leftovers that still held it. The share then stops
  offering that archive.
- The image init copies default assets through confined directory handles,
  so a link swapped into the volume during the copy cannot redirect it.
- The dependency build stage starts from the pinned `debian:trixie-slim`
  digest with the official Node.js 24.22.3 archive, checked against its
  SHA-256, instead of `node:24-slim` (Debian 12). The Caddy and init
  builders use the official Go 1.26.11 archive on the same base instead of
  `golang:1.26.11-alpine`, whose OpenSSL, musl and zlib packages carried
  known CVEs. CI jobs run Node.js 24.22.3 pinned by digest.
- Dependencies through npm overrides: cross-spawn 7.1.1 (CVE-2026-137199,
  CVE-2026-137197), mysql2 3.26.0 pulled by Prisma (CVE-2026-139877, SQL
  injection), minimatch 11.0.10 pulled by archiver (CVE-2026-140006,
  CVE-2026-140007, CVE-2026-140008), glob 14.0.6 pulled by `@nestjs/cli`
  (GHSA-qxr8-q827-836c) and axios 1.21.1 (CVE-2026-139876, prototype
  pollution). The web app dependency tests check these versions.
- The backend and documentation lockfiles move to terser 5.51.4
  (GHSA-6jpm-p5cq-9q44), ws 7.5.14 and 8.23.1 (GHSA-37g9-w4hg-h9qr) and
  http-proxy-middleware 3.0.11 (GHSA-hvp5-3mrg-q5hg, GHSA-vp89-2qrg-8fwc).
- Mail sent with SMTP credentials always goes through TLS: implicit TLS
  on port 465, STARTTLS on any other port. A relay that refuses STARTTLS
  gets no credentials. Certificates are verified whenever credentials are
  set, and the option to trust unverified certificates only applies to a
  relay without credentials. A stored combination of both is reported in
  the startup log and on the SMTP settings page, and a save that keeps it
  is refused before the step-up confirmation is spent. Settings saved
  together are all checked before any is written. `SMTP_TLS_CA_FILE`
  trusts a private authority for SMTP only, on top of the usual ones. See
  "SMTP security" in the configuration documentation.
- The Node builder stage pins its image as
  `NODE_BUILDER_IMAGE@sha256:NODE_BUILDER_SHA256`, so Checkov CKV_DOCKER_7
  sees a pinned base. A local build maps the pinned reference to a loaded
  cache with `--build-context`.
- PKCE (S256) challenges use the one-shot `crypto.hash` SHA-256 that RFC 7636
  requires. CodeQL js/insufficient-password-hash read the 256-bit random
  verifier as a password through a cookie lookup in a test, which the test
  no longer does. Slow password hashes would break every provider exchange.
- Snyk Code skips the contractor kit fixture, whose WebAuthn ES256 passkey
  proof is set by the standard.

### Bug Fixes

- The SMTP settings list both accounts in the same order: address, host,
  port, username, password.
- Signature requests on an end-to-end encrypted share whose key carries
  the content v2 floor are sent again. That key is 44 characters long and
  the signer's key envelope only accepted 43, so the request failed in the
  browser before reaching the server, with a generic error. A key that
  cannot be sealed for a signer no longer blocks the request: the signer
  then opens it with the link or the key mail sent by the requester, and
  the envelope is added when the requester opens the request.

## [1.26.11](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.10...v1.26.11) (2026-11-24)

### Security

- The runtime image moves to the distroless Debian 13 digest with libc6
  2.41-12+deb13u5, and the Debian build stages to the matching
  `debian:trixie-slim` digest. This fixes 14 glibc CVEs, among them
  CVE-2026-86805 (privilege escalation through a race condition) and
  CVE-2026-5435 (out-of-bounds write in TSIG record processing). The VEX
  follows the new release, also names the `libc6` package that Trivy
  reports, and covers the six glibc CVEs Debian has not fixed yet: no
  binary in the image imports the wide scanf, glob or regex functions, and
  no input reaches the CP949, ISO-2022-CN-EXT or IBM1390 converters.
- The C++ runtime libraries (libstdc++, libgcc) move to gcc-16 16.2.0-5,
  which fixes CVE-2026-114690 and CVE-2026-114691. Debian has no fixed
  release for CVE-2026-125709: the VEX records that nothing in the image
  writes through a C++ file stream at runtime, the only path to that flaw.
- Code previews no longer register the livescript, scilab and stan grammars,
  and highlight bash, C#, Perl and the grammars embedding them (shell
  sessions, Dockerfile, Mojolicious) only up to 8 KiB. No highlight.js
  release fixes SNYK-JS-HIGHLIGHTJS-22744612, and these grammars backtrack
  quadratically on long runs. Larger files stay readable as plain text.
- Dependencies: highlight.js 11.12.0 (ReDoS in code previews) in the web
  app.

### Bug Fixes

- PDF previews load the legacy build of pdf.js 4.10.38 and its worker. The
  default build calls `Promise.withResolvers`, missing before Chrome 119 and
  Safari 17.4, so older Android WebViews and iOS versions showed no PDF at
  all.
- An upload whose files all failed no longer ends on "You need at least on
  file in your share to complete it". The server refuses that completion
  with the `share_without_files` code, and the page then deletes the empty
  share and keeps the files listed for another attempt, under the errors
  already shown for each file.
- When the Companion or the browser extension is too old for a share, the
  message also asks to restart the browser. The extension keeps its native
  connection open, so an updated Companion only starts with a new browser
  or extension session.

## [1.26.10](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.8...v1.26.10) (2026-11-22)

### Features

- Add **Disable search indexing** under Administration > Configuration >
  General. The switch defaults to off. When enabled, it applies `noindex`
  across the site, including public files, and hides the sitemap.
- Downloads decrypted in the page (E2E files, ZIP archives, and plain files
  streamed with progress) are served by the service worker as regular
  browser downloads, with their progress and cancel button in the browser.
  The file is pulled from the page one piece at a time, the key never leaves
  the page and nothing is stored. The save picker remains the fallback when
  no service worker controls the page.
- The unfinished uploads notice can be closed. It comes back only for a new
  unfinished upload, and uploads that saved no file are no longer listed.

### Security

- OAuth: an identity joins an existing account at once only when its
  provider vouches for the mailbox the account currently proves. An address
  known from another link, or only vouched for by its domain (Entra), goes
  through a confirmation mailed to the account, single use and void once the
  provider is unlinked. OIDC discovery and the endpoints it names must use
  HTTPS. Linking a provider asks every user to confirm their identity first,
  and only providers that date the sign-in (Google, OpenID) confirm a change.
  An OAuth sign-up never makes the first account an administrator.
- Sessions: refresh, reset and sign-in tokens are only accepted in their
  hashed form. Signing out, a new password, an administrator 2FA or passkey
  reset end identity confirmations and evidence vault unlocks too. Backup
  codes carry about 49 bits. Reset and sign-in challenge links carry their
  secret in the URL fragment, a recent reset link is never replaced and the
  request answers before any mail work. Routes that require an account no
  longer let unauthenticated requests through when anonymous shares are
  allowed (`share.allowUnauthenticatedShares`).
- Bootstrap: the initial account is only created on an empty database and
  honours `initUser.ldapDN`.
- Administration: deleting a team, a member, a folder or a file, and marking
  an address verified, ask for a step-up. The last administrator can neither
  be deleted nor demoted, even concurrently.
- Teams: deleting a folder purges its subfolders and every share filed in
  them, under lock. Members who leave lose their folder and file rules.
  Metrics follow the activity permission, the search index is bounded, an
  orphaned key rotation can be cancelled by another administrator, a
  rotation waits for uploads in progress, an upload started under an older
  team key cannot be published, and the legacy one-shot rotation endpoint is
  gone. Notifications follow folder access. Folder guest links can no longer
  be created: the instance has no page to open them. Existing links can
  still be listed and revoked.
- Shares: a share without password needs a link of at least 8 characters.
  An anonymous upload belongs to its own browser session, never to the
  shared reverse link, and a reverse share use is spent once, on its own
  link. Visit tokens are reused, unfinished shares are only visited by their
  creator, signed URLs never outlive their share, stored ZIP archives are
  only served once rebuilt, and uploads pause during maintenance for every
  client.
- E2E grants: one active grant per recipient and resource, replaced only by
  its grantor or a manager, file rules apply to grantors and the history
  hides names of files no longer readable.
- Signing: requests addressed by email reach only accounts that proved the
  address. Only signers sign or reject, state is checked under the write
  lock, a terminal status never reverts to VIEWED, file rules apply to
  signature requests and the key-by-email policy applies to them. Email
  codes pause a link for an hour instead of locking it for good, ten codes a
  day at most. The platform seals an E2E document at most three times,
  finalization is serialized, the signature slot must be unique, an unpinned
  TSA or an expired Trusted List is refused, and URLs of the TSA and the
  Trusted List never show their credentials. Passkey challenges are pruned,
  recipient evidence (signature data, forensic record, passkey manifest and
  identity snapshot) is sealed at rest, and encryption targets by address
  are limited to 10 requests a minute.
- Offline verifier: the unsigned range must be the seal alone, the TSA
  certificate must be the token signer, and a Trusted List only designates
  anchors when anchored, for qualified services granted at that time.
- Platform: anonymous JSON bodies are limited to 1 MB, ALTCHA solutions are
  spent once, the evidence vault only takes account passkeys, documents read
  into memory are capped (`BUFFERED_FILE_MAX_BYTES`), `TRUSTED_PROXY_RANGES`
  narrows the proxies Caddy trusts, the image init refuses links in the
  volume, and LDAP values are escaped.
- Dependencies: @nestjs/common and @nestjs/core 11.2.3, @nestjs/throttler
  6.8.0 (IPv6 /64 rate limits), altcha-lib 2.4.0, picomatch 4.0.7,
  @noble/post-quantum 0.7.1 and isomorphic-dompurify 3.19.0 in the web app,
  undici 7.30.2 in the build scripts.

### Bug Fixes

- Very large uploads no longer freeze. Once the service worker had a fetch
  handler for previews, every request of the page and of its workers went
  through it, and the browser kept a copy of each uploaded part. Chrome grew
  by the size sent until the page stopped for about a minute at a time,
  swapped to disk and slowed down for the rest of the upload. The upload and
  key rotation workers now run under `transfer-sw.js`, a service worker
  without fetch handler registered for their own URL, so their requests go
  straight to the network in every browser. `sw.js` also releases the body
  of any request it still receives.
- An upload no longer opens the WAF verification window by itself. Its
  keep-alive checks the API alone and renews a verification in a hidden
  frame, never in a window. When the browser blocks the verification window
  opened from a background tab, the notice and the system notification say
  so and explain how to allow pop-ups for the site.
- A file downloaded from a team folder or from the share card view now shows
  a progress bar with a cancel button, errors are reported, and an E2E file
  waits for the team key instead of saving encrypted bytes.
- An E2E file over 512 MiB in a browser without the save picker (Firefox,
  Safari, mobile browsers) failed on every click with a bare "Error". The
  service worker download now streams it, waiting for the worker on a first
  visit, and the remaining cases say why and which browser to use. A single
  selected file no longer fails silently, and the client reports
  `download_too_large` and `integrity_error` apart from `download_error`.
- An upload never finalized is deleted with its files 7 days after its last
  activity. It used to stay until the share expired, counted in the owner's
  storage while only visible in the unfinished uploads notice, which now
  states the delay.
- The file preview dialog no longer scrolls as a whole. Viewers shrink to
  fit the dialog, so only the previewed file scrolls.
- Team folder cards show the right number of shares right after an upload or
  a deletion, and the team metrics no longer jump on phones.
- An account without password nor Google or OpenID link is told to set a
  password through "Forgot password" to manage two-factor authentication.
- Fix the `libav.js` configuration path in the media engine build.

### Operations

- Migrations `20261120120000_drop_inactive_member_overrides` (removes file
  and folder rules left by members who already left) and
  `20261120130000_altcha_use` (spent ALTCHA solutions) run on start.
- The TSA must be pinned. `SIGNING_TSA_ALLOW_UNPINNED` restores the former
  behaviour for test benches only.
- Reset and sign-in challenge links now use `/link#secret`. Links already
  mailed in the old form still open.
- Pages open during the upgrade must be reloaded once so that uploads use
  the new service workers.
- Every GitHub Actions checkout sets `persist-credentials: false`.
- The email change integration tests wait for the reset link, which is now
  issued after the answer.

## [1.26.8](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.7...v1.26.8) (2026-11-17)

### Features

- The administration user list can group accounts by team, with each
  member's role. Accounts without a team are listed last.

### Bug Fixes

- A team member is never blocked or deleted for an unverified address.
  Members not yet verified lose their deadline (additive migration, plus a
  trigger for any account that joins a team later) and each one receives a
  verification link once, unless a valid one is already in the inbox. The
  link can be requested again and still marks the address as verified.
- An account created through a sign-in provider that could not prove the
  address no longer receives a deadline from the insert trigger. It gets a
  verification link at sign-up and a banner without deadline. A migration
  gives the accounts already affected their exemption back.
- Share, signature and invitation links open in the browser language even
  after an earlier visit, and a link can force its language with `?lang=`.
  A language picked in the account still wins over the browser.

### Security

- Rebuild Caddy against OpenTelemetry-Go 1.47.0 to fix CVE-2026-128085, a
  denial of service through an attribute truncation bypass in
  `go.opentelemetry.io/otel/sdk`, `otel/sdk/log` and `otel/trace`. The
  related `otel/log` module moves to 1.47.0 and the OTLP and stdout log
  exporters to 0.23.0. The image build fails if any of these versions drifts.
- Rebuild Caddy and runtime-init with digest-pinned Go 1.26.11 to fix
  CVE-2026-97054 in net/http (MaxBytesReader on HTTP/1 servers).
- Raise nodemailer to 10.4.1 and Next.js to 16.4.5, with
  `@next/eslint-plugin-next` at the same version.

### Build

- `Dockerfile.full-build` checks the replaced `golang.org/x/net` and
  `golang.org/x/text` versions like `Dockerfile` does. It still expected
  x/text 0.41.0 after the move to 0.43.0 and stopped the build.

### Migrations

- `20261112180000_provider_accounts_without_deadline` and
  `20261112190000_team_member_verification` (new nullable column
  `User.teamVerificationMailedAt` and two triggers). Their data updates only
  remove verification deadlines.

## [1.26.7](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.6...v1.26.7) (2026-11-09)

### License

- Starting with this release, PrivCloud Sharing is distributed under
  AGPL-3.0-only. Code inherited from Pingvin Share and OttrBox keeps its BSD
  2-Clause terms and earlier releases keep their licenses. See `LICENSING.md`.

### Features

- Encrypt stored settings with `CONFIG_ENCRYPTION_KEY_FILE`, and sensitive
  account data with `CONFIG_ENCRYPTION_MODE=full`, while retaining SQLite.
- Linked providers keep their verified address and link from any signed-in account.
- Signature requests, mails and evidence dossiers follow the requester's language.
- Team invitations are sent in French and English.
- Show received shares below their reverse link with readable file names. Let
  share owners request signatures on their PDFs and preview the selected page.
- Match advanced signing requests through verified provider addresses and
  offer emailed passkey confirmation for accounts without a password.
- Sort administration users by column and keep their names and badges readable.

### Bug Fixes

- Group account push controls into one responsive panel. Show signature and
  download preferences only after device notifications are enabled, load the
  signature switch stylesheet and keep saved choices when the panel closes.
- Signature invitations and finalized-document alerts are available to every
  signed-in account, including accounts with no team. Persist the preference
  and account notifications without adding subscription or billing checks.
- Signature requests deliver the source decryption key in an envelope encrypted
  to the addressed account. Received-list and detail actions can open an encrypted
  document on the first visit. Opening an existing request as its creator prepares
  missing recipient envelopes without sending the key to the server.
- Signers can open their own active invitation from received documents and
  request details, in the same tab. The action respects signing order and
  expiry, preserves an available E2E key, and never exposes another signer's
  link. Reminder, cancellation and finalization controls belong to the requester.
- Provider sign-up accepts an address the provider does not verify, and keeps
  such accounts without an automatic verification deletion deadline. Existing
  accounts link a provider through a verified address or mailed confirmation.
  Address lookup works with SQLite, plain or encrypted columns, and Unicode
  addresses.
- Regenerating the E2E key rewraps identity and team keys. A loaded key repairs
  unreadable identity keys, and the notification panel decrypts again when the
  key becomes available.
- The Companion is contacted when no local session is stored, and the reverse
  share form respects the server's size ceiling.
- Keep the reverse share table readable on the web: column headers no longer
  break inside words and the action buttons stay on one row.
- Once the upload completion dialog is validated, go to the list of shares
  instead of an empty upload page.
- Keep SNI and hostname validation on RFC 3161 requests through the HTTPS proxy
  preload, and use a checksum-verified Go module if the Caddy archive is unavailable.

### Security

- Scope the fflate scanner exception to locally patched 0.8.3, expiring on
  25 November 2026. Mirror it in the root and frontend Snyk policies, record
  the allocation guard in OpenVEX and test the exception and release wiring.
  Add a Scout command that loads this VEX and fails on remaining findings.
  Embed the VEX document in both final Docker images for Scout discovery.
- Pass browser-test selectors as DevTools function arguments instead of
  interpolating them into JavaScript. Load notification fixtures as JSON and
  cover script delimiters, quotes and Unicode separators in browser checks.
- Verify stored provider ID-token signatures before recovering linked addresses.
  Recheck issuer, audience, subject and verified-email policy at an authenticated
  historical validity date, without weakening expiry checks for sign-in.
  Skip unverifiable tokens without a decode-only fallback and retain existing
  keyed and unkeyed address indexes. Refresh existing indexes independently of
  remote verification so provider availability cannot delay local startup work.
- Refresh affected dependency pins, including undici 7.30.2.
- Apply an explicit administrator-role removal from a linked identity provider
  at the next sign-in. An absent role claim leaves local rights unchanged.
- Bound whole-archive ZIP extraction before allocation, including asynchronous
  workers, to mitigate CVE-2026-122146 while preserving streamed ZIP downloads
  and bounded Office previews. Installations and cached Docker builders verify
  the local guard; the upstream dependency version remains 0.8.3.
- Fail the Caddy build if go-chi RedirectSlashes is linked into the runtime
  (CVE-2026-122132). Record the middleware exclusion and the unreachable
  libstdc++ from_chars path (CVE-2026-115456) in the VEX statements.

### Tests

- Cover provider linking, sealed SQLite lookups, recipient key delivery,
  push preferences, HTTPS journeys and public client packaging with regressions.

### Code quality

- Use typed configuration getters and error values throughout the public
  frontend, and reject new explicit `any` annotations in lint checks.
- Share name comparisons and sortable user-table helpers across the common
  interface. Keep decrypted labels readable and omit sensitive exception details.

## [1.26.6](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.5...v1.26.6) (2026-11-03)

### Features

- Play sound the browser cannot read (WMA, AIFF outside Safari, AMR, CAF...)
  through the media engine, which now demuxes audio files and decodes
  big-endian and floating point PCM.
- Preview EPUB books chapter by chapter, Pages, Numbers and Keynote packages
  through the picture they store, and STL, OBJ, PLY and self-contained glTF
  models in an interactive 3D view.

### Code quality

- Remove every explicit `any` from the backend and forbid new ones with
  `@typescript-eslint/no-explicit-any`. `ConfigService.get` now returns the
  type the configuration seed declares for each key, and OAuth settings read
  for a provider named at run time go through `getOAuth`.
- Format the frontend and backend scripts, tests and Prisma notes with
  Prettier, except the files byte-pinned by the public verification and the
  media engine build output.
- Compare the reverse share size limit with the requested size as numbers, and
  read the SMTP switch of team invitations as the boolean it is.

### Dependencies

- Upgrade the frontend to React 19 and react-intl 7.

### Tests

- Add a database-free Nest application-context regression test proving that
  ConfigController resolves StepUpService through the existing module imports
  and exports, with storage and mail providers replaced by fixtures.

### Security

- Document CVE-2026-115455 and CVE-2026-114690 as outside the shipped
  linux/amd64 runtime execution paths in OpenVEX. Declare CVE-2026-114691 not
  affected: the gcc-16 libstdc++.so.6 shipped in the image neither exports nor
  builds any std::vector<bool> constructor.
- Build Caddy with golang.org/x/crypto 2f1f834330b2, the first commit fixing
  GO-2026-5932 (no release yet), with golang.org/x/sys v0.49.0 and
  golang.org/x/text v0.43.0 that it requires.
- Rebuild the OpenSSL and Node builder caches from verified OpenSSL 3.5.9 LTS
  and Node.js 24.22.2 sources. Refresh all Debian packages in the exported
  stages, allow newer liblzma security backports, and omit unnecessary xz tools.
- Pin the refreshed builder cache manifests in the default Dockerfile and
  verify Node/OpenSSL versions and dynamic linkage when consuming them.
- Include and verify the shared OpenSSL libraries in the standalone Node cache.
  Keep compilation dependencies in separate source stages and limit parallel
  compilation with `BUILD_JOBS` (default: 4).
- Node.js 24.22.2 includes fixes for CVE-2026-111497 (Brotli memory
  corruption with possible code execution), CVE-2026-56848 (HTTP/2
  use-after-free), CVE-2026-56846 (HTTP/2 memory exhaustion),
  CVE-2026-58043 (Permission Model filesystem bypass), CVE-2026-105482
  (DNS name truncation), and CVE-2026-105483, CVE-2026-106069 and
  CVE-2026-106072 (TLS hostname/IP certificate validation bypasses).
- OpenSSL 3.5.9 LTS includes fixes for CVE-2026-84782 (DTLS heap disclosure
  or crash), CVE-2026-63072 (CMS key-unwrapping heap overflow), and
  CVE-2026-75803 (empty-ciphertext AEAD tag verification in EVP_Cipher).
- Refresh Debian security backports for Perl (CVE-2026-8376,
  CVE-2026-13221, CVE-2026-42496 and CVE-2026-57433), glibc
  (CVE-2026-5450), PCRE2 (CVE-2026-86145 and CVE-2026-103111), SQLite
  (CVE-2026-11824), util-linux (CVE-2026-53615), and liblzma
  (CVE-2026-34743). These are dependency/cache updates, **NOT** claims that
  each upstream issue was exploitable in the final application image.

The updated builder caches are pinned by digest. Rebuild the application image
with this Dockerfile to use them. Republishing a cache tag or pulling an older
application image does not update its bundled runtime.

## [1.26.5](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.4...v1.26.5) (2026-11-01)

### Features

- Play every common video format in previews, end-to-end encrypted or not:
  AVI (Xvid, DivX), Matroska, WMV and ASF, FLV, MPEG program and transport
  streams (camcorder `.mts` and `.m2ts`), 3GP, Ogg Theora, and MP4 or
  QuickTime files whose pictures or sound the browser cannot decode (MPEG-4
  Part 2, PCM, AC-3). A media engine built from FFmpeg 9.0 demuxes the file
  in a dedicated worker, keeps the pictures the browser decodes, re-encodes
  the others with WebCodecs and converts the sound to AAC. The browser's own
  player then plays fragmented MP4 through MediaSource, up to 60 s ahead of
  the position like a streaming player. Bytes are decrypted in the page only:
  the worker receives plain bytes and has no network access of its own. The
  engine is LGPL only, without GPL or nonfree parts, built without network
  from sources pinned by SHA-256 in an Emscripten image pinned by digest,
  and every build checks the served files against the reviewed digests.
- Soften the motion of the interface, on phones first. Menus, selects and
  popovers grow out of the control that opened them, dialogs rise slightly
  as they fade in, drawers and folding sections decelerate into place, and
  a tab's content fades in instead of replacing the previous one at once.
  Folding sections, such as the folders of a share, the shares a reverse
  share received and a team's statistics on phones, unfold and fold
  smoothly: their content eases in item after item and their chevron turns
  with them. Nothing moves for users whose system asks for reduced motion.

### Bug Fixes

- Give every video preview the same controls: play, position with what is
  already loaded, volume, playback speed from 0.25x to 2x, picture in
  picture where the browser offers it, full screen and keyboard shortcuts.
  Firefox's own controls have no speed, and HEVC videos decoded on the
  device had no speed at all.
- Play previews in Safari and the other WebKit browsers through MediaSource.
  Media streamed there by the preview service worker showed no picture and
  its seeks never ended.
- Open a `.mts` or `.ts` file whose bytes are an MPEG transport stream as a
  video, not as TypeScript source.
- Unfold a team's encryption details, and the key rotation they hold on
  phones, instead of showing them at once. The rotation button and the
  details stay in place while they open.
- Open the preview of a file by clicking its name in a team folder, like
  the eye button. A click with Ctrl, Cmd, Shift or Alt, or a middle click,
  still opens the share the file belongs to.
- Show long names on a single line cut at the end, from their first
  letter, in every browser. Names were wrapped then clamped to one line, and
  Firefox could keep a nearly empty first line: a team folder showed a few
  letters of a file name, or only an ellipsis. Names are no longer
  hyphenated either, which stops phones from inserting hyphens that are not
  part of a name, and folder rows show the full name on hover.
- Name the page buttons of PDF previews in the reader's language and draw
  them as icons, instead of English labels and arrow characters.
- Refuse the preview of a Keynote `.key` presentation or a Publisher `.pub`
  document instead of showing their bytes as text. Text keys with these
  names still open as text.
- Tell Matroska from WebM, MP4 sound from MP4 video and DNG or CR2 raw
  photos from plain TIFF images when a file is recognised from its first
  bytes. FLAC and AIFF sound are recognised too.
- Never count the creator of a share as one of its visitors. Opening or
  previewing their own files added a view, and a creator who set a view
  limit could exhaust it. Direct file reads and visit tokens now recognise
  the signed-in creator before counting, and the creator is not held to the
  limit.
- Count a visit token within the view limit atomically. Concurrent visitors
  could all pass the limit check before any of them was counted.
- Keep high bitrate video previews ahead of playback. Three reads at once,
  each paying a storage round trip, delivered about 3 MB/s with 300 ms of
  storage latency, below a 40 Mbit/s phone video. Previews now read five
  ranges at once and prepare 24 MiB ahead while the video plays, within a
  48 MiB budget. A preview left paused prepares 2 MiB instead of 8, so
  opening a video no longer loads much more than its first pictures.
  Measured with a 40 Mbit/s video, 300 ms of storage latency and 3 MB/s per
  connection: 3 stalls and 2.3 s stopped in 30 s before, one 0.9 s wait at
  the start and 16 s buffered after.

### Security

- Ship libstdc++ and libgcc_s from Debian's gcc-16 16.2.0-4 in the runtime
  image for CVE-2026-95619 and CVE-2026-102010, which Debian leaves unfixed
  in trixie. The packages are pinned on snapshot.debian.org by SHA-512 and
  need glibc 2.38 at most, below the runtime's 2.41: Node, sharp and argon2
  load them unchanged, and the build fails if a newer glibc is required.
- State in the image's OpenVEX document why glibc's CVE-2026-84243,
  CVE-2010-4756, CVE-2018-20796, CVE-2019-9192 and CVE-2019-1010023, which
  no Debian release fixes, do not affect it: every process gets its
  environment from the container configuration only, and no binary in the
  image calls glob, the POSIX regex functions or ldd. CVE-2019-1010022,
  CVE-2019-1010024 and CVE-2019-1010025 are stated as limits of exploit
  mitigations that glibc does not treat as security issues: they only help
  after a separate memory corruption bug.
- Base the runtime on the distroless digest carrying tzdata 2026f. glibc,
  CA certificates and the other packages are unchanged.

### Maintenance

- Format the frontend and backend sources and tests with the repository's
  Prettier settings. The watermark sources whose bytes the public
  verification pins, and the test fixtures, are listed in `.prettierignore`
  so that `npm run format` leaves them untouched.

### CI/CD

- Pin the OpenSSL and Node builder cache images by digest, like every
  other base image, so that a republished cache changes the build only once
  its digest is reviewed. Another cache image comes with its digest in the
  `OPENSSL_BUILDER_SHA256` and `NODE_BUILDER_SHA256` build arguments.
- Build the media engine as the unprivileged user of its Emscripten image,
  and give its files-only export stage a `USER` and an explicit
  `HEALTHCHECK NONE`, as the container compliance checks require. The built
  files are byte-identical.

### Tests

- Give the forensic mark detection tests fixed keys and mark ids. A rare
  random draw left a capture unnamed and failed the suite now and then.
- Load the frontend's TypeScript as ES modules in tests, without Node's
  MODULE_TYPELESS_PACKAGE_JSON warning on every module, and the pdf.js build
  meant for Node. Signature placement reads PDF text without pdf.js warnings
  about the standard fonts only rendering needs.
- Follow the new encryption details and the folded statistics of the
  native client in the team dashboard browser test, which looked for the
  former `<details>` element and measured statistics a phone keeps folded.

## [1.26.4](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.3...v1.26.4) (2026-10-31)

### Security

- Force minimatch 11.0.3 in the backend, frontend and documentation for
  GHSA-g3hv-75wg-m249, glob 14.0.3 in the backend for GHSA-3g3m-2fjr-6pw4,
  and joi 18.3.1 in the backend and 17.13.9 in the documentation for
  GHSA-4528-x5fx-h6hg. Force follow-redirects 1.16.2 in the documentation
  for GHSA-mrwp-f3q8-3g9p. A test checks every copy in the locks against the
  affected ranges.

## [1.26.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.2...v1.26.3) (2026-10-30)

### Bug Fixes

- Send a file that fits in one part straight to storage, like a larger
  one. Relayed through the API, its bytes crossed the WAF in front of it,
  which answered every attempt with a 468 challenge and held a whole share
  back for up to two hours. The owner multipart routes now accept a single
  part with the same checks as the Companion's, and a backend still without
  them is answered by the relay as before.
- Play video previews without stalling once the first seconds are played.
  The preview read the next MiB only after the player had consumed the
  previous one, one storage round trip each, so a high bitrate video
  outran it. Media reads now prepare up to 8 MiB ahead through the same
  authenticated record reads, within the existing memory budget, and drop
  that window when the player seeks or closes. Measured with a 25 Mbit/s
  video and 300 ms of storage latency: 45 s of stalls in 90 s before, none
  after the start.
- Answer a file sent again after the server stored it as stored, without
  rewriting anything. A client that lost the answer (dropped connection,
  app killed in between) resent it, the object was rewritten and the
  existing record made the request fail with a 500, retried until the file
  was given up. Different bytes under a stored ID are refused with 409.
- Keep the views of a share deleted before it expires in the administration
  statistics. The total was the sum of the shares still stored. A database
  trigger now keeps a platform view total, correct whichever application
  colour counts the view, starting from the highest total ever recorded.
- Move the upload gauge as soon as the first bytes leave. It advanced only
  when a whole part was acknowledged, and parts of tens of megabytes shared
  between several lanes kept a share at 0% for many seconds after Share.
  Each part sent straight to storage now reports its bytes on the wire
  through XMLHttpRequest, with the same signed URL, body and CORS rules, and
  the gauge never goes back. Measured with 50 ms of latency at 5 MB/s on a
  200 MB file: first movement after 13 to 14 s before, 1.1 s after.
- Check the generated share link while the share modal is open instead of
  when Share is pressed, one round trip less before the upload starts. An
  edited link is still checked on submit and the server still refuses an
  id taken in the meantime.

## [1.26.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.1...v1.26.2) (2026-10-29)

### Security

- Upgrade go-chi/chi to 5.5.0 in both Caddy builds for CVE-2026-118681.

## [1.26.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.26.0...v1.26.1) (2026-10-29)

### Security

- Seal the security state of a pending email change with salted scrypt
  instead of an unsalted SHA-256 of the password hash and second factor.
  Changes requested before this update must be started again.
- Check that uploaded parts and signed results are buffers before reading
  their E2EE content v2 header.
- Read the purpose of a linked-provider re-authentication from a fixed list
  of names. Absent or unknown values still confirm 2FA.

### Fixed

- Import the step-up module into the configuration module instead of
  declaring it as a provider, so the configuration controller receives its
  step-up service and the backend starts.

## [1.26.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.25.3...v1.26.0) (2026-10-28)

### Security

- Build Caddy with golang.org/x/net 0.62.0 for CVE-2026-78661 and
  CVE-2026-97045 in the HTML parser, and verify the version in the compiled
  binary. Move the distroless runtime to the digest that ships
  ca-certificates 20250419+deb13u1 (DSA-6572-1).
- Replace deepmerge with a local implementation for GHSA-gcqx-w48m-w2h4,
  which has no patched release. A `__proto__` key in merged input could
  replace the prototype of the result. The backend build and the
  documentation site resolve `@privcloud/safe-deepmerge` through a local
  dependency and the `$deepmerge` override, without an advisory exception.
  Both are build dependencies, never shipped in the image.
- Allowlist by exact line in `.gitleaks.toml` the reviewed secret-scan false
  positives of the content v2 sources: the Bridge variable holding the
  runtime E2E key and the names of the content key policy constants.
- Adopt E2EE v2 automatically for new writes without recreating historical
  shares, reverse links or Teams. Keep historical ciphertext and root keys.
  New context identities and authenticated key policies refuse format and
  plaintext downgrades. Sign a v1 source while requiring a v2 signed result.
  Preserve optional direct SaaS email delivery of complete links, with its
  existing explicit disclosure of the content key to the mail backend.
- Keep encrypted metadata with a file's content during explicit rotation,
  handle historical empty files and retain interrupted-rotation recovery.
  Serialize competing Team rotation starts where rotation is supported.
  Encrypt historical plain file names when an explicit rotation adopts v2,
  so the new key opens the content and its description after a lost response.
- Update qs to 6.17.0 in backend and documentation dependency locks for
  CVE-2026-110910. Test empty-array key encoding against parameter and fragment
  injection.
- Build Caddy with go-jose v4.1.6 and klauspost/compress 1.20.3 for
  CVE-2026-116585, CVE-2026-116586, CVE-2026-116587 and CVE-2026-116591.
  go-jose v3 has no fixed release and smallstep still requires it, so the
  upstream v4 fixes are backported to v3.0.5 from `.docker/patches` and linked
  through a local replace. CBC-HMAC refuses an empty padded buffer, JSON
  nesting is capped and JWK RSA moduli are bounded with `p * q == n`. The
  image build fails if the patch, the pinned versions or the binary module
  list drift.
- Draw the IV of the content v2 magic-prefix test at random. Derive the
  Companion v2 test key with HKDF-SHA256 written out, so the independent
  check shares no derivation routine with the writer and passes no fixed salt
  to a key derivation API.
- Refuse a Companion or integrations release output directory outside the
  work tree or the system temporary directory. The directory is wiped before
  each build, so `--output-dir` can no longer remove an unrelated directory
  or the repository root.
- Confine the command-line paths of the local verification tools to plain
  names in the current directory. Read photo registration results only from
  the wrapper's own temporary directory. Generate the cipher keys and IVs of
  the browser test fixtures at random. The regenerated synthetic corpus and
  multiscale reports keep every measurement, only their timings and generator
  hashes change. The private photo measurements are kept as measured.
- Refuse a second local-storage upload under an existing file identifier.
  Uploads are published atomically without ever replacing a file, also
  between backend processes sharing the volume. A failed upload removes only
  its own temporary and published data. S3 storage is unchanged.
- Read and write the E2EE content format v2 everywhere. Downloads, ZIP
  archives, streaming, resumed and parallel transfers and range previews read
  it. Web and PWA uploads, resumed and parallel uploads, the Companion,
  re-encryption and signed results write it. A v2 record is bound to its
  file, position and end, under a key derived for that file. The identity
  uses the file identifier and no longer the share identifier, which signers
  must not receive. It does not prove freshness. See
  `docs/E2EE_CONTENT_V2.md`.
- Keep the backend switches `share.contentV2Writes` and
  `share.contentV2Floor` for rollout compatibility. With writes switched on,
  the backend rejects older v1 writers with `e2ee_content_v2_required`. The
  current client writes v2 and creates restricted content keys independently
  of these switches. Turning a switch off never makes v2 unreadable and never
  lifts an existing floor. Every replica reads the switches from the database. `E2EE_CONTENT_V2_WRITES` and
  `E2EE_CONTENT_V2_FLOOR` set their deployment defaults, declared with the
  `SHARE_DEK_V1` flags in the compose files.
- Record the declared format in the new nullable column `File.contentScheme`,
  check the fixed header bytes of a v2 first part and account for its 32
  header bytes in every size check. The Companion reports a `contentV2`
  capability and the web app refuses to hand it a v2 upload without it.
- Upgrade the documentation site body-parser to 2.4.0 for GHSA-27r3-jxmh-p828,
  serialize-javascript to 7.1.4 for GHSA-m5mm-p8h7-m29v and fast-uri to 3.1.9
  for GHSA-w74x-v6f9-j3xg, GHSA-wjr9-j795-jxcr, GHSA-xhq7-xmqj-769h and
  GHSA-333x-w4r6-6crp. All are development server and build dependencies,
  never shipped in the image.
- Upgrade go-chi/chi to 5.4.0 in both Caddy builds for CVE-2026-114437, which
  affects its middleware trust and origin validation.
- Upgrade nodemailer to 10.1.4 for GHSA-m943-m63m-w62w, GHSA-85x2-q946-cp5h
  and GHSA-8c8m-p3m8-cjg8, where crafted display names or comments could add
  unintended recipients. Upgrade backend fast-uri to 3.1.9 for the same URI
  parsing advisories as the documentation site.
- Lock the frontend development dependency zod to 4.6.7 for
  GHSA-mrhx-c7xc-m3w5.
- Rebuild Caddy and runtime-init with digest-pinned Go 1.26.10 to fix
  CVE-2026-111943 in crypto/x509. Both Docker builds verify the toolchain
  version embedded in each binary.
- Upgrade backend body-parser to 2.4.0 and multer to 2.5.0 to include the
  upstream fixes for uncaught errors during compressed-body and multipart
  request teardown. Preserve the existing request and upload limits.
- Pin DOMPurify to 3.4.17 for the upstream sanitization fixes. Pin
  follow-redirects to 1.16.2 in the frontend and require at least 1.16.2 in
  the backend for cross-origin credential stripping (CVE-2026-111755). Keep
  the existing legal-page sanitization policy unchanged.
- Replace direct profile email changes with current-factor verification,
  approval from both the old and new mailboxes, short-lived hashed tokens and
  cancellation from the old address. Preserve existing keys, passkeys and
  encrypted files. Protect first-password setup and factor changes from a
  stolen session.
- Require a short-lived, single-use confirmation for privileged account,
  configuration, Team and signing-passkey changes. Require confirmation before
  an administrator links an OAuth identity and serialize sign-in counters.
- Require `email_verified` before an OIDC address creates or matches an account.
  Previously linked accounts retain their sign-in path. Accept both documented
  Google ID-token issuers and fetch JWKS only over verified HTTPS, using the
  configured proxy policy and bounded requests.
- Cap TOTP and backup-code checks per login token. Expired or exhausted tokens
  return the user to sign-in without consuming a backup code after the cap.
- Recheck Team access when using a Bridge upload token and deny restricted
  Team folders when no matching rule grants access. Bind OTP signing and its
  preview to the recipient's verified browser session. Preserve the completed
  signature if later PDF finalization fails.
- Handle concurrent E2EE v1 record failures without leaving rejected promises
  unobserved. The known v1 record-reordering and rollback integrity limitation
  of historical v1 content is not repaired. New writes use content v2.

### Changed

- Add guided email-change and administrative confirmation screens with
  actionable errors, plus an expired-session path for TOTP verification.
- Add additive SQLite migrations for email-change requests, login-token
  attempts, step-up grants and recipient signing sessions. Existing data and
  encrypted file formats are unchanged.
- Add public-only unit and SQLite integration tests for authentication,
  authorization, concurrency, signing and frontend flows.
- Accept protected `v2.` share identifiers in route validation, Team
  notification messages and the Gmail add-on source.
- Inline the editor and type-check settings of the documentation site, since
  the Docusaurus preset still declares `baseUrl`, which TypeScript 7 rejects.

### Fixed

- Type every backend test double, so the tests pass the strict ESLint rules
  without `any`. Load manifests and CommonJS helpers in TypeScript tests
  through `createRequire`, declare the Node.js globals of the standalone test
  scripts and fix the remaining unused variable, unused directive and frontend
  fixture globals, so the test files report no ESLint problem.
- Sign a direct upload part again when it waited for a browser slot past
  the lifetime of its S3 URLs. On a slow link, parts reached the storage with
  expired URLs and were refused with HTTP 403, and each refusal paused every
  upload to that storage origin for up to 30 seconds. A 403 from the storage
  no longer pauses the origin.
- Decrypt each E2EE v2 record from views of the downloaded bytes instead of
  two extra copies, which brings v2 download decryption back to the speed of
  v1.
- Show the administrator confirmation dialog above the user editor. It
  opened behind that dialog, so resetting another user's two-factor
  authentication always failed with a confirmation error. The dialog now
  states that administrators confirm their own identity.
- Ask for a TOTP code at sign-in only when a TOTP secret exists. Let
  administrators reset any partial two-factor state, which also discards
  the user's pending sign-in challenges.

### Deployment notes

- Docker build contexts and CI checkouts must include `backend/vendor` and
  `docs/vendor`, which hold local replacements for unpatched dependencies.
- Back up SQLite before migration. Do not route sensitive requests to an old
  backend during an update, since it ignores the new checks and TOTP cap.
- Run the full release pipeline and staging checks before publication.
- Migration `20261027120000_file_content_scheme` adds a nullable column,
  compatible with the previous backend. Keep both E2EE v2 switches off until
  no previous backend serves traffic, and install the Companion of this
  version first. The activation, checks and rollback are in
  `docs/E2EE_CONTENT_V2_ROLLOUT.md`. Files and keys created before the
  switches keep their format and their links.
- The local-storage overwrite protection is complete once no previous backend
  version serves uploads from the same volume.

## [1.25.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.25.2...v1.25.3) (2026-10-19)

### External Contractor Workspaces

- Give external contractors temporary, preview-only access through dedicated
  invitations, a personal workspace and an authenticated document viewer.
- Keep contractor access separate from Team membership. Refuse overlapping
  member invitations and original-file key grants for a Team's contractors.
- Require the invited account, two-factor authentication and compatible
  X25519/ML-KEM-768 keys before accepting an encrypted contractor preview.
- Render the source locally in an administrator's browser, apply the selected
  contractor's watermark and encrypt every page before uploading it. Contractors
  receive a wrapped preview key without receiving the source file or Team key.
- Publish a copy only after every page matches its approved issuance manifest.
  Recheck the account, access dates, source availability and ciphertext on reads.
- Configure active and pending contractor capacity with `TEAM_MAX_EXTERNAL_SEATS`.
  The default `0` is unlimited. Independently bound page sizes, page counts,
  pending uploads, invitation lifetime and access duration.
- Revoke access immediately and purge stored pages after revocation, expiry,
  source removal, Team deletion or abandoned publication.
- Let each Team administrator choose email, push, both or no reminders when a
  contractor's access ends. Reminders contain no evidence attachment or bearer
  download link, and delivery never controls access revocation.

### Issuance Records, Journals And Evidence Vault

- Confirm issuance manifests with an administrator's passkey. Bind the source
  digest, page hashes, copy identity and watermark version to that confirmation.
- Record copy access in hash-chained journals, retain RFC 3161 timestamp evidence
  and periodically anchor updated chains. Retry pending timestamps without
  presenting a failed request as successful timestamping.
- Provide the Team copy register, journal inspection, certificates and evidence
  ZIP exports. Require fresh passkey confirmation scoped to the selected copy
  and download kind for administrator evidence downloads.
- Retain issuance records, journals and anchors after Team deletion for the audit
  retention period. Keep that evidence lifecycle separate from preview storage.
- Add an administrator evidence vault with brief, passkey-confirmed access,
  retained Team records and explicitly authorized erasure.
- Serialize SQLite publication, revocation and journal updates transactionally.
  Preserve a complete journal under concurrent page reads and reject altered
  stored pages or inconsistent manifests.

### Local Watermark Analysis And Independent Verification

- Add authenticated visible copy codes, whole-page multiscale marks and fragment
  analysis alongside the original watermark channel. Record the mark version in
  each issuance manifest and preserve interpretation of older records.
- Analyze suspect images locally in a worker across candidate copies and pages.
  Treat competing compatible copies as ambiguous and abstain when evidence is
  insufficient. A watermark match remains an investigation lead, not proof of
  who disclosed a document.
- Offer local photo registration against an original PDF whose digest matches
  the issuance record. Load OpenCV locally on demand, use document content only
  for geometry and support cancellation with an overall deadline.
- Protect diagnostic pattern exports with fresh, scoped administrator passkey
  confirmation. Derive patterns locally and identify exports as sensitive data.
- Publish the standalone Node/Python/OpenSSL verification toolkit, format
  specification, laboratory reports and destructive test matrices in
  `verification/contractor`. Generate its public download archive and checksums
  during frontend builds.
- Support strict verification with independently supplied trust anchors, expected
  origin and RP ID, the original file and a previously retained checkpoint.
  Detect changed manifests, signatures, timestamps, originals and journal chains.
- Document ambiguity, image reconstruction and mark-erasure limits. Laboratory
  measurements do not establish a production false-attribution rate.

### Account Passkeys, Second Factors And Invitations

- Sign in with account passkeys or existing signing passkeys. Add account
  enrollment, listing and removal without replacing signing credentials.
- Require a password or fresh authentication with the linked OAuth identity,
  together with the current second factor when enabled, for account passkey
  enrollment and two-factor changes.
- Bind OAuth reauthentication to a short-lived, single-use account/provider
  intent and reject a different linked identity. Use a scoped HttpOnly proof
  cookie for the resulting second-factor operation.
- Keep passkey login sessions in HttpOnly cookies, bind WebAuthn to the instance's
  origin and RP ID, and make administrator credential resets remove account
  passkeys as well as signing passkeys.
- Require an authenticated session on new account-passkey, contractor and
  evidence-vault routes even when anonymous uploads are enabled.
- Guide Team and contractor invitees toward sign-in or account creation using
  the invitation token. Preserve the intended destination through email
  verification and keep invitation email prefills and Team key fragments in
  the current tab rather than request URLs.
- Add the contractor workspace and evidence-vault navigation, invitation screens
  and translated labels across the supported interface locales.

### Encrypted Team Profiles, Activity And Key Rotation

- Store company name, watermark mention and additional Team profile details
  encrypted with the Team key. Let administrators edit the profile used when
  issuing contractor copies.
- Include the encrypted profile, audit key and historical activity names in
  resumable Team key rotations alongside existing share and request metadata.
  Refuse the one-shot rotation when existing ciphertext needs migration.
- Show the next rotation date, remaining days and active or paused progress in
  Team settings. Indicate unsaved interval changes and link to the focused
  rotation controls in the dashboard.
- Decrypt activity file names locally, attach encrypted metadata to upload and
  download events, and remove duplicate creation/upload entries from activity
  views and scheduled audit summaries.

### Progressive Document, Text And Source Previews

- Read PDFs and compatible media through authenticated byte ranges with local
  E2E decryption, strict range validation and a bounded in-memory read cache.
  Release readers and pending work when a preview closes or is cancelled.
- Add bounded local readers for DOCX, RTF, XLSX, XLS/XLT, XLSB, PPTX, ODT, ODS and
  ODP, with document styles, tables, images, sheets and slides where supported.
- Recognize compatible Office templates, macro-enabled document containers,
  flat OpenDocument files, CSV/TSV and additional legacy spreadsheet formats.
  Keep formulas, macros, embedded active content and external resources inert.
- Add source-code highlighting in a dedicated worker, bounded text previews and
  explicit handling of unsupported documents or embedded content.
- Add progressive PDF rendering, image/PDF zoom from 25% to 400% and fullscreen
  controls. Keep source download available to authorized users when a format
  cannot be rendered within the preview limits.
- Preserve bounded fallback behavior for legacy E2E files that require a complete
  cryptographic record before revealing plaintext.
- Vendor the official SheetJS 0.20.3 archive for browser spreadsheet parsing.
  Sanitize the Next.js standalone manifest and keep spreadsheet build dependencies
  and build lockfiles out of the frontend runtime image.

### Image, RAW, Audio And Video Previews

- Decode HEIC and TIFF locally in a worker. Extract supported RAW embedded JPEG
  or RGB previews, including bounded TIFF/DNG directory reads through ranges.
- Index compatible MP4/QuickTime media for progressive playback and support
  bounded audio reads. Retain supported browser playback paths and explicit
  unsupported-codec handling.
- Decode HEVC locally in software when browser decoding is unavailable. Add video
  seeking, volume and fullscreen controls and clean up decoding work on close.
- Build image, video and photo-registration assets locally, distribute their
  licenses and replacement notices, and serve decoder WebAssembly under worker
  policies without relaxing the main document's script policy.

### Transfers, Shared Visits And Companion

- Import WebDAV folder trees through Companion while preserving encrypted paths,
  bounded traversal, cancellation, storage checks and local OSS authorization.
- Release storage streams, S3 connections and download slots when clients leave
  before a download finishes.
- Reuse an authenticated share visit for preview reads without consuming an
  additional view. Verify visit-cookie signatures and their share binding before
  retaining or removing cookies, and cap the retained set.
- Confirm the matching persisted share and `uploadPending: false` before clearing
  upload state. Refresh owner and Team folder views after acknowledged completion
  or deletion, including recovery from stale pending-upload state.
- Allow an explicit empty share edit to use the owner's deletion endpoint.
- Drop reverse-share E2E keys from server-side notification handling, retain the
  optional owner notification, and keep mail delivery outside upload completion.

### Mail Delivery, Signing And Gmail

- Add an optional SMTP account for ordinary service mail through the
  `smtp.general*` settings. Preserve the primary sender for electronic-signature
  invitations, codes, status updates, cancellations and completion messages.
- Retain the primary SMTP configuration as the fallback when no general sender
  is configured and expose the new settings in configuration examples and the
  administration interface.
- Export the PDF signing service for contractor certificate generation and
  integrate signing passkeys with account login and contractor approvals.
- Improve the Gmail add-on with bilingual guidance and validated insertion of a
  PrivCloud link into the current draft. Bind packaged links and icons to the
  configured instance without reading messages, accessing draft metadata or
  sending mail, and reduce the declared Google permissions.

### Service Worker, Privacy And Network Security

- Remove the service worker's offline page and static-asset cache and delete old
  caches on activation. Keep ordinary requests on the network and use ephemeral
  preview streams without persisting decrypted media in Cache Storage.
- Validate preview-worker messages and request ownership. Keep notification
  destinations and icons on the instance origin, reuse the matching client tab
  on notification clicks and refresh push presentation.
- Mark upload links, signing links, contractor pages and the evidence vault as
  non-indexable. Apply dedicated security policies to verification downloads and
  decoder/registration workers, and revalidate worker scripts on update.
- Download Trusted Lists through an explicit HTTPS proxy agent with `NO_PROXY`
  support, TLS validation, response-size limits and a deadline covering CONNECT
  and TLS setup. Do not fall back to a direct route after a proxy failure.

### Container Startup, Dependencies And Release Checks

- Fix backend startup with global-agent 4 by loading the application bootstrap
  instead of the removed `global-agent/bootstrap` module. Include the shared Node
  options helper in both Docker images and align the legacy shell entrypoint.
- Preserve configured heap and DNS options, quote bootstrap paths and replace
  obsolete backend preload arguments. Update proxy configuration examples and
  document removal of obsolete container-level `NODE_OPTIONS` settings.
- Update Next.js to 16.4.1, Undici to 7.30.1, Nodemailer to 10.0.13, global-agent
  to 4.1.3, Sharp to 0.35.5 and qs to 6.16.1. Refresh vulnerable transitive
  application, documentation and release-tool dependencies.
- Pin Go 1.26.9 for Caddy and runtime-init builds and update the Caddy module
  security floors. Keep both Docker build variants aligned.
- Check production ML-KEM bundles for unsafe BigInt transforms and retain the
  local compatibility patch and its regression checks. Use the Webpack path
  explicitly for development and production builds.
- Add the additive SQLite migration
  `20261019120000_add_external_access_and_passkeys`, package the evidence verifier
  with the backend and document backup and upgrade requirements.
- Extend the release gate with real SQLite contractor integration, independent
  evidence verification and dependency audits across all six npm dependency
  trees. Check required verifier runtimes and allow the full verification suite
  to complete within the CI timeout.
- Add regression coverage for encrypted ranges, Office/RAW/media readers,
  contractor authorization and revocation, evidence tampering, watermark ambiguity,
  OAuth reauthentication, reverse-share key privacy, SMTP routing and actual
  entrypoint preloads against both images' copied dependency sets.
- Exercise preview, decoder and contractor viewers in Chrome using synthetic
  HTTPS fixtures. Keep destructive verification and image-analysis checks offline
  where possible, with ephemeral test keys and scoped certificate trust.
- Generate verification and decoder assets during builds and exclude generated
  binaries, private deployment artifacts and local secrets from source and Docker
  contexts. Document reproducible Companion and integration packaging commands
  and forward instance URL arguments through the combined packaging command.
- Align application, tooling, verification package, Companion and extension
  release metadata on 1.25.3, including lockfiles and generated release archives.

### Security

- Treat encrypted contractor preview request bodies as untrusted runtime values.
  Accept only real Node.js buffers, copy accepted bytes into an internal buffer
  and derive storage, digest and persisted size values from that copy.
- Reject buffer-shaped objects and other typed arrays before contractor preview
  storage, with regression coverage for both parameter-tampering cases.
- Pass browser-fixture values through structured Chrome DevTools Protocol
  arguments instead of interpolating them into executable JavaScript.
- Serve preview build output from an in-memory allowlist populated before the
  HTTPS fixture starts, so request paths never reach filesystem operations.
- Replace the external-viewer fixture's request-selected callbacks with a
  request-to-data lookup and a fixed response function.
- Keep CSS capture in a checked-in loader without generating a loader program
  containing a filesystem path, and compare the Office fixture's expected text
  directly without an HTML-filtering regular expression.

## [1.25.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.25.1...v1.25.2) (2026-10-05)

### Signing Evidence Downloads On Mobile

- Keep a signer's link to a completed request open after its source file or
  share is deleted, and after the signing deadline. The completion
  notification, the E2E key recovery and the signed PDF download all go
  through that link. Every unfinished request still closes it.
- Offer the signed PDF again on that link once the request is completed,
  decrypted locally when the link carries the E2E key.
- Show a loading state on the signed PDF and evidence buttons, then say where
  the file went. Once its download prompt is turned off, mobile Chrome saves
  a JSON file without any visible sign, which looked like a dead button.
- Explain on screen why an end-to-end encrypted PDF cannot be downloaded
  instead of relying on a tooltip that touch screens never show.
- Release web blob URLs once the download has started, as shared files
  already do.

### Mobile Menu Opening

- Build the mobile menu hidden once the page is idle, so the first tap only
  reveals it. Building it on that tap blocked the first animation frame and
  made the first opening visibly late on phones. Submenus still start folded
  on every opening.

### Upload Clock Message Validation

- Accept deadline replies only from the active dedicated worker through a
  trusted event with the expected empty origin, target, source and port list.
- Validate exact message fields, positive safe-integer IDs and pending
  deadlines before using a reply. Apply command validation inside the worker.
- Reject forged events, foreign origins, retired workers and malformed payloads.
  Verify genuine worker replies with document timers delayed by one minute.

### Continuous Transfer Pipeline And Background Deadlines

- Authorize the next S3 part batch while cached parts still transfer. Align
  batches when resuming and skip confirmed parts without extra reads or PUTs.
- Prepare one following E2E body within the existing browser memory ceiling.
- Wake upload workers directly on verified token and WAF replies. Remove
  polling delays and the extra pause after successful verification.
- Share a temporary deadline worker for upload cooldowns, retry waits, session
  checks and proactive token renewal. Release it when no deadlines remain,
  with ordinary timers available if workers cannot start.
- Verify encrypted transfers in an actual hidden Chrome tab with six shared
  sockets and delayed API replies. Cover clamped timers, saved parts, bounded
  preparation, cancellation and real application authorization refusals.

### E2E Metadata And Transfer Completion

- Verify the real extension and curl installer in Chrome 155.0.8040.2,
  including native download, encrypted upload labels and cancellation.
  Direct S3 tests verify ciphertext, share-token scope and API control calls.
- Encrypt reverse-link names with K_rs and team request subjects and notes
  with K_team behind the existing account selection and opt-in flags.
  Requests refuse creation during an active key rotation. Encryption errors
  do not silently send the readable reverse-link name or request text.
- Store the ML-KEM-768 ciphertext in hybrid X25519 access grants and preserve
  the classical format for recipients without an active compatible PQ key.
  This recipient capability check is independent of the optional hybrid
  notification setting. Shamir shards remain optional local key recovery.
- Replace server-generated team notification titles, push text and audit mail
  details with generic messages. Notification responses select related IDs
  without team, folder, member or file names. Sanitize existing readable team
  alerts while preserving encrypted envelopes. E2E download URLs use an opaque
  file identifier and application/octet-stream.
- Rotate encrypted share titles and request text before retiring K_team.
  Stage ciphertext replacements, require complete coverage and compare current
  values before committing metadata and the new key in one transaction.
- Deploy `20261002140000_e2e_metadata_hardening` after the preceding metadata
  migration. PostgreSQL adjusts the subject constraint. SQLite rebuilds the
  request table transactionally while preserving recipients, indexes and
  submitted-share references. Existing readable labels remain readable.
- Remove the unused backend WebDAV proxy. Companion uploads file bytes directly
  to S3 through token-authorized multipart control calls, including nonempty
  small files. Preserve storage quotas, bounded concurrency, local encryption,
  progress, retry and cancellation. Bound live jobs across browser tabs too.
  Older APIs and local or relay-only storage retain the established upload
  route.
- Encrypt Companion file-name metadata on both transfer routes. Ship the direct
  transfer module in Docker, package builders and the Linux installer.
  Combine small WebDAV download packets into native frames of at most 192 KiB.
- Share simultaneous team-key reads between panels. Cache only wrapped keys
  under the current account and invalidate them with team changes, including
  rotation. Keep decrypted keys local to the components that need them.
- Align the encryption descriptions and server-visible metadata in the
  interface and the README. Team and team-folder names remain readable.
  Hashing non-E2E file names remains a future proposal rather than a feature.

### Companion Native Messaging

- Fix Linux NVM runtime selection: package launchers validate Node 20+ and
  support a private per-user pinned path with `--configure-runtime`. Reusable
  package launchers accept an explicitly configured external runtime.
- Register native hosts in Chromium Flatpak's own profile directory. Run the
  connector inside the existing sandbox without adding host-execution rights.
  Correct the packaged launcher path and preserve exact extension-ID checks.
- Test Node 19 rejection, NVM startup under a restricted browser PATH, and the
  real curl installer in Chromium 154.0.8037.57, including Flatpak and complete
  WebDAV transfers.
- Desktop WebDAV now uses a persistent browser-extension Native Messaging port
  for health, authorization, listing, bounded downloads, encrypted uploads,
  progress and cancellation. There is no browser HTTP loopback fallback.
- Validate sender origins, command allowlists, message sizes and concurrency.
  Native sessions remain in memory, expire and isolate job/download ownership.
  Disconnect aborts active work. Authorization renewal does not replay mutations.
- Detect native-host launches from actual Chrome/Firefox arguments and isolate
  stdout from instrumentation preloads in the installed launchers.
- Update installer payloads, native-host registration and browser extension.
  Older desktop transports require an update. Android browsers keep the
  permission-guarded loopback transport, which desktop never selects. Package
  checks include the new native transport module.
- The real extension/Companion smoke test passes in Chrome 154.0.8037.57,
  with local-network access denied and granted. It verifies a download above
  1 MiB and decrypts uploaded chunks to the source bytes.
  Any console error, failed browser request or DevTools audit fails the check.
  Add session/origin isolation, framing, transfer cleanup and cancellation tests.

### Dependency Hardening

- Replace upstream braces with an iterative local pattern implementation for
  micromatch, fast-glob and chokidar. Bound nesting, groups, expansion counts
  and output allocation for GHSA-vfj7-8cjw-p6xm, which has no patched release.
- Remove the optional Docusaurus CLI update checker and its vulnerable
  http-cache-semantics dependency for GHSA-ch52-4w7c-c8xp. Preserve documentation
  builds, the supported Node.js check and live Markdown/MDX watching.
- Keep the existing Next.js and ESLint plugin versions. Copy local dependencies
  before Docker npm ci and test fresh installs and malicious brace patterns.

### Transfer Test Security

- Use TLS 1.2 or later for simulated S3, WebDAV and application services in
  the real Companion direct-upload integration test. Trust only its temporary
  certificate in the child process, without disabling certificate verification.
- Require canonical UUID v4 file identifiers in the browser upload fixture,
  escape HTML characters in JSON and reject malicious URL identifiers without
  reflecting them in the response. Preserve the encrypted upload contract.
- Keep Chrome debugging in a separate temporary user data directory and copy
  the installer-generated native host manifest into that isolated profile.

### Security Copy

- Remove the unused obsolete anonymous-upload item from the French and English
  Security translations. Describe optional client-side encryption of file names,
  share titles and descriptions in the home page translations.
- Use simple punctuation in integration page copy and translations, retaining
  code and command syntax.

### End-to-End Encryption Copy

- Describe file names, paths, share titles and descriptions as protected by
  end-to-end encryption with the same key, without a separate user setting
  or a distinction between old and new shares.

### Companion Upload Concurrency And Nested Validation

- Process two WebDAV files per job, with two source streams and four S3 PUTs
  shared across jobs. Preserve API concurrency limits, encrypted records,
  bounded working buffers, cancellation and retry accounting.
- Report the full path and rule for nested validation failures. Keep submitted
  values out of validation logs and show a fallback for empty signing errors.
- Reject malformed signer email domains, including consecutive dots, in both
  signing creation forms before sending the request.

### S3 Upload Preservation And WAF Recovery

- Wait for all upload workers and retries before finalizing a share. Keep byte
  progress below 100 percent until storage completion is acknowledged.
- Preserve stored files after a partial failure. Finalize successful files with
  a warning, or let the user retry share finalization without resending them.
  Recover a completed share through its owner route after a lost response.
- Require an explicit discard parameter before owner deletion of stored files,
  including shares prematurely published by an older upload client. Preserve
  ownership checks and confirmed deletion from account and Team views.
- Keep committed database files and completed S3 objects out of abandoned-upload
  cleanup. Verify storage activity and fail closed when its probe is unavailable.
  Claim only shares without files and check S3 again after claiming cleanup.
- Verify a successful JSON API response before resuming after a WAF challenge.
  Poll popup sessions and close marked challenge windows even when COOP severs
  their opener. Manual closure and network failures never validate a session.
- Cover preservation, deletion authorization, finalization recovery and WAF
  behavior with regression tests and an isolated HTTPS Chrome fixture.

### Automatic WAF Renewal And Resumable S3 Uploads

- Resolve HTTP 468 WAF challenges without navigating or reloading the upload
  tab, including API control calls and token refresh. Keep session maintenance
  active through pending finalization and immediately verify on browser wake-up
  events.
- Restrict the hidden challenge iframe's navigation and verify both document
  and JSON API routes before resuming. Preserve authentication rotation,
  authorization and upload limits.
- Discover unfinished uploads from the owner account and Team folder views.
  Allow the uploader to read saved files, reselect missing files and finalize
  the same share. Preserve password, expiry and Team/file permissions.
- Keep encrypted local resume records with stable file IDs and chunk layouts.
  Validate reselected files before reusing a record. Skip only S3-confirmed
  parts of the expected size and acknowledge files already committed in storage.
- Preserve inactive multipart sessions while their share exists. Only expiry,
  confirmed deletion or cleanup of orphaned sessions discards their parts.
- Retain database references after S3 deletion errors, including individual
  errors inside a successful batch response. Paginate multipart cancellation.
- Show unfinished and inactive uploads separately from ready shares in the
  admin inventory without exposing links, names, recipients or encryption keys.
- Add WAF, resume, authorization and deletion regressions plus automatic HTTPS
  Chrome checks.

- Preserve a real retry click's user activation after a blocked WAF popup,
  including a challenge already waiting in a background iframe. Test manual
  recovery with the browser's standard popup-blocking policy.

- Keep authenticated S3 uploads discoverable even when a WAF challenge blocks
  the first multipart init. Release their reservation only after actual deletion.

- Provide a read-only upload diagnostic through the application container,
  using its database connection without installing a host PostgreSQL server.
  Support opaque audit prefixes and retain PostgreSQL/SQLite boundaries.

### Upload Diagnostic SQL Parameters

- Bind audit-prefix length and reference as SQL values in PostgreSQL and SQLite.
  Resolve the PostgreSQL schema through a bound, quoted search path instead of
  inserting it into statements. Preserve read-only transactions and redaction.
- Test unchanged SQL text across input lengths, schema names and letter case,
  plus rejection of malicious input before database access.

### Persisted Completion And Owner List Refresh

- Confirm the matching share is finalized before clearing upload state. Recover
  lost acknowledgements through the owner endpoint and reject HTTP 200 challenge
  pages that do not confirm completion. Preserve pending uploads on failure.
- Cancel old pending-list requests before removing the acknowledged upload, then
  refresh pending, published and owner-detail queries. Scope published-list
  caches to the account and prevent caching of owner upload-state responses.
- Test recipient-free finalization with SMTP enabled and disabled, SMTP failures,
  empty-share rejection and delayed pending-list responses.

### Large S3 Uploads And Automatic Session Renewal

- Keep multipart state while its share is unfinished and unexpired, including
  WAF pauses longer than one hour. Eviction messages omit share and upload IDs.
- Let authentication renewal finish its verified background challenge before
  stopping a worker. Retry transient refresh failures in the same worker and
  renew the challenge budget after confirmed API responses.
- Treat HTML challenge responses with HTTP 200 as a verification request.
  Require the matching file ID and storage completion marker before success.
- Read session probe responses to completion instead of cancelling upstream
  requests. Keep the upload tab, selected files and encryption key in place.
- Recover paginated multipart state after a process restart and persist a
  completed object after a lost S3 or database response.
- Add simulated 361.7 GB worker and storage regressions, repeated automatic
  challenges, expired-session rejection and streamed HTTPS browser probes.

### Continuous Browser Uploads And Shared Connections

- Return HTTP 401 when an owned upload loses its access cookie so the existing
  refresh cookie can renew authentication automatically. Preserve HTTP 403 for
  real permission denials and anonymous ownership proofs.
- Treat HTML challenges with HTTP 401 or 403 through the verified WAF flow on
  both API clients and upload workers. Preserve structured backend refusals.
- Lend unused S3 connections to ready files while siblings await authorization
  or finish their last part. Rebalance queued demand within the existing origin,
  global concurrency and browser memory ceilings.
- Apply connection-window changes immediately, including when part URLs are
  already cached. Retry interrupted files while healthy transfers continue,
  retain confirmed progress and stop retry waits on explicit cancellation.
- Label an incomplete share explicitly and show a warning icon when files
  remain unconfirmed, while preserving files already stored.
- Cover cookie expiry, challenge response formats, idle and partially used
  connections, background renewal and overlapping retries in automated tests.

### Features

- **E2E -- encrypted share titles, team and upload-link file names:** a share
  with encrypted file names (`FILE_META_V1`) now also encrypts its title and
  description with the same key, and the server stores neither. The same name
  encryption covers E2E team folder uploads with the team key
  (`FILE_META_V1_TEAM_WRITE`) and uploads to an E2E reverse share with its key
  (`FILE_META_V1_REVERSE_SHARE_WRITE`). Both flags are off by default and use
  the `FILE_META_V1` account selection, of the uploader for a team and of the
  link owner for a reverse share. Team folders, team search, file access
  rules, the new signature page, My shares and the reverse shares page open
  the names in the browser. A team key rotation re-encrypts each name with the
  last chunk of its file, or alone for an empty file. The additive migration
  `20261002120000_extend_file_meta_v1` adds `Share.encryptedInfo` and widens
  the database triggers to team and reverse-share uploads, never to
  LEGACY_ACCOUNT_KEY shares.
- **Team file requests:** authenticated members can request files from selected
  members or the whole active team, with a writable nested destination folder,
  subject, optional note and deadline. Requests track completed files per
  recipient, can be closed, and recheck team membership and folder write access
  during creation and upload completion. Request metadata is removed after
  90 days, preserving submitted files.
- **Encrypted request notifications and optional emails:** request and deposit
  notifications use per-recipient X25519 envelopes and the existing opt-in
  ML-KEM policy. Notification preferences remain enforced. Optional individual
  service emails use the encrypted transactional outbox and generic authenticated
  links. Expired pending emails are discarded. French and English catalogues
  cover the interface and service messages.
- **Team dashboard:** requests have a dedicated tab opened by notification
  links. Mobile storage metrics are compact, tabs scroll on one row, and the
  encryption explanation can be expanded while key regeneration remains
  available. Desktop storage gauges center the percentage. Team settings and
  the administrator configuration header use consistent spacing.

### Upgrade Notes

- Apply the additive SQLite migration `20261002120000_extend_file_meta_v1`
  before starting the updated backend (container startup applies it). It adds
  `Share.encryptedInfo` and replaces the `FILE_META_V1` triggers by wider ones
  that still refuse encrypted names on LEGACY_ACCOUNT_KEY shares. No row is
  rewritten.
- Apply the additive SQLite migration
  `20261001120000_add_team_file_requests` before starting the updated backend.
  Container startup applies it automatically. It adds two tables and a nullable
  share relation without rebuilding the Share table or replacing its existing
  encryption triggers. Back up the database before upgrading. Rollback to the
  previous application keeps these additive tables and column.
- SQLite transactions acquire the writer lock before checking request limits
  and accepting deposits. The integration fixture uses a fresh temporary
  database with the full migration history, simulated SMTP/push, and checks
  concurrency, permissions, encrypted notifications and retention.
- Convert the PDF seal file before starting the updated backend if it was
  created by an earlier `generate-signing-cert.sh` or protected with SHA-1 or
  RC2: run `scripts/convert-signing-p12.sh` as described in the README, then
  point `SIGNING_CERTIFICATE_PATH` at the new file. Until then, signing fails
  closed and startup logs the reason.

### Bug Fixes

- **Real Companion HTTP browser diagnostics:** exercise the actual Companion
  process on an isolated ephemeral port and state directory, including granted
  permissions, authenticated WebDAV and both loopback aliases. Correlate
  Chromium denial audits with their request IDs and HTTP success responses,
  distinguishing browser misreports from actual network failures. Keep a strict
  zero-audit mode for checking browser fixes. The TLS mock remains separate.
  Enable the Network domain as well as Audits, which is necessary to observe
  the false denial reports in both HTTP and HTTPS. Successful connections are
  verified independently. These browser audits are reported rather than hidden.

- **Companion browser test fixtures:** both mock servers use HTTPS with a
  temporary certificate pinned only to the isolated Chrome profile. Explicit
  resource routes return trusted JavaScript or a fixed text-only 404. Request
  URLs are never reflected in response bodies. A strict CSP and nosniff protect
  the fixture page. Test passwords are generated at runtime. TLS routing
  regression checks cover encoded script paths and unexpected query strings.
  Existing public authentication and WebDAV fixtures also generate their keys,
  tokens and passwords at runtime while retaining the original assertions.

- **Companion local network access:** check the browser's loopback permission
  before health, authorization, WebDAV and upload-job requests. Automatic checks
  do not trigger permission prompts, and denied/revoked access stops local
  traffic instead of retrying both localhost aliases. Explicit connection and
  refresh actions can ask Chrome for permission. Local requests declare their
  address space when supported, omit cookies and reject redirects. French and
  English errors explain HTTPS and site-permission requirements. Regression
  and isolated HTTPS Chrome tests cover denied, prompt, granted and revoked
  permission states, including console and local-network audit issues.

- **Browser smoke tests:** the file request fixture uses HTTPS with a temporary
  loopback certificate pinned only in the isolated Chrome profile. Chrome
  protocol messages use child-process pipes. Regression coverage checks command
  framing, partial replies and fragmented UTF-8.

- **durable e-mail delivery -- commit account state before SMTP:** account
  creation, verification links, administrator invitations and team invitations
  now write an encrypted outbox entry in the same database transaction as the
  associated state. Delivery runs after commit, retries with bounded backoff
  and a stable Message-ID, and no longer leaves partially created accounts when
  SMTP is temporarily unavailable.
- **storage cleanup -- distinguish an absent object from a failed deletion:**
  local and S3 cleanup remove the database record when the object is already
  gone, while preserving it when storage reports a real failure. Interrupted
  re-encryption keeps its resumable session instead of discarding valid work.

### Security

- **PDF seal -- remove `node-forge` (GHSA-86w9-cpqp-85rv, CVE-2026-85393):**
  no fixed `node-forge` release exists and a local patch cannot clear the
  advisory, so `node-forge` and `@signpdf/signer-p12` are no longer installed.
  PAdES CMS, RFC 3161 requests and timestamp checks use an internal DER codec,
  while signatures, digests and ciphers stay in Node.js/OpenSSL. Seals and
  timestamped CMS are identical byte for byte to the previous output and
  verify with OpenSSL. The evidence verifier parses CMS and tokens without
  `node-forge`. The `patch-package` step, its Docker copies and both Snyk
  exceptions are removed. A regression test rejects TSA signatures with extra
  DigestAlgorithm fields for RSA exponents 65537 and 3.
- **PDF seal -- refuse SHA-1 protected P12 files (CWE-916):** the seal file is
  read only with PBES2 (PBKDF2-HMAC-SHA-2 and AES-CBC), an HMAC-SHA-2
  integrity MAC, an encrypted private key and at least 2048 iterations.
  PBE-SHA1-3DES, RC2 and SHA-1 MACs, the format written by earlier versions of
  `generate-signing-cert.sh`, are refused, and the backend reports such a file
  at startup instead of failing at the first signature.
  `scripts/convert-signing-p12.sh` re-exports an existing file without any
  prompt, keeping its password, key and chain. New files from
  `generate-signing-cert.sh` use AES-256-CBC with a SHA-256 MAC.
- **key rotation worker -- stricter message checks:** the re-encryption upload
  listener only accepts trusted events from the exact dedicated Worker, with
  the empty origin the browser sets for it and a validated result payload.
  Same-origin window messages are no longer accepted. The check lives in its
  own module, covered by a frontend test.

- **dynamic CSS nonces:** ALTCHA uses the document nonce when trusted lazy
  scripts have an empty nonce. Reproducible build-time verification keeps the
  existing workers and translations. Scroll-lock styles use an explicitly
  declared nonce provider. SSR HTML is private and non-cacheable.

- **content security policy -- request-scoped nonces:** production scripts and
  style elements require an unpredictable nonce, inline script attributes are
  refused and `strict-dynamic` propagates trust to Next.js chunks. Emotion uses
  a request-local cache, Caddy no longer replaces the application policy, and
  the remaining Mantine compatibility exception is restricted to style
  attributes, which CSP nonces cannot authorize.
- **sessions -- replay-safe token rotation:** refresh-token grace results are
  coordinated through the database and encrypted with AES-256-GCM, so
  concurrent workers return the exact same access/refresh pair without storing
  it in clear. Refresh, password-reset and TOTP login tokens are stored as
  keyed hashes or digests, with bounded compatibility reads for existing rows.
- **authentication -- close races and enumeration signals:** one-time TOTP
  tokens are consumed atomically, password changes revoke sessions in the same
  transaction, password-reset requests return the same public result for
  unknown and externally managed accounts, and first-user bootstrap remains
  serialized on SQLite.
- **logs -- remove credentials, identifiers and key-derived material:** OAuth
  claims and nonces, LDAP input, cache endpoints, share identifiers, database
  URLs, mail recipients and raw integration errors are no longer written to
  logs. End-to-end key comparisons use constant-time equality without logging
  hash fragments.
- **validation -- bound untrusted operational input:** notification and team
  audit pagination is finite, timespan configuration is parsed strictly, and
  unsafe archive paths and malformed route identifiers are refused before
  reaching storage.
- **test-secret hygiene -- generate cryptographic fixtures at runtime:**
  refresh replay, encrypted outbox and session tests no longer resemble
  committed JWT, token or HMAC secrets to scanners. Cryptographically random
  values, including 256-bit keys, are generated for every test process.

### Documentation

- **E2E model -- README:** describes encrypted share titles, name encryption
  for team folders and reverse shares with their flags, what stays readable by
  the server, and the team key carried by access grants.
- **signing PKI -- identify what must leave production:** the README now
  distinguishes the private root and intermediate CA keys from the two public
  root-certificate copies, and documents verified offline backup, removal from
  the VM and renewal on an isolated issuance machine.
- **operations -- encrypted outbox lifecycle:** the README documents migration
  ordering, the shared stable JWT secret required to decrypt queued messages,
  pending-row monitoring and the rare at-least-once duplicate-delivery window.

### Maintenance

- **translations -- plain punctuation:** the 29 interface catalogues use
  straight apostrophes and quotes, ASCII dashes and ordinary spaces, and no
  sentence is split with a semicolon any more. English and translated wording
  is otherwise unchanged.
- **database -- two additive reliability migrations:**
  `20260930140000_distributed_refresh_replay` and
  `20260930150000_email_outbox` add the replay and encrypted mail queues with
  expiry, delivery and deduplication indexes.
- **regression coverage -- security and concurrency:** tests cover concurrent
  refreshes and outbox claims, authenticated encryption, token hashing,
  account/session atomicity, enumeration resistance, log redaction, bounded
  pagination, CSP generation and the complete SQLite migration chain.

### Security

- Pin Next.js and its ESLint plugin to 16.3.6, including the upstream
  security fix for Node.js ImageResponse SVG rendering.
- Pin Axios to 1.20.0 in the frontend and backend dependency overrides.
- Pin DOMPurify to 3.4.16 to retain the updated sanitization protections.
- Align the documentation fast-uri override with the fixed 3.1.8 release.
- Regenerate dependency lockfiles and verify the minimum security versions
  with regression tests.

### Deployment

- Rebuild application images from these lockfiles and validate preproduction
  before switching traffic. This patch adds no database migration.
- Keep the existing CSP nonce handling, cookie policy and encrypted-sharing
  compatibility unchanged.

## [1.25.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.25.0...v1.25.1) (2026-09-29)

### Features

- **end-to-end encryption -- a random key per personal share (SHARE_DEK_V1):**
  a new personal share can be encrypted with its own AES-256-GCM key K_share
  instead of the account key. The recipient link carries K_share only, and the
  server stores it wrapped by K_master with the share id authenticated, so it
  never receives it in clear. Owners open, copy, edit and request signatures on
  these shares as before, a key rotation only rewraps K_share and leaves the
  files and every recipient link untouched, and the server refuses to rewrite
  their ciphertext. Existing shares keep the account key. The feature is off by
  default: `SHARE_DEK_V1_WRITE` enables it for a list of accounts or a stable
  percentage of them (`SHARE_DEK_V1_CANARY_USERS`,
  `SHARE_DEK_V1_ROLLOUT_PERCENT`), and a creation that meets a disabled flag
  falls back to the account key on the spot. Anonymous counters of client-side
  crypto failures are exposed to administrators.
- **end-to-end encryption -- encrypted file names (FILE_META_V1):** on top of
  SHARE_DEK_V1, the browser encrypts each file name and folder path with the
  share key before upload, the share and file ids authenticated and the length
  padded to 64-byte steps. The server, its logs and its database only see a
  neutral `encrypted-file-<id>` name, and refuse any readable name for such a
  share, down to database triggers. Recipients and owners get the real names
  back for the list, folders, previews, downloads, ZIP archives and signature
  requests, where the owner discloses the document name for that request only.
  Off by default behind `FILE_META_V1_WRITE`, with its own account list and
  percentage, and a creation that meets a disabled flag keeps plain names on
  the spot. Companion WebDAV imports keep plain names.

### Bug Fixes

- **My shares -- always show the share name or id:** a share without a name
  shows its full id on up to two lines instead of an ellipsis, a blank name
  falls back to the id, and the complete value is shown on hover.
- **user administration -- keep each row's actions together:** the edit and
  delete buttons stay side by side on their user's row instead of wrapping
  next to the following user, each names the account it targets, the hovered
  row is highlighted and the deletion confirmation shows the account e-mail.

### Security

- **dependencies -- brace-expansion 5.0.12:** fixes two uncontrolled
  recursions and a regular expression denial of service reached through
  `minimatch` (CVE-2026-102276, CVE-2026-102277, CVE-2026-102278), in the
  backend, frontend and documentation lockfiles and in the copy bundled with
  npm in both Dockerfiles, replaced from a tarball whose SHA-512 is checked.
- **documentation site -- webpack-dev-middleware 8.3.0:** fixes a path
  traversal through a public path without a trailing slash
  (GHSA-g84c-rxfj-3j2c) in the development server of the documentation site.
  Its `memfs` dependencies move to 4.79.0.
- **dependencies -- js-yaml 5.4.2:** the override moves from 5.2.2 in the
  backend, frontend and documentation manifests, which fixes unbounded CPU use
  on empty merge sources (GHSA-r3ph-w7gj-g6xm).
- **image build -- keep local data and secrets out of the build context:** the
  SQLite database, uploads and signing CA keys under `data/` and local `.env`
  files of the backend and frontend are excluded by `.dockerignore`. No
  instruction copied them into the image, they no longer reach the builder
  either.

### Dependencies

- **nodemailer 10.0.9.**

### Documentation

- **interface texts -- say when a key passes through the server:** the home
  page, the account page, the onboarding and the security texts no longer
  state that the key never reaches the server. They say that it does not by
  default and name the two exceptions: the key the owner chooses to include in
  the recipient e-mail, and files received through a reverse share.
- **README -- per-share keys and encrypted file names:** the security model
  describes both schemes and what stays in clear, the configuration table
  lists the `SHARE_DEK_V1_*` and `FILE_META_V1_*` variables, and
  `docker-compose.yaml` shows them commented out.

### Maintenance

- **upgrade -- two additive migrations:** `20260929120000_add_share_dek_v1`
  and `20260930120000_add_file_meta_v1` add nullable columns and SQLite
  triggers that stand in for CHECK constraints. No existing row is rewritten,
  and both schemes stay off until their variables are set.

## [1.25.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.6...v1.25.0) (2026-09-24)

### Features

- **reinforced signatures -- advanced electronic signature profile:** the
  reinforced profile implements an advanced electronic signature in accordance
  with the requirements of Article 26 of the eIDAS Regulation. Each decision is
  a WebAuthn assertion whose challenge is derived from a canonical transaction
  manifest binding the displayed document hash, the versioned consent text, the
  signer account, the recipient, the action, the field values, the signature
  image hash and the request expiry. The raw assertion, the public key and a
  platform-signed passkey enrolment record are frozen with each decision.
- **multi-signer requests -- rebuild every contribution at finalization:** the
  sealed PDF is rebuilt from the exact source every signer approved, and each
  applied signature image and field value is reconciled with the manifest that
  signer confirmed, including end-to-end encrypted requests finalized in the
  requester's browser. The approved source travels inside the sealed PDF as the
  `privcloud-source.pdf` attachment.
- **signature areas -- one non-overlapping slot per signer:** request forms
  place a signature field for each signer automatically, and the finalized PDF
  splits a shared area into slots large enough for drawn, uploaded or typed
  signatures, so signatures are never stacked on top of each other.
- **evidence -- separate the shared attestation from the forensic dossier:**
  every party receives a platform-signed attestation holding the identity
  needed, a random evidence identifier, the method, the document and consent
  hashes and the salted SHA-256 of each signer record. IP address, user agent,
  directory identifiers and raw WebAuthn values stay in a platform-signed
  forensic dossier bound to the attestation by its hash. Signers download their
  own records, and only an instance administrator exports the full dossier,
  each export being audited.
- **certificate page -- scoped hashes and precise wording:** each hash states
  what it covers (signed content, approved source, consent text, transaction
  manifest, forensic dossier), signer attribution and account verification are
  shown separately, the IP address is referenced as recorded in the forensic
  dossier, and long certificates are paginated.
- **seal PKI -- three-level certificate hierarchy:**
  `scripts/generate-signing-cert.sh` now builds PrivCloud Root CA, PrivCloud
  Signing CA and a five-year PrivCloud Sharing PDF Signing certificate, embeds
  the chain in the P12 and exports `root-ca.pem` as the public trust anchor. An
  existing root is reused when the seal certificate is renewed.
- **RFC 3161 timestamps -- archive the raw exchanges:** every timestamp request
  and response is stored and joined to the evidence, so the nonce and the
  untouched TSA answer remain checkable.
- **qualified TSA -- daily Trusted List monitoring:** a scheduled job downloads
  the Trusted List of the TSA, verifies its XML signature and that the signed
  EU List of Trusted Lists authorizes its signer, then confirms that every
  pinned TSA certificate authority is still a granted qualified time stamp
  service. The trace is stored, joined to the evidence of later requests and
  e-mailed to the instance administrators. `SIGNING_TSA_REQUIRE_QUALIFIED_STATUS`
  optionally refuses to timestamp without a recent successful check.
- **offline verifier -- check both evidence files independently:**
  `npm run verify:evidence` validates the attestation, the forensic dossier,
  the WebAuthn assertions, the CMS seals and their certificate chain, the
  RFC 3161 tokens, the Trusted List and the EU List of Trusted Lists, and
  `--verbose` prints a report section by section for an expert.
- **user administration -- account security actions:** administrators can
  mark an e-mail address as verified after an out-of-band check, reset a
  second factor and reset the signing passkeys of an account, each action
  being logged.
- **signing passkeys -- manage and replace them:** the account page lists the
  signing passkeys with their enrolment and last-use dates and lets the owner
  remove one, and the signing page offers to enrol a new passkey when the
  previous one was deleted from the device.
- **reinforced requests -- check eligibility before sending:** request forms
  warn about recipients whose account cannot sign at the reinforced level and
  block the submission until the list is valid.
- **failed finalizations -- retry from the request page:** a request left in
  the failed state can be finalized again instead of remaining blocked.
- **signature requests -- choose any accessible PDF:** the new request page
  lists the PDFs of every team folder the user may request signatures in,
  grouped by team and folder, followed by the user's own files, so a request
  can be sent from outside a team as well.
- **end-to-end encrypted requests -- signed PDF from the signer's account:**
  when a signer opens the signing link while signed in, the browser keeps the
  document key wrapped with that account's own master key. The signatures page
  then decrypts and downloads the signed PDF without the link, and the server
  still cannot read the key.

### Bug Fixes

- **passkey confirmation -- stop rejecting valid assertions:** the transaction
  challenge is handed to WebAuthn as bytes, which removes the conflict error
  raised when signing, and an expired confirmation now restarts the signing
  flow instead of leaving the page stuck.
- **passkey errors -- explain what the browser refused:** wrong address,
  cancelled or timed-out ceremony, already registered authenticator and
  missing user verification each produce a specific message.
- **signing preview -- open documents stored in shares:** the preview no
  longer fails on files kept in a share storage key.
- **end-to-end signing -- hash the document without a blocked fetch:** the
  displayed document hash is computed at decryption time, so the content
  security policy no longer blocks the confirmation.
- **PDF rendering -- accept every signer name and signature format:** names
  outside the WinAnsi character set are transliterated instead of crashing the
  finalization, JPEG signature images are embedded, typed signatures are drawn
  as text and uploaded images are normalized.
- **date fields -- sign the value that is stored:** default dates are
  committed in the manifest exactly as they are persisted.
- **signing evidence -- keep it after source deletion:** the finalized PDF and
  its evidence stay downloadable for the retention period, and the purge now
  removes the forensic objects as well.
- **audit timeline -- show the recorded event and actor:** the request page
  reads the fields the audit trail actually stores.
- **reinforced requests -- explain refused recipients:** creating a request for
  an account without a proven e-mail address now answers with the reason
  instead of a bare 400 error.
- **signed PDF download -- reach signers invited by address:** a signer whose
  account was created after the request, and whose address is verified, can
  now download the signed PDF from the signatures page, as the page already
  showed the document.
- **Trusted List monitoring -- retry and explain a failed download:** a check
  that cannot download the list is retried an hour later, and after a restart
  instead of the next day. The trace and the log state the cause.
- **recipient lookup on SQLite -- match e-mail addresses without crashing:**
  the case-insensitive search for recipient accounts uses a portable query, so
  signature requests no longer fail on SQLite deployments.

### Security

- **signing requests -- expose only what each party needs:** document and
  audit endpoints return a whitelisted view, so signing tokens, one-time code
  hashes and network data of other recipients are no longer sent to the
  browser.
- **e-mail one-time codes -- bound every attempt:** a code accepts five wrong
  entries and a recipient fifteen in total, resending a code no longer resets the
  counter, and the feature answers 503 when SMTP is not configured instead of
  failing silently. Existing e-mail code signatures keep working.
- **account verification -- count only real proofs:** only a confirmed
  verification link or an administrator decision proves an e-mail address for
  a reinforced signature, and an address change clears that proof.
- **signing tokens -- accept only random identifiers:** client-provided
  signing tokens must be version 4 UUIDs.
- **Trusted Lists -- read signed content only:** the monitoring job and the
  verifier only read the part of a list its XML signature covers, and reject a
  modified list.

### Dependencies

- **XML signatures -- add `xml-crypto` 6.3.1 and `@xmldom/xmldom` 0.8.15:**
  used to verify the enveloped signatures of the Trusted Lists.
- **documentation site -- move to the fixed `image-size` 2.0.4:** the upstream
  release rejects malformed ICNS, HEIF, JPEG 2000 and JXL boxes by itself, so
  the local patch and the audit exception for its two advisories are removed.
  An override keeps 2.0.4 as the floor and the regression tests still exercise
  every format.

### Documentation

- **electronic signature -- expert verification procedure:** the README
  explains how to fetch the trust anchors, the national Trusted List and the EU
  List of Trusted Lists, how to verify both evidence files for a court or an
  expert, and what each check establishes.

### Maintenance

- **interface texts -- plain punctuation:** apostrophes, quotation marks,
  dashes and ellipses in interface texts and documentation use plain
  characters.
- **secret scanning -- add the repository configuration:** a `.gitleaks.toml`
  allowlists by exact line the Companion upload field and the wrapped
  end-to-end key returned to its owner, and a `.gitleaksignore` covers a
  placeholder from a long-removed example environment file.
- **scanner exceptions -- drop the obsolete `image-size` entries:** the Trivy
  ignores for the two `image-size` advisories are removed now that the
  documentation site uses the fixed 2.0.4 release.
- **upgrade -- database migrations and seal certificate:** apply the six new
  migrations, regenerate the seal certificate with `CA_KEY_PASSWORD` set and
  publish `root-ca.pem`. New variables are `SIGNING_TSA_TRUSTED_LIST_URL`,
  `SIGNING_TSA_LOTL_URL`, `SIGNING_TSA_REQUIRE_QUALIFIED_STATUS` and
  `SIGNING_TSA_TRUSTED_LIST_MAX_AGE_DAYS`.

## [1.24.6](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.5...v1.24.6) (2026-09-21)

### Features

- **signature requests -- suggest the signature area automatically:** the
  request screen reads the document structure and pre-fills the signature
  field. An existing signature widget is reused verbatim, otherwise the frame
  or the ruled line that surrounds a signature label wins, and a plainly empty
  frame low on the page is the last resort. The suggested field never leaves
  the frame it was matched to, a passing mention of the word in a sentence is
  ignored, and when a contract shows two blocks the one the issuer left empty
  is preferred. The proposal stays editable, and the page is parsed instead of
  being rendered, so no rasterisation happens at all.
- **signing preview -- rotate and zoom before placing fields:** requesters can
  turn a page clockwise and zoom the placement preview. The chosen rotations
  travel with the request and are applied to the signing rendition only, so the
  stored source file is never modified.
- **administrator security settings -- tune the sign-in lockout:** a new
  Security category exposes the failure threshold, the initial lock, the
  maximum lock and the observation window, each validated on the server.

### Bug Fixes

- **field placement on rotated pages -- keep the visual position:** millimetre
  coordinates are converted through the page rotation value, so presets and
  manual placement land where the viewer shows them on 90, 180 and 270 degree
  pages instead of drifting off the sheet.
- **signature completion notifications -- send one per account:** the requester
  no longer receives the signer download notification, and an account listed
  twice on the same request now produces a single notification.
- **sign-in lockout -- answer with a retryable status:** a locked account
  returns 429 with the remaining delay instead of a generic 403, and the
  sign-in button counts that delay down rather than accepting attempts that
  cannot succeed.

### Documentation

- **electronic-signature wording -- state the AdES conditions precisely:** the
  request and signing screens now explain that the reinforced flow supplies
  authentication, consent and integrity evidence, that advanced electronic
  signature status also depends on the signatory-identification process and on
  demonstrable sole control, and that neither flow is a qualified electronic
  signature.

### Build and Release

- **PDF.js worker -- serve it from the application origin:** `pdfjs-dist` is
  pinned to 4.10.38 and its worker is copied into the public directory during
  `dev` and `prebuild`, with the generated file kept out of version control.
- **frontend test runner -- resolve extensionless module imports:** the test
  command registers a small resolver so utilities that import their neighbours
  the way the bundler does can be exercised directly.

### Dependencies

- **backend dependency floors -- close URI and locale parsing issues:** raised
  `moment` to 2.31.0 for CVE-2026-17495 and `fast-uri` to 3.1.8 for
  CVE-2026-86472, and require `proxy-addr` 2.0.8 or newer when it is resolved
  transitively.

### Security

- **Caddy telemetry -- align the OpenTelemetry Logs release train:** the log
  API, SDK, OTLP gRPC and HTTP exporters, and stdout exporter are all pinned
  to `v0.21.0`. This fixes CVE-2026-81871 without combining incompatible
  experimental log APIs during the static Caddy build.
- **sign-in backoff -- grow the lock exponentially inside a window:** every
  failure past the configured threshold doubles the lock up to the configured
  ceiling. The observation window restarts from the moment a retry became
  allowed rather than from the last failure, so a long lock can no longer reset
  itself, and a successful sign-in clears the counter immediately.
- **container runtime -- update the Debian 13 C library:** both Docker build
  paths now pin the distroless digest containing `libc6` 2.41-12+deb13u4,
  fixing CVE-2026-5450 and CVE-2026-5928.
- **upload parser -- select the patched Multer release:** the backend override
  and lockfile now resolve Multer 2.4.0 consistently.

### Tests

- Added coverage for the signature-area suggestion across framed label blocks,
  existing signature widgets, ruled lines, rotated pages, documents carrying no
  signature wording and prose that merely mentions the word, asserting each
  time that the field stays inside the frame it was matched to.
- Added coverage for rotated-page coordinate mapping and for the sign-in
  backoff policy, including window expiry and the lock ceiling.

## [1.24.5](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.4...v1.24.5) (2026-09-10)

### Features

- **dark theme -- improve text contrast:** primary and muted light text use
  brighter neutral shades on dark backgrounds while preserving their visual
  hierarchy.
- **administrator dashboard -- chart platform usage without retaining personal
  data:** administrators can inspect users, rolling 30-day shares, global views
  and storage through a responsive historical chart with 1, 2, 6 and 12-month
  ranges. A UTC daily snapshot stores aggregate counters only, and the release
  migration reconstructs the last 30 days from surviving account, share and
  file creation dates without presenting unavailable view history as zero.
- **administrator users -- expose totals and local search:** the `/admin/users`
  page now shows the complete user count and filters the loaded list by
  username or e-mail address, with result counts and English/French labels.

### Bug Fixes

- **administrator dashboard -- use the intended share window and mobile
  width:** share totals now exclude surviving transfers older than 30 days.
  Reconstructed points remain visually distinct, while compact screens remove
  redundant vertical-axis gutters and reduce card padding so management
  shortcuts and the chart use nearly all available width.
- **Companion startup -- retain the validated Node.js runtime:** the Linux
  installer now records the exact Node.js 20+ executable in its launcher, so a
  systemd service cannot silently fall back to an obsolete system runtime.
  Internal version, URL and syntax checks are isolated from inherited
  `NODE_OPTIONS` output without changing the Companion runtime environment.

### Security

- **Caddy transport dependencies -- close the gRPC-Go xDS crash path:** all
  container builder variants now pin and verify `google.golang.org/grpc`
  1.83.2, addressing `CVE-2026-84445` without using a development release.
- **mail transport -- pin the patched Nodemailer release:** the backend
  manifest now requires Nodemailer 9.1.1 exactly, matching its lockfile and
  preventing reinstallations from selecting an older 9.0.x release.
- **image processing -- update `sharp` and bundled libheif:** frontend and
  backend now resolve `sharp` 0.35.4, closing the libheif advisories affecting
  earlier releases without a forced audit upgrade or an incompatible override.
- **container and CI supply chain -- pin reviewed build inputs:** official
  Docker base images use immutable digests; Caddy, OpenSSL, Node.js and npm
  replacement archives use reviewed versions, commits and checksums; GitHub
  Actions use commit SHAs; and the release gate runs the application dependency
  audit. Patch application also fails closed instead of silently continuing.
- **RSA PKCS#1 v1.5 -- mitigate `CVE-2026-85393` in `node-forge`:** installs
  now apply a `patch-package` guard that rejects malformed nested
  `DigestAlgorithm` fields. RFC 3161 certificate-chain validation uses
  Node/OpenSSL instead of the vulnerable forge verifier and explicitly refuses
  RSA exponent 3 keys. Docker builds include the patch, focused regression
  coverage exercises both the malformed signature and the OpenSSL boundary,
  and the temporary Snyk exception documents the mitigation until an upstream
  release is available.
- **HTTP method override -- mitigate `CVE-2026-37236` in Caddy's transitive
  grpc-gateway:** both container builds inject the upstream
  `WithDisableHTTPMethodOverride()` option into every `ServeMux`, fail closed
  if the dependency source changes, verify the linked module version and carry
  a time-bounded Snyk policy entry until an upstream fixed release is available.

### Dependencies

- Updated `sharp` to 0.35.4 and refreshed its platform-specific libvips
  packages. Updated the documentation graph to patched `colord` 2.10.0,
  `joi` 17.13.7 and `svgo` 3.3.5; the locally patched `image-size` advisories
  remain covered by malformed-image regression tests.
- Updated `undici` to 7.29.1, enforced it across transitive backend and
  frontend paths, pinned `browserslist` 4.28.8 and refreshed the lockfiles for
  the new patching toolchain.

### Tests

- Added backend coverage for usage authorization, rolling share totals, view
  aggregation, truthful historical series, daily snapshots, bounded
  aggregation and request coalescing, plus frontend coverage for chart scaling,
  gaps, estimates and large byte totals.
- Added Linux installer coverage for runtime validation, exact executable
  pinning and noisy inherited Node.js options.

## [1.24.4](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.3...v1.24.4) (2026-09-04)

### Features

- **electronic signatures -- standard and reinforced evidence profiles:**
  signing requests now support explicit PDF field placement, ordered signers,
  e-mail mailbox verification for standard actions and transaction-bound
  WebAuthn confirmation for reinforced actions. Evidence includes document and
  intent hashes, credential metadata and a per-document hash-chained audit log.
- **PAdES and timestamps -- validated RFC 3161 support:** generated signatures
  use PAdES-B-B and can be upgraded to PAdES-B-T after validating the timestamp
  token, message imprint, nonce, timestamping certificate and configured trust
  fingerprint.
- **Team notifications -- opt-in hybrid post-quantum actions:** Team owners and
  administrators can enable ML-KEM-768/X25519 encryption for notification
  metadata. Browser-held private keys remain client-side and recipients without
  an ML-KEM key retain the existing X25519 path.

### Bug Fixes

- **Team signing links -- preserve the E2E decryption key:** opening an
  encrypted signature request from the Team notification feed now resolves the
  recipient-specific encrypted action before navigation, so the URL fragment
  contains the key required to decrypt the document.
- **completed signatures -- notify recipients with a direct download action:**
  after the requester finalizes an E2E PDF, active internal recipients receive
  a new encrypted notification that opens the completed signed file.
- **signing retention -- keep evidence when source files disappear:** deleting
  a source file tombstones the signing request instead of deleting its audit
  evidence. Generated artifacts are cleaned separately and tombstoned requests
  are retained for six months.

### Documentation

- Updated the public signing and encryption overview for standard and
  reinforced verification, PAdES-B-T timestamps and Team ML-KEM opt-in.

### Tests

- Added regression coverage for encrypted signing notification actions,
  completion delivery, field placement, WebAuthn evidence, RFC 3161 validation,
  audit retention and already-missing local or S3 files.

### Security

- **Caddy gateway -- disable HTTP method overrides in the executable code:**
  pinning `grpc-gateway` v2.30.0 makes the official opt-out available but does
  not enable it. Both Caddy build paths now inject
  `WithDisableHTTPMethodOverride()` into the verified runtime constructor, so
  every transitive `ServeMux` rejects the override header. Exact source-shape
  checks make the image build fail if a dependency update stops applying the
  mitigation.
- **MySQL client -- bound compressed-protocol inflation:** `mysql2` resolves to
  3.24.2 and the package override enforces a minimum of 3.23.1, closing
  `GHSA-rgwj-5xj2-c3m3` without permitting a vulnerable transitive downgrade.
- **system tests -- drop the vulnerable Postman runner:** `newman` is removed
  from the backend development dependencies. Its `postman-collection`
  dependency pins `@faker-js/faker` 5.5.3 (`GHSA-qxc2-j82w-r537`, arbitrary
  code execution through `helpers.fake`) and no upstream release fixes it,
  while faker 10 cannot be forced through an override because it is ESM-only.
  The same Postman collection is now executed by an in-repository runner that
  implements only the sandbox subset the scenario uses, which removes 91
  packages and clears the five remaining high-severity advisories.

### Dependencies

- **browserslist toolchain -- refresh the target data:** `browserslist` 4.28.2
  to 4.28.8, `caniuse-lite` to 1.0.30001810, `electron-to-chromium` to 1.5.419,
  `node-releases` to 2.0.54, `update-browserslist-db` to 1.3.2 and
  `baseline-browser-mapping` to 2.11.20, in both the backend and frontend
  lockfiles. Data only: the configured target list is unchanged.

## [1.24.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.2...v1.24.3) (2026-08-31)

### Security

- **Caddy gateway -- close the HTTP method-override authorization bypass:**
  `github.com/grpc-ecosystem/grpc-gateway/v2` is pinned to v2.30.0 in both
  Docker build paths for `CVE-2026-37236`. Module-graph and compiled-binary
  assertions prevent a later transitive downgrade to the vulnerable v2.29.0;
  the required `google.golang.org/grpc` module is pinned to the patched v1.83.1.
- **Snyk Code boundary and signing storage -- scan first-party code only:**
  SAST scans now exclude vendored `node_modules` sources while Snyk Open Source
  continues to assess their lockfiles. Every signing route ID/token is validated
  at the controller boundary, and signing object keys are validated segment by
  segment before a confined local path or S3 key can be used.
- **request parsers -- close `qs` and Multer exception/DoS paths:** transitive
  `qs` resolution is pinned to 6.16.0, Multer to 2.3.0 and its typings are
  aligned. The administrator logo parser now accepts exactly one bounded file,
  no text fields, no nested field names and no array indexes, without requiring
  a NestJS 12 migration.
- **CodeQL storage findings -- separate password changes from session issue:**
  password mutation no longer returns a refresh credential, preventing a
  password-derived data flow from being inferred for the independently random
  HttpOnly refresh handle. The validated E2E handoff remains intentionally in
  per-tab `sessionStorage` and is documented for explicit risk acceptance.
- **request boundaries -- reject tampered parameter types:** binary upload and
  probe handlers now require real `Buffer` bodies, scalar headers and bounded
  numeric parameters before reading lengths or forwarding data.
- **WebDAV proxy -- close SSRF and path-confusion paths:** targets remain on the
  configured HTTPS origin and path, every DNS answer is checked against public
  ranges, the selected address is pinned for TLS/request routing, and encoded
  path separators or traversal segments are rejected.
- **filesystem -- confine local storage paths:** share and file identifiers are
  strictly allow-listed and every resolved path is checked below its share root.
- **browser API paths -- encode every untrusted route segment:** share, team,
  signing, crypto and configuration requests now keep user-controlled values in
  one path segment, including native and streaming download paths.
- **security headers and CI -- restore safe defaults:** Helmet now emits an
  explicit production CSP and the backend system-test workflow grants only
  read access to repository contents.
- **bridge authentication -- parse one scalar Bearer token:** malformed,
  duplicated and non-string authorization values are rejected without
  polynomial regular-expression backtracking.
- ** Crypto Golang -- patch `x/crypto` to v0.55.0:** the `golang.org/x/crypto`
  module is pinned to v0.55.0, which backports the upstream
  `golang.org/x/crypto/ssh` fix for `CVE-2026-56854` and `GO-2026-5932`. The
  patch is applied in both the Dockerfile and the full-build Dockerfile, and
  verified with a `go list -m golang.org/x/crypto | grep 'v0.55.0'` assertion.

### Compatibility

- **E2E authentication handoff -- preserve per-tab `sessionStorage`:** the E2E
  key remains available across reloads and long-running uploads; only the
  pending post-authentication redirect record is validated and consumed.

### Tests

- Added regression coverage for encoded API segments, WebDAV SSRF/DNS rebinding,
  local and signing-storage path traversal, `qs` limit-bypass payloads and
  malformed upload/control-plane inputs.

## [1.24.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.1...v1.24.2) (2026-08-27)

### Features

- **authentication -- mandatory verification for new e-mail accounts:** local
  registrations now receive a one-time verification link. They retain a
  five-day grace period, lose account access at J+5 and are deleted with their
  stored shares at J+14 if the address is still unverified. The account banner,
  verification page and generic, rate-limited resend flow display the exact
  deadlines.

### Bug Fixes

- **email verification -- complete registration and validation UX:** outgoing
  verification messages now contain real line breaks and a normalized link.
  Authenticated users may reach the verification route instead of being caught
  in an upload/sign-in redirect loop, successful verification refreshes the
  account banner immediately, and the locale-sensitive deadline banner renders
  client-side to avoid SSR hydration mismatches.
- **email verification -- reliable link delivery and consumption:** a resend no
  longer revokes the links already travelling to the inbox, so a relay that
  delivers several messages late and out of order leaves each of them usable for
  its full 24-hour lifetime. The resend endpoint reports the caller's own
  cooldown instead of silently acknowledging a request it had dropped, and the 
  verification page turns it into a countdown, so a slow message is no longer 
  mistaken for a lost one and the button stops inviting a burst of useless
  clicks. Opening a verification link while the page is already displayed now 
  consumes the token from the hash change instead of ignoring it, and stripping 
  the secret from the address bar preserves the router history entry that later 
  navigation depends on. The cooldown is applied per requested address, 
  registered or not, so the new response body cannot be used to enumerate 
  accounts, and the existing 5-per-15-minutes rate limit, the single-use tokens 
  and the J+5/J+14 deadlines are unchanged.
- **email verification -- instances without SMTP can still create accounts:**
  a server with no mail transport no longer answers every registration with a
  503. Sign-up, administrator provisioning and address changes create or keep
  the account verified there, exactly like the accounts that predate this
  feature, so the database insert trigger can never strand a user the instance
  is unable to send a link to. The irreversible J+14 cleanup refuses to run
  while no verification message can be delivered; blocking at J+5 is unchanged
  and recovers on its own once SMTP is restored, because it is reversible where
  a deletion is not.
- **authentication -- terminal refresh failures no longer spin forever:** a
  refresh rejected twice with 401 now clears the stale HttpOnly session cookies,
  releases client state immediately and reaches the sign-in form with a
  translated expiry notice. SafeLine 468 challenges, application 403 responses,
  network failures and active-upload cooldowns keep their existing recovery
  paths and never trigger this logout flow.
- **registration -- connector-safe duplicate handling:** Prisma P2002
  metadata is no longer assumed to contain meta.target[0]. Duplicate e-mail
  or username submissions now consistently return a controlled 400 with
  SQLite driver-adapter metadata instead of raising a 500 TypeError; the
  same guard protects administrator and LDAP user mutations, and the
  registration UI presents translated e-mail, username or generic conflict
  toasts from a stable API error code.

### Security

- **migration -- existing users are permanently exempt:** eligibility is
  represented by a nullable, deployment-era marker that this migration never
  backfills; a null marker means a durable legacy exemption, independently of
  any previous verification state. A SQLite insert trigger protects new local
  users during deployment, while operator-provisioned, verified OAuth and LDAP
  identities are marked explicitly. Verification uses 256-bit random,
  single-use, 24-hour tokens stored only as SHA-256 hashes and carried in URL
  fragments; login, refresh, JWT and TOTP paths enforce the policy, and J+14
  cleanup uses an atomic, crash-recoverable deletion claim.
- **uploads -- multipart session store no longer a prototype pollution sink:**
  `S3FileService` kept its in-flight multipart sessions in a plain object keyed
  by `${operation}:${shareId}:${fileId}`, a key built from an URL parameter and
  a request body field. The `upload:`/`reencrypt:` prefix made the key
  impossible to collide with `__proto__`, so no exploit path existed, but that
  guarantee rested entirely on string formatting. The store is now a `Map`,
  which removes the class of issue by construction rather than by accident.
  Closes six Snyk Code MEDIUM findings on `file.controller.ts`.
- **OAuth -- provider unlink handler renamed off the filesystem namespace:**
  `OAuthController.unlink()` and `OAuthService.unlink()` deleted an `OAuthUser`
  row through Prisma but were named after the POSIX syscall, which taint
  analysis read as an `fs.unlink()` sink and a reader could read the same way.
  Both are now `disconnectProvider()`. The HTTP route stays
  `POST /oauth/unlink/:provider`, so no API or frontend change; `provider`
  remains constrained by `ProviderGuard` and `SafeIdPipe`. This closes the HIGH
  path traversal finding recorded as not actionable in 1.24.0.
- **example configuration -- no default administrator password:**
  `generate-example-config.ts` no longer emits a plausible-looking
  `my-secure-password` into `config.example.yaml`. The field ships empty with a
  generated comment telling the operator to choose one before enabling
  `initUser`; an empty value creates an account that cannot sign in with a
  password, so a copied example can never become a live credential. This closes
  the second finding recorded as not actionable in 1.24.0.

### Documentation

- **Companion -- build and release commands:** `bridge/README.md` now states
  the development and packaging commands, the two contracts
  `scripts/build-release.mjs` enforces before writing anything (source/package
  version parity and the open-source authorization marker), the three artifacts
  produced in `bridge/dist/`, the `--output-dir` escape hatch for CI and the
  `sha256sum -c` verification step. It also records that the build is
  reproducible, and that `npm run build` is not what serves Companion to end
  users -- the Docker image copies the runtime into
  `public/install/companion/`, which is where the one-line installer fetches
  from.

### Maintenance

- **Next.js release build -- deterministic TypeScript discovery:** scoped
  Turbopack to the frontend directory and selected Next's compiler-API type
  check, avoiding the detached `tsc --showConfig` parsing failure seen with
  the release builder's Node/npm toolchain.
- **Snyk Code -- scan scoped and remaining findings reviewed:** added a `.snyk`
  policy excluding `backend|bridge|frontend/test/**` from SAST. The nine
  findings there were fixture credentials against loopback and RFC 6761 example
  hosts, including two on a fake key fragment that the test asserts never
  reaches a request URL. The file also carries the audit trail for the two
  remaining findings, with their finding identifiers and justification text:
  the Companion's deliberate loopback HTTP transport, and a postMessage rule
  that anchors on a type-guard signature and does not move when the origin
  check is rewritten. Both require org-side Consistent Ignores, since neither
  the `ignore:` block nor inline `deepcode ignore` comments suppress Snyk Code
  findings. Open findings: 19 to 2, with no HIGH remaining.

### Dependencies

- Updated `next` from 16.3.0 to 16.3.3.
- **Prisma -- production baseline reviewed:** retained the existing exact
  `7.9.1` adapter, client, CLI and engine pins. Prisma 8 remains a release
  candidate with a separate migration path, so it is not included in the
  production dependency set; no manifest, schema or migration changed.

## [1.24.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.24.0...v1.24.1) (2026-08-25)

### Bug Fixes

- **CI -- deterministic backend system tests:** replaced the shell background
  pipeline with an isolated runner that creates a temporary SQLite database,
  deploys migrations, seeds every runtime configuration value and bounds Nest
  readiness before executing Newman. The runner now fails immediately when the
  backend exits and always stops the server and removes its temporary data.
- **system tests -- public authentication contract:** aligned Newman with the
  browser-only HttpOnly cookie session, current transfer response metadata and
  share-token cookies so the complete 25-request scenario exercises the actual
  open-source API instead of the removed bearer-token response channel.
- **SQLite -- absolute datasource consistency:** normalize absolute `file:`
  URLs to filesystem paths for both the seed and the runtime adapter, ensuring
  that migrations, configuration seeding and Nest always open the same
  database when `DATABASE_URL` is absolute. The production seed remains
  self-contained because container images intentionally omit backend source
  files after compilation.
- **Docker -- release image restored to a buildable architecture set:** the
  runtime layout stage assumed the `x86_64-linux-gnu` multiarch triplet, which
  aborted every non-amd64 leg of the release build. The triplet is now derived
  at build time, and the patched OpenSSL pair is placed through the same stage
  because `COPY` cannot resolve it. Publication is pinned to `linux/amd64`:
  the pinned OpenSSL and Node builder caches exist for amd64 only, so an arm64
  tag shipped x86_64 binaries inside an arm64 image and could never start.
  `Dockerfile.full-build`, which rebuilds both from source, is now
  architecture-agnostic.
- **release -- Companion version tied to the release:** the Companion
  advertises its version from a source constant that the release bump left
  behind, so packaging refused to produce an artifact. The version parity
  guard now covers that constant, and the packaging tests read the released
  version from the manifests instead of pinning a literal that has to be
  edited by hand at every bump.

### Maintenance

- Updated the backend system-test workflow to Node.js 24, lockfile-backed
  `npm ci` and the hermetic runner, and added an OSS regression guard proving
  that GitHub Actions can publish container images only to GHCR, never Docker
  Hub.

## [1.24.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.8...v1.24.0) (2026-08-25)

### Features

- **transfers -- direct and resumable S3 data plane:** added browser-to-S3
  multipart uploads and ordered range downloads with bounded per-origin
  concurrency, relay fallback, byte-accurate resume and persisted browser
  transfer state. Instance operators retain full control through generic
  anonymous and authenticated transfer limits; no payment provider or
  subscription gate is involved.
- **transfers -- adaptive scheduling:** coordinated upload slots across files
  and tabs, separated direct and relay budgets, recorded authorized activity
  heartbeats and exposed server-negotiated chunk and memory limits to prevent a
  large transfer from exhausting browser or backend resources.
- **E2E -- explicit key lifecycle:** deleting a personal encryption key now
  disables silent regeneration until the user explicitly opts back in. Team
  pages detect and clear stale wrapped keys and protect keys still required by
  another member.
- **PWA -- long-transfer continuity:** deferred manifest/service-worker setup,
  added wake-lock recovery and made session handling upload-aware so supported
  browsers can keep large transfers active and recover cleanly after
  backgrounding or refresh.

### Security

- **open-source distribution boundary:** marked the locally authorized OSS
  Companion contract explicitly, rejected incompatible legacy helpers before
  token creation and excluded ignored beta artifacts from both public routing
  and Docker build contexts.
- **Bridge -- fixed outbound targets:** request headers and bodies can only
  select an exact administrator-configured PrivCloud origin. The loopback
  Bridge validates canonical startup targets before accepting work, drains
  failed upstream responses safely and never derives a `fetch` destination
  from untrusted request metadata.
- **WebDAV proxy -- SSRF and resource bounds:** normalized IPv4, IPv6 and mapped
  address forms with `ipaddr.js`, rejected private, reserved and transition
  ranges, disabled unsafe redirects and capped buffered PROPFIND responses.
- **authentication -- revocable access sessions:** REST access
  tokens now require a live refresh-token session, use an explicit HS256
  algorithm and share one race-safe browser refresh operation across uploads,
  downloads and re-encryption.
- **administration -- privacy-preserving share inventory:** replaced public
  capability identifiers with opaque audit references. The administrator view
  selects only operational aggregates, is non-cacheable and no longer grants
  an implicit bypass to share, file or Team content.
- **sharing -- ownership and completion controls:** anonymous mutations require
  a dedicated ownership proof, recipient addresses are normalized and
  deduplicated, and completion/reverse-share accounting is committed atomically.
- **request validation -- bounded input:** added typed reset payloads, explicit
  credential and token length limits and safe relative-path validation.
- **container and edge -- deterministic hardened paths:** switched mutable npm
  installation steps to lockfile-backed `npm ci`, constrained proxy bootstrap
  handling, added a restrictive CSP with the two Companion loopback origins and
  kept readiness responses free of storage credentials and raw errors.
- **documentation -- bounded image parsing:** backported termination guards to
  the CommonJS and ESM `image-size` parsers and added regression tests for
  malformed ICNS, HEIF, JP2 and JXL inputs.

### Performance

- **downloads -- bounded parallel ranges:** large S3 objects can use up to the
  configured parallel range window while ordered assembly and a fixed memory
  ceiling preserve streaming behavior for plain and E2E-encrypted files.
- **uploads -- non-blocking leases:** workers prepare or encrypt part bodies
  before acquiring network slots, reuse presigned multipart state after
  transient failures and recover authoritative S3 parts after application
  restarts.
- **frontend -- responsive transfer state:** moved coordination, resume,
  download-range and E2E record handling into focused utilities and limited
  retained per-file state during long-running operations.

### Bug Fixes

- **localization -- complete runtime catalog:** added every missing Team E2E,
  upload recovery and Companion message in English and French, corrected ICU
  variable/tag mismatches across all locales and added a source-aware catalog
  audit so users never see raw message identifiers.
- **previews -- CSP-compatible decrypted PDFs:** allowed same-origin and
  application-created `blob:` URLs as frame sources so encrypted PDF previews
  render without weakening the existing object or framing protections.
- **Companion -- Node.js 24 installation:** retained the `.mjs` extension on
  the atomic download target so Node can syntax-check the temporary module
  before installing it.
- **WebDAV -- unblocked public self-hosting:** public HTTPS endpoints now fall
  back to the authenticated server proxy without requiring Companion. Local,
  VPN and private targets keep the loopback Companion path, with a
  self-instance-aware Linux installer replacing stale helpers safely.
- **E2E -- persistent deletion opt-out:** Team membership no longer reopens the
  key prompt after explicit deletion. Stale asynchronous passkey recovery is
  cancelled and cannot restore browser key state after the refreshed opt-out.
- **uploads -- retry-safe completion:** added monotonic completion markers,
  transactional compare-and-set finalization and inactivity-aware cleanup so a
  repeated request cannot double-complete a share or delete files from a
  previously completed edit.
- **Bridge -- encrypted WebDAV uploads:** send the plaintext encryption-record
  size expected by the backend and cancel failed response bodies without
  terminating the local service.
- **E2E -- stale Team key recovery:** personal key removal clears the member's
  obsolete wrapped Team keys and cancels rotations that can no longer finish;
  the UI now offers a safe recovery action.
- **authentication -- refresh rotation races:** coalesced concurrent 401
  recovery into one refresh request and retries the original request once after
  cookie rotation.
- **reverse proxy -- restart tolerance:** use explicit IPv4 upstreams, retry
  safe API requests during short backend restarts and answer admitted
  keep-alive probes without rendering a frontend error page.

### Maintenance

- Replaced the stale integration catalog with only the Companion source,
  installer and WebDAV connector actually shipped by the public container;
  removed residual SaaS branding from runtime source and PDF metadata.
- Removed the unused mobile-application authentication handoff, bearer-token
  response channel, dedicated realtime gateway and their dependencies. The
  public tree now contains browser, mail and desktop Companion tooling only.
- Added deterministic `build:companion`, instance-bound `build:integrations`
  and combined `build:client-tools` commands producing versioned archives,
  manifests and SHA-256 checksums, with packaging tests and CI execution.
- Added a dedicated open-source release gate covering commercial-code absence,
  free WebDAV access, Companion provenance, private-artifact exclusion, E2E
  deletion behavior and cross-package version parity, plus full frontend,
  backend, Bridge and documentation validation in CI.
- Removed the legacy compatibility subscription table, static plan fields and
  unused upgrade translations; the public API and database schema now contain
  no runtime commercial-plan metadata.
- Initialized empty SQLite files before Prisma's connectivity preflight so a
  brand-new self-hosted instance can apply its migration history successfully.
- Added focused regression coverage for session revocation, share privacy,
  transfer HTTP contracts, path validation, upload activity,
  idempotent completion, E2E preferences, Bridge SSRF containment and
  documentation parser safety.
- Bumped root, backend, frontend, documentation, Bridge and scripts package
  metadata and lockfiles to `1.24.0`.

## [1.23.8](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.7...v1.23.8) (2026-07-27)

### Security

- **Caddy -- patched CEL evaluation dependency:** retained Caddy `2.11.4`
  while backporting its upstream `InterpretableV2` compatibility change and
  pinning `github.com/google/cel-go@v0.29.2`, with source-shape and resolved
  module assertions for `GHSA-gcjh-h69q-9w9g`.
- **Caddy -- gRPC dependency hardening:** repinned
  `google.golang.org/grpc@v1.82.1` after all OpenTelemetry operations and
  asserted both the resolved module and compiled binary metadata for
  `GHSA-hrxh-6v49-42gf`.
- **npm and archive tooling -- bounded brace expansion:** upgraded modern
  application and bundled npm paths to `brace-expansion@5.0.8`, including
  Docker tarball metadata and integrity assertions, for
  `CVE-2026-14257` / `GHSA-mh99-v99m-4gvg`.
- **frontend lint stack -- ESLint 10 migration:** upgraded to ESLint `10.8.0`,
  removed the unused legacy `eslint-config-next` dependency graph and made the
  React Hooks plugin explicit. The only enabled React security rule remains
  available through a focused local `react/no-danger` implementation, removing
  all `minimatch@3` and legacy `brace-expansion` copies from CI.
- **YAML parsing -- js-yaml 5 remediation:** pinned frontend, backend and
  documentation dependency graphs to `js-yaml@5.2.2`, with builds and Swagger
  integration validated across the breaking major-version boundary.
- **Prisma tooling -- Valibot exceptional-path fix:** pinned backend tooling to
  `valibot@1.4.2` while retaining Prisma 7, avoiding npm's disruptive Prisma 6
  downgrade recommendation.
- **routing dependencies -- HTTP/2 DDoS fix:** pinned the Prisma development
  path to `find-my-way@9.7.0`, removing the vulnerable `<=9.6.0` resolution.
- **Next.js and CSS processing -- current high-severity fixes:** upgraded Next
  and its ESLint plugin to `16.2.12` and enforced `postcss>=8.5.22` across the
  frontend, backend and documentation graphs.
- **builder images -- patched xz/liblzma:** pinned `xz-utils` and `liblzma5`
  to Debian Trixie's `5.8.1-1+deb13u1` security backport in the cached and
  full-build OpenSSL/Node stages, with exact-version assertions for
  `CVE-2026-34743`.
- **builder images -- explicit OpenSSL snapshot identity:** aligned active
  documentation with the actual `3.6.4` development-branch snapshot used by
  cached and full builds, and added artifact plus Node linkage assertions so a
  moving cache tag or branch cannot change its advertised version silently.

### Maintenance

- Bumped root, backend, frontend and documentation package metadata and
  lockfiles to `1.23.8`.
- Regenerated all npm lockfiles; root, frontend, backend and documentation
  audits report zero known vulnerabilities.

## [1.23.7](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.6...v1.23.7) (2026-07-21)

### Features

- **teams -- complete open-source workspace:** exposed Team dashboards,
  permission-aware folders and files, bulk operations, client-side metadata
  search, automatic audit reports and assisted E2E key rotation to every
  authenticated user without subscription or plan gates.
- **teams -- encrypted member sharing:** Team members with the corresponding
  folder or file permission can share E2E-encrypted files with other members;
  recipient metadata is encrypted in the browser and delivered through the
  encrypted Team notification feed.
- **signing -- E2E-compatible PAdES workflow:** restored electronic signature
  requests, recipient signing and browser-side finalization for encrypted PDFs,
  including detached digest signing, certificate pages and audit history,
  without commercial-plan conditions.
- **encrypted transfers -- resilient large-file paths:** added persisted,
  resumable re-encryption sessions, explicit encryption-record metadata and
  bounded streaming download/upload helpers for Team key rotation and previews.

### Security

- **container runtime -- shell-less distroless image:** replaced the Debian
  Trixie slim runner in both Docker build variants with a digest-pinned
  `base-nossl-debian13` image containing only Node, Caddy, patched OpenSSL and
  the native libraries required by application addons; package managers,
  shells, PAM, systemd, util-linux, shadow and gosu are absent from the final
  image.
- **container toolchain -- Go 1.26.5:** rebuilt Caddy and the static runtime
  initializer with Go 1.26.5, removing the Go standard-library findings fixed
  in that release, including `CVE-2026-39822` and `CVE-2026-42505`.
- **docker -- Caddy Go dependency hardening:** rebuilt source-based Caddy in
  both Dockerfiles with `golang.org/x/net@v0.57.0`,
  `golang.org/x/text@v0.40.0`, `golang.org/x/crypto@v0.54.0` and
  `golang.org/x/sys@v0.47.0`, with build assertions preventing transitive
  downgrades and verifying that OpenPGP is absent from the compiled graph.
- **frontend/backend -- Axios advisory remediation:** upgraded direct and
  transitive Axios resolutions from `1.16.0` to `1.18.1`, addressing the
  inherited-proxy, prototype-pollution and request-size enforcement advisories.
- **image processing -- patched Sharp/libvips stack:** upgraded backend and
  frontend Sharp resolutions to `0.35.3`/libvips `8.18.3`, including Next's
  optional optimizer path, to remediate `GHSA-f88m-g3jw-g9cj`.
- **backend/docs -- fast-uri advisory remediation:** pinned npm overrides and
  lockfiles to `fast-uri@3.1.4`, removing the Snyk high-severity Prisma/AJV
  interpretation-conflict path.
- **frontend/docs -- build dependency audit cleanup:** resolved
  `brace-expansion@5.0.7` for modern consumers while retaining the patched
  CommonJS-compatible `1.1.16` branch required by ESLint's `minimatch@3`, and
  pinned `js-yaml@4.3.0` plus the remaining fixed documentation paths.
- **container scanning -- verified OpenPGP VEX:** merged a scanner-compatible
  `not_affected` statement for the unreachable Caddy OpenPGP advisory while
  retaining the existing reviewed public pgx statement.
- **container runtime -- fixed executable boundary:** restricted the privileged
  ownership initializer to the absolute Node binary and the packaged supervisor
  entrypoint, so Docker command arguments can no longer select an executable,
  script or Node option.
- **frontend workers -- authenticated result channel:** constrained
  re-encryption results to trusted events from the exact dedicated Worker,
  verified the Worker-specific empty origin and rejected malformed payloads
  before resolving upload state.
- **Companion -- strict loopback transport:** removed the non-loopback HTTP
  escape hatch, restricted bind addresses and connected peers to literal
  loopback addresses, and documented why locally self-signed TLS would not
  provide browser trust for this loopback-only channel.

### Bug Fixes

- **archive creation -- Archiver 8 runtime compatibility:** replaced the
  removed default factory with the `ZipArchive` named class for local and S3
  share downloads, with a real ZIP-generation regression test.
- **container restart -- Caddy volume ownership:** replaced the shell/gosu
  startup chain with a restart-safe static initializer that does not recurse
  into already-correct private Caddy lock directories and safely handles
  concurrent blue/green default-image initialization after a Docker daemon
  restart.
- **container startup -- SQLite migration parity:** moved the public database
  diagnostics, migration reconciliation and seed flow into the Node supervisor
  so the open-source SQLite runtime keeps its existing upgrade behavior without
  relying on `/bin/sh`.
- **SQLite upgrades -- interrupted parity migration recovery:** removed duplicate
  signing-page column additions from the public parity migration and added an
  idempotent, column-level repair for databases left in Prisma `P3009`, without
  deleting tables or application data.

### Maintenance

- **documentation -- Docusaurus 3.10.1:** upgraded every Docusaurus package,
  migrated the deprecated broken-Markdown-link hook and corrected the upgrade
  guide's stand-alone installation anchor.
- **tests -- public unit runner:** added a single backend unit command covering
  re-encryption retries, signing mail, Team audit windows and restart-safe
  SQLite migration recovery.
- Bumped root, backend, frontend and documentation package metadata and
  lockfiles to `1.23.7`.

## [1.23.6](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.5...v1.23.6) (2026-07-09)

### Security

- **backend dependencies -- Snyk high findings remediated:** upgraded
  js-yaml to 4.2.0, body-parser to 2.3.0, hono to 4.12.27 and swagger
  to 11.4.5 (CVE-2036-12590 - CVE-2026-59869 - CVE-2026-59895 - 
  CVE-2026-59896 - CVE-2026-59897)

## [1.23.5](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.4...v1.23.5) (2026-07-08)

### Features

- **folder uploads -- preserved relative paths:** folder drag-and-drop now keeps
  logical relative paths from the browser through upload, storage metadata,
  share/team displays and archive downloads while physical storage remains keyed
  by file id.
- **share and team views -- collapsible folder trees:** share file lists, share
  card grids and team-folder workspaces now display uploaded folder structures
  with expandable folders on desktop and mobile, including item counts and
  path-aware sorting.

### Bug Fixes

- **encryption -- completed E2E links keep their key fragment:** upload
  completion now captures the active E2E key before resetting upload state, uses
  the same tab-scoped session key storage/event behavior as the private build,
  and falls back to the local key when rendering the completed-share link.
- **uploads -- idempotent share completion:** duplicate completion calls now
  return the existing completed share instead of failing with
  `Share already completed`, and the frontend prevents concurrent completion
  requests.
- **uploads -- private worker parity:** the public upload worker now matches the
  private parallel worker path, including main-thread token refresh, SafeLine
  retry/recovery messages, relative-path headers and the same AES-GCM chunk
  body format.
- **teams -- encrypted team shares stay out of personal shares:** team-folder
  shares are no longer listed in `/account/shares`, avoiding encrypted preview
  paths that do not have access to the team key.
- **previews -- scrollable text and markdown modal:** file previews now keep
  long plain-text, code and markdown content scrollable within the modal instead
  of overflowing the viewport.
- **push notifications -- refreshed branding icons:** service-worker push
  notifications now load regenerated PWA icon files with a cache-busting URL so
  desktop and mobile devices stop reusing stale pre-upload branding.

### Security

- **uploads -- safe path metadata validation:** backend and frontend path helpers
  validate file names and relative-path segments, reject traversal/control
  characters and ensure ZIP entry names cannot escape their logical folder tree.
- **uploads -- filename metadata moved to headers:** chunk uploads now send file
  names and relative paths through encoded headers, reducing WAF false positives
  from query strings while preserving bridge upload compatibility.
- **backend dependencies -- Snyk high findings remediated:** upgraded
  `archiver` to `^8.0.0`, pinned transitive `fast-uri` to `3.1.3`
  (`SNYK-JS-FASTURI-17675102`) and pinned `brace-expansion` to `5.0.7`
  (`SNYK-JS-BRACEEXPANSION-17706650`) via npm overrides and lockfile refresh.
- **docker and docker full-build -- npm bundled brace-expansion hardened:**
  updated the internal npm tarball patch step to force
  `brace-expansion@5.0.7` (previously `5.0.6`) in both Docker build variants.

### Maintenance

- Bumped root, backend and frontend package metadata and lockfiles to `1.23.5`.
- Updated the source-built Node.js version in the full-build Dockerfile to
  `v24.17.0`.
- Expanded `.gitignore` coverage for generated npm caches, Python caches,
  copied lockfiles, temporary commit notes and generated mobile integration
  artifacts.

## [1.23.4](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.3...v1.23.4) (2026-06-19)

### Bug Fixes

- **auth -- post-login team routing:** sign-in, TOTP, app bootstrap and home
  redirects now send team users to the right team workspace while preserving
  explicit safe redirect paths.
- **auth -- password and refresh handling:** sign-in/sign-up keep password input
  unchanged instead of trimming it, and post-auth current-user lookups can reuse
  the freshly refreshed access token to avoid duplicate refresh calls.
- **encryption -- tab-scoped E2E key validation:** locally stored E2E keys are
  verified against user-scoped server hashes, legacy hashes are migrated,
  stale keys are cleared on account changes/sign-out and team users without a
  usable key are prompted to configure E2E.
- **frontend -- responsive long-text wrapping:** long document names, file names,
  recipient names and email addresses now wrap/hyphenate instead of overflowing
  narrow mobile layouts, including signing detail views.
- **webdav -- Companion-only zero-knowledge import path:** WebDAV imports now
  require PrivCloud Companion instead of silently falling back to the server
  proxy; the import modal keeps a compact directory-first A-Z browser with a
  wider name column, right-aligned size data and no duplicate folder icon beside
  folder names.
- **team settings -- member permissions modal:** folder access management now
  switches to account-share-style mobile cards with a fixed icon/name grid,
  explicit current permission rows and full-width controls; desktop columns
  remain constrained so permission selects and delete actions stay visible
  without horizontal scrolling, and removing a folder rule immediately resets
  the permission badge/select to the default state; on mobile, the member
  modal now stays compact with internal scrolling instead of taking the full
  screen height.
- **admin logo upload -- complete image regeneration:** uploaded logos now
  regenerate `logo.png`, `logo.webp`, homepage WebP variants, favicon and all
  manifest icon sizes with transparent square padding, avoiding mixed old/new
  branding assets after a logo restore.

### Maintenance

- Bumped root, backend and frontend package metadata and lockfiles to `1.23.4`.
- Refreshed WebDAV/Companion user-facing copy and release notes.

## [1.23.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.2...v1.23.3) (2026-06-19)

### Security

- **backend -- team share access enforcement:** team-hosted shares now
  require an authenticated active team member on share metadata, share
  creation, token creation, direct file download, archive download and owner
  mutation paths; folder/file deny rules, download permissions, inactive 
  memberships, explicit `NONE` folder access and current WRITE/ADMIN management
  permissions are enforced before share-token or captcha flows.
- **captcha -- hCaptcha replaced with self-hosted ALTCHA:** anonymous auth,
  password reset, upload and share-token flows now use configurable ALTCHA
  challenges with admin-managed preview, PBKDF2 challenge settings, replay
  protection and server-generated HMAC secrets.
- **docker -- Caddy CVE sweep:** updated source-built Caddy to `v2.11.4` in both
  Dockerfiles, covering `CVE-2026-52845`, `CVE-2026-52844` and `CVE-2026-52846`.
- **backend -- Nodemailer advisory patched:** upgraded Nodemailer to `9.0.1` for
  `GHSA-p6gq-j5cr-w38f`.
- **frontend -- dependency audit patched:** refreshed the lockfile to
  `dompurify@3.4.11` and `undici@7.28.0`, clearing the current public frontend npm
  audit findings.
- **share links -- indexing and referrer hardening:** share routes are marked `noindex,
  nofollow, noarchive`, use `no-referrer` and private no-store cache headers, and
  robots.txt blocks both short and canonical share URL forms.

### Bug Fixes

- **admin -- ALTCHA configuration controls:** render constrained select fields for
  ALTCHA algorithm, language, theme, interaction type, challenge-code display, widget
  display and auto-verification modes instead of free-form text inputs.

### Maintenance

- Bumped root, backend and frontend package metadata and lockfiles to `1.23.3`.

## [1.23.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.1...v1.23.2) (2026-06-17)

### Security

* **frontend and backend -- axios scanner remediation pinned:**
  pinned direct frontend axios usage and npm overrides to `axios@1.16.0`,
  ensuring audits cannot resolve the vulnerable `axios@1.15.0` line. This
  covers `CVE-2026-42035`, `CVE-2026-42264`, `CVE-2026-42044`,
  `CVE-2026-42039`, `CVE-2026-42033`, `CVE-2026-42038`, `CVE-2026-42043`,
  `CVE-2026-42041`, `CVE-2026-42042`, `CVE-2026-42037`, `CVE-2026-42034`,
  `CVE-2026-42040` and `CVE-2026-42036`.

* **frontend -- Next.js scanner remediation pinned:**
  kept Next.js on the patched `16.2.6` release and added an explicit npm
  override so audits cannot downgrade or report the vulnerable `16.2.3` line.
  This covers `CVE-2026-23870`, `CVE-2026-44574`, `CVE-2026-44578`,
  `CVE-2026-44579`, `CVE-2026-44575`, `CVE-2026-45109`, `CVE-2026-44577`,
  `CVE-2026-44573`, `CVE-2026-44576`, `CVE-2026-44580`, `CVE-2026-44581`,
  `CVE-2026-44572` and `CVE-2026-44582`.

* **docker -- Caddy Go module CVEs documented and verified:**
  documented the Caddy builder pins already present for
  `go.opentelemetry.io/otel` packages at `v1.44.0` and
  `github.com/quic-go/quic-go/http3@v0.59.1`, covering `CVE-2026-41178` and
  `CVE-2026-40898`; the full-build Dockerfile carries the same Caddy module
  pins.

### Maintenance

* **release -- explicit audit-friendly package pins:**
  bumped root, backend and frontend package metadata to `1.23.2`, refreshed the
  npm lockfiles and ignored accidental copied package-lock files.

## [1.23.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.23.0...v1.23.1) (2026-06-16)

### Security

* **backend -- multer override for upload parsing CVEs:**
  forced the dependency tree to `multer@2.2.0` so NestJS upload handling no
  longer resolves to the vulnerable Multer releases reported for
  `CVE-2026-5079` and `CVE-2026-5038`.

* **backend and docs -- js-yaml DoS advisory remediated:**
  pinned transitive `js-yaml` resolution to `4.2.0` for the
  `GHSA-h67p-54hq-rp68` quadratic-complexity merge-key DoS advisory; the docs
  build now carries a `patch-package` compatibility patch for `gray-matter`
  so Docusaurus works with js-yaml v4 without a forced major downgrade.

* **docker -- npm bundled brace-expansion patched:**
  patched the npm runtime bundled inside the image to use
  `brace-expansion@5.0.6`, including npm lock metadata, addressing
  `CVE-2026-45149` findings from scanners that inspect the bundled npm tree.

* **docker full-build -- build-only dependency exposure reduced:**
  the OpenSSL and Node source builder stages now fetch release tarballs without
  installing `git`, purge build dependencies in the same layer and expose only
  clean artifact cache stages; this removes the retained build-stage path that
  triggered scanner findings around `git`/`gnutls28`/`binutils` packages such as
  `CVE-2026-33845`, `CVE-2026-42011`, `CVE-2026-3833`, `CVE-2024-52005`,
  `CVE-2025-5244`, `CVE-2025-5245`, `CVE-2025-7546` and `CVE-2025-7545` when
  rebuilding caches from source.

* **backend -- current Hono security baseline enforced:**
  forced transitive Hono resolution to `>=4.12.25` so the backend stays on the
  patched Hono line expected by current scanners.

### Bug Fixes

* **docker -- cached Node builder artifact path restored:**
  runtime Dockerfiles now copy the cached Node binary from `/node-artifact/node`,
  matching the builder-cache image layout; full-build cache stages also expose
  the compatibility `/node-src/out/Release/node` path for older Dockerfiles.

### Release

* Bumped root, backend and frontend package metadata to `1.23.1`.

## [1.23.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.22.3...v1.23.0) (2026-06-15)

This public release intentionally aggregates the open-source-compatible work
that existed across private SaaS releases after `v1.22.3`. The intermediate
private versions were not published as public tags, so the public version jumps
directly from `v1.22.3` to `v1.23.0` with one coherent changelog entry.

### Features

* **crypto -- E2EE identity, grants and PQ-ready key layer:**
  added the public `CryptoModule` with identity-key, access-grant and enrollment
  APIs; new Prisma models store X25519/Ed25519 identity keys, encrypted
  per-recipient DEK grants, one-time enrollment tokens and ML-KEM public keys so
  team sharing can remain zero-knowledge while preparing post-quantum key
  exchange metadata

* **crypto -- grant lifecycle for shares, files and team files:**
  added single and bulk grant creation, grant listing for the current user,
  grant lookups by file/team-file, grant revocation, full file/team-file grant
  cleanup and team-share grant discovery endpoints; grants accept both
  `x25519-aes256gcm` and `x25519-ml-kem-768-aes256gcm` algorithm identifiers

* **crypto -- enrollment token workflow:**
  added authenticated creation, consumption, listing and revocation of
  onboarding/team-join/device-add enrollment tokens with bounded expiry windows
  and optional metadata

* **crypto -- client services and team E2E share modal:**
  added front-end crypto service calls and the `E2EShareModal` so public team
  users can manage encrypted access grants from the UI

* **team -- full public collaboration sync restored:**
  synced team folders, team shares, member access, file access, E2EE team-key
  handling, key rotation, `canShareE2E`, signature permissions, activity logs,
  guest links and multi-team status plumbing so the open-source build carries
  the same collaboration workflow without commercial gates

* **team -- configurable instance limits instead of fixed plan limits:**
  team ownership, member, folder, share-size and storage limits now come from
  instance configuration; `0` means unlimited where applicable, and compose
  examples document `TEAM_MAX_MEMBERS`, `TEAM_MAX_OWNED_TEAMS`,
  `TEAM_MAX_FOLDERS`, `TEAM_MAX_SHARE_SIZE` and `TEAM_TOTAL_STORAGE_BYTES`

* **team -- push notification preferences:**
  added per-member `pushNotifMode` with `EVERY_FILE` and `SHARES_ONLY`, a
  `/api/teams/:teamId/my-preferences` endpoint, and a settings UI segmented
  control so each member can choose how noisy team push alerts should be

* **team -- notification feed for the public build:**
  added `TeamNotificationModule`, persisted notification records, unread-count
  API, mark-read/mark-all-read/delete endpoints, encrypted metadata support and
  a header notification panel for team users on desktop and mobile; stale SSE
  clients receive a `204` compatibility stub while the UI uses bounded polling
  plus Web Push

* **team -- SMTP-optional invitations:**
  team invitations no longer fail when SMTP is disabled; the invitation token is
  still generated and returned so self-hosted admins can share it manually

* **team -- admin maintenance tools:**
  added admin-safe member-role updates, configurable max-member updates,
  improved admin folder rename/delete logging and E2EE grant revocation when a
  member is removed

* **signing -- public recipient links without account registration:**
  `/sign/*` links now open as a public recipient flow; email OTP verification
  gates PDF preview, signing, rejection and signed-PDF download so external
  signers do not need to register an account before signing

* **signing -- optional separate E2E key email:**
  the signature request modal and `/signing/new` page now expose a default-off
  checkbox allowing the sender to email the E2E decryption key separately from
  the personal signing link; the main invitation remains keyless, the second
  email only contains the `#key=...` fragment and explanatory instructions, and
  the key is not persisted server-side

* **signing -- team-aware request creation:**
  `/signing/new` resolves the selected team's wrapped key, sends the matching
  `teamId`, marks encrypted team documents correctly and lets the backend
  validate active membership plus folder/file signature permissions before
  creating the request

* **upload -- WebDAV/Nextcloud import in the public build:**
  the public upload page now exposes a WebDAV import modal for authenticated
  users without any paid-tier gate, including directory browsing, file
  selection, quota warnings, large-file warnings, connection reset/disconnect
  state and English/French translations

* **upload -- authenticated server-side WebDAV proxy:**
  added `/api/webdav/list` and `/api/webdav/download` for JWT-protected HTTPS
  PROPFIND/GET proxying; the proxy rejects credentials embedded in URLs,
  refuses private IP literals, keeps target URLs on the configured origin and
  streams downloads back to the browser

* **bridge -- local Companion managed upload flow:**
  added share-scoped `BridgeUploadToken` storage, migration
  `20260718110000_add_bridge_upload_tokens`, `BridgeUploadModule`, token
  creation via `POST /api/shares/:id/bridge-upload-token`, and Bridge chunk
  uploads via `POST /api/shares/:shareId/files/bridge`; tokens are hashed,
  short-lived, owner-scoped and avoid forwarding browser cookies to the local
  Companion

* **bridge -- Companion WebDAV upload jobs:**
  added a local Node-based Companion with Native Messaging templates, pairing,
  health/token endpoints, WebDAV listing, managed encrypted upload jobs,
  per-file progress, stale-job cleanup and browser-side services for job
  start/progress polling

* **integrations -- publishable browser, mail and desktop scaffolds:**
  added browser extension, Thunderbird extension, Outlook add-in, Google
  Workspace add-on, desktop Native Messaging templates, Linux/macOS/Windows
  registration helpers and publishing documentation with instance-neutral
  placeholder domains

* **integrations -- install assets exposed by the Docker image:**
  the runtime image now publishes integration and Companion sources under
  `/install/...` so self-hosted instances can distribute the browser/mail
  extensions and Native Messaging host templates from their own deployment


### Performance

* **upload -- configurable memory and throughput knobs:**
  upload raw-body limits now follow `UPLOAD_MAX_CHUNK_BYTES`, S3 multipart
  concurrency follows `S3_MAX_CONCURRENT_UPLOADS`, and backend V8 heap sizing
  follows `NODE_MAX_OLD_SPACE_SIZE`; compose examples expose these knobs and
  `entrypoint.sh` applies the configured V8 heap size

* **push -- bounded parallel delivery:**
  Web Push notifications are now sent with per-endpoint timeouts and parallel
  settlement, preventing one slow or stale subscription from delaying the rest
  of the recipient fan-out

* **team -- faster notification creation:**
  team notifications are batched with `createMany`, folder access is loaded in
  the member query, and push fan-out is dispatched in parallel after the DB
  records are created

* **upload -- safer chunk validation and caching:**
  chunk indexes, chunk counts and client-provided chunk sizes are validated
  before upload processing; configured share limits are cached briefly per
  share and invalidated on completion

* **storage -- streaming and path hardening for local files:**
  local file reads keep the 1 MiB stream high-water mark, while all share/file
  paths now resolve through a share-root guard to avoid traversal and accidental
  writes outside the share directory

* **frontend -- upload batching through Companion:**
  WebDAV files using the same remote credentials are grouped into a single
  Companion upload job, avoiding one local job per file and reducing browser
  memory pressure for large imports


### Security

* **auth -- refresh sessions hardened and kept persistent:**
  refresh tokens are now stored as HMAC hashes with legacy-token fallback,
  refresh replay is accepted only inside a short grace window, cookie paths are
  explicit, front-end refresh calls are coalesced, and OAuth logout redirects
  are validated before use

* **auth -- tokens removed from response bodies:**
  sign-up, sign-in, TOTP, password reset and refresh endpoints now rely on
  HttpOnly cookies instead of returning access/refresh tokens in JSON bodies

* **auth -- reset-password email moved out of the URL:**
  password reset requests now use `POST /api/auth/resetPassword/request` with
  the email in the body so addresses are not written into reverse-proxy access
  logs

* **signing -- public recipient links hardened without account friction:**
  `/sign/*` is now treated as a public no-login flow, while PDF preview,
  signing, rejection and signed-PDF download all require email OTP verification;
  signing pages and public signing API/PDF responses now emit no-store and
  `X-Robots-Tag: noindex, nofollow, noarchive`, `Referrer-Policy: no-referrer`
  and `X-Content-Type-Options: nosniff` headers

* **signing -- OTP flow tightened:**
  OTP send/verify is now refused for expired, non-pending or already-processed
  recipients, and sign/reject actions reject repeated or stale recipient states

* **webdav -- SSRF and credential safeguards:**
  the server-side WebDAV proxy accepts HTTPS only, refuses URL-embedded
  credentials, blocks explicit private/loopback IP literals, requires same
  origin between the endpoint and target href, and rate-limits list/download
  requests

* **upload -- Bridge upload tokens hardened:**
  Companion upload tokens use random `pcbu_` secrets, SHA-256 hashes at rest,
  owner checks, 12-hour expiry, revoked/expired/upload-locked checks and a
  separate bearer-auth upload endpoint

* **storage -- path traversal mitigations:**
  local storage operations reject unsafe share/file segments, null bytes,
  slash/backslash separators and `..` sequences before resolving paths inside
  the share root

* **team -- stricter DTO validation:**
  team DTOs now validate roles, frequencies, permissions, ids, guest-link
  bounds, bulk file access sizes and wrapped key formats with explicit
  `class-validator` constraints

* **team -- admin invitation privilege check:**
  only team owners can invite new admins; non-owner admins can still invite
  regular members

* **team -- E2EE grants revoked on member removal:**
  removing a member deactivates the membership and revokes active encrypted
  access grants for matching team files, team-folder shares and underlying
  files

* **email -- zero-knowledge team share notifications:**
  team share notification emails use generic wording for encrypted team shares
  and keep detailed metadata inside the encrypted in-app notification feed

* **runtime -- proxy credentials masked in logs:**
  backend proxy bootstrap still routes native `fetch()` through undici
  `ProxyAgent`, but logs only a sanitized proxy URL without username or
  password

* **docker -- Go 1.26.4 and patched Go module metadata:**
  Caddy and gosu builder stages now use Go 1.26.4; `gosu` is built from source
  with `golang.org/x/sys@v0.44.0`, covering the Go toolchain fixes for
  CVE-2026-42504, CVE-2026-27145 and CVE-2026-42507, and fixing Docker Scout
  reporting for CVE-2026-39824 in `pkg:golang/golang.org/x/sys`


### Bug Fixes

* **signing -- SignatureDocument legacy column compatibility restored:**
  signature request creation now writes `title` from the PDF file name and
  mirrors the original storage key into `fileKey` and the requester into
  `ownerId`, so existing databases with non-null legacy
  `SignatureDocument.title`, `SignatureDocument.fileKey` or
  `SignatureDocument.ownerId` columns do not reject new requests with a Prisma
  null constraint violation; startup now adds the compatibility columns when
  they are missing from older SQLite databases

* **signing -- fresh public migrations create compatibility columns:**
  the consolidated signing/team migration now creates
  `SignatureDocument.title`, `SignatureDocument.fileKey` and
  `SignatureDocument.ownerId`, signing options and E2E flags directly; later
  migrations for those same columns are no-ops so fresh SQLite installs do not
  fail on duplicate columns

* **signing -- email delivery no longer blocks request creation:**
  signing invitations, CC notifications, reminders and optional E2E-key emails
  catch delivery errors, log warnings and return `emailDeliveryFailures` to the
  UI instead of failing the whole signature request

* **signing -- recipient UI hides protected fields until OTP:**
  public signing pages now start with an identity verification step, unlock PDF
  preview only after OTP verification and preserve E2E preview decryption until
  the recipient has the key and is verified

* **team -- public header notifications wired back in:**
  the public header now renders the team notification panel for team users on
  both desktop and mobile viewports, while non-team users keep the existing
  notification bell; team notification refresh uses bounded polling with
  no-store responses, while `/team-notifications/events` returns a no-content
  compatibility response for stale browser clients

* **team -- storage usage now reflects real files:**
  team status now computes total and personal storage usage from completed
  team-folder shares and classic member shares instead of relying only on a
  stored counter

* **team -- folder and signature permissions scoped correctly:**
  signable team files and signature permission checks now restrict file-level
  access to files inside the current team, preventing cross-team permission
  leakage

* **team -- folder limits can be unlimited:**
  the team dashboard disables the new-folder button only when a positive
  configured folder limit exists; public self-hosted instances can leave folder
  count unlimited

* **upload -- Companion loopback compatibility restored:**
  WebDAV import now reuses an existing Companion token when the modal opens,
  avoids browser-side private-network address-space hints that break loopback
  requests in Chromium, and refreshes Companion health only after successful
  bridge usage or explicit enablement

* **upload -- reverse-share and public quota wording fixed:**
  upload and reverse-share screens now refer to configured instance limits
  rather than plan quotas, and reverse-share uploads continue to respect the
  reverse-share owner/link limits instead of the current visitor

* **share -- previews enabled by default in the public build:**
  public share responses now enable preview without checking commercial plan
  fields

* **auth -- session cookies clear reliably on logout and account deletion:**
  sign-out and account deletion now clear `access_token`, `refresh_token` and
  `logged_in` with explicit cookie paths

* **frontend -- Next middleware removed from public routing:**
  the tracked Next middleware file was removed so routing no longer depends on
  an edge-runtime JWT/config parser; client-side refresh can restore sessions
  without premature server-side redirects

* **lint -- TypeScript warnings fixed:**
  removed unused imports/directives and changed the PDF signing `sigY` binding
  to `const`, allowing backend lint to pass cleanly


### Open Source Hygiene

* **public defaults -- configurable examples without proprietary gates:**
  compose examples describe optional admin-defined collaboration/storage
  limits, legal seed defaults use generic placeholders, and public integration
  packages avoid private image tags; upload-limit wording now refers to
  configured instance policy instead of commercial tiers

* **public UI/API -- full feature defaults without exposed tier controls:**
  admin user forms no longer expose tier selectors, preview is enabled by
  default, team access checks no longer depend on user tier fields, and
  compatibility renewal metadata is no longer returned by user endpoints

* **public user management -- full-access language:**
  admin user tables and translations now show full access/usage wording instead
  of subscription, renewal, billing or plan selectors

* **public Dockerfile -- private cache image references removed:**
  OpenSSL and Node builder cache images are now configurable with public ARGs
  instead of hard-coded private image names

* **public teams -- billing API removed from front-end service:**
  public team service types no longer expose seat purchase or checkout helpers;
  team metrics report limits rather than billing metadata

* **public tree -- remove stale backup sources:**
  removed the tracked `frontend/src/pages/signing/index.tsx_orig` backup file
  so old tier-redirection code is not published with the open-source sources

* **public repo -- ignored local helper artifacts documented:**
  `.gitignore` now keeps local commit message drafts and cache Dockerfiles out
  of normal publication unless they are intentionally force-added


### Dependencies

* **cve -- fixed since public `origin/main` 536d312:**
  the public delta from the last pushed release explicitly addresses
  CVE-2026-42504, CVE-2026-27145 and CVE-2026-42507 by moving the Caddy and
  gosu builder toolchains from `golang:1.26.3-alpine` to
  `golang:1.26.4-alpine`; CVE-2026-39824 by pinning
  `golang.org/x/sys@v0.44.0` in the Caddy/gosu Go module metadata; and
  CVE-2026-45149 by moving the backend `brace-expansion` override from
  `>=5.0.5` to `>=5.0.6`

* **backend -- vulnerability override refresh:**
  backend overrides now include `hono>=4.12.21`, `qs>=6.15.2`,
  `brace-expansion>=5.0.6`, `ajv` override alignment, `postman-runtime` jose
  pinning and existing vulnerable transitive pins for tar, multer, minimatch,
  picomatch, validator, node-forge, lodash and related tooling

* **backend -- non-CVE advisory carried into runtime deps:**
  `qs` is now forced to `>=6.15.2` in the backend runtime override as well as
  the docs toolchain; the known `qs.stringify` crash advisory tracked by
  Dependabot `qs#67` has no CVE assigned

* **frontend -- Next/ESLint tooling migration:**
  front-end linting moved from the legacy `.eslintrc.json` to flat
  `eslint.config.mjs`, with `eslint@9`, `eslint-config-next@16.2.6` and
  `@next/eslint-plugin-next@16.2.6`

* **package install policy -- allowed native scripts declared:**
  backend and frontend package manifests now declare explicit `allowScripts`
  entries for required native/build-time packages such as Prisma, sharp,
  argon2, better-sqlite3 and unrs-resolver


### Developer Experience

* **integrations -- publishing documentation:**
  added README and publishing guides for browser extension, Thunderbird,
  Outlook, Google Workspace and desktop Native Messaging distribution

* **bridge -- local development package:**
  added a standalone `bridge/package.json`, Companion README and platform
  registration templates for Chrome/Chromium and Firefox

* **i18n -- public wording expanded:**
  English and French translations now cover WebDAV import, Companion pairing,
  Bridge errors, optional signing key email, public usage wording and team
  limit labels

## [1.22.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.22.2...v1.22.3) (2026-05-23)


### Dependencies

* **cve -- docs: qs>=6.15.2 override (Dependabot qs#67, no CVE assigned):**
  `qs.stringify` crashes with `TypeError` when an array entry is `null` or
  `undefined`, `arrayFormat: "comma"` is used and `encodeValuesOnly` is `true`;
  the exception propagates uncaught and is remotely triggerable via any server-side
  code path serialising user-supplied data through `qs.stringify` with those options;
  `qs` was transitively pinned at `~6.14.0` via `@docusaurus/core 3.9.2` with no
  upstream fix available without an explicit override; added `"qs": ">=6.15.2"` to
  `overrides` in `docs/package.json`; `docs/package-lock.json` regenerated;
  `npm audit` confirms `found 0 vulnerabilities`;
  scope: docs dev tooling only -- docs site not deployed in production


## [1.22.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.21.3...v1.22.2) (2026-05-23)


### Features

* **signing -- eIDAS-compliant PAdES-B-B electronic signature module:**
  complete PDF signing module (EU Regulation 910/2014); backend split into four
  focused services (`SigningService`, `SigningOtpService`, `SigningDownloadService`,
  `SigningE2EService`, `PdfSigningService`); frontend pages `/signing`,
  `/signing/new`, `/signing/[id]`:
  PAdES-B-B cryptographic signature embedded in PDF via P12/PFX certificate;
  AES level (identity check via email OTP + audit trail) and QES level (qualified
  TSP certificate); TSA (Timestamp Authority) for LTV validation configurable via
  `SIGNING_TSA_URL`; multi-signer flow with configurable signing order;
  roles SIGNER / APPROVER / CC; signature field placement (coordinates,
  dimensions, initials, approval, consent notice); signing tokens for external
  signatories without an account (URL token + email OTP); complete audit trail
  (CREATED, SIGNED, REJECTED, COMPLETED, CANCELLED) with IP + User-Agent;
  team integration via `SIGNATURE_REQUEST` events in `TeamAccessLog`;
  actions: cancel, nudge pending signatories, download signed PDF;
  `generate-signing-cert.sh` provided for dev/staging self-signed certificates

* **signing -- PAdES pipeline rewrite (self-contained ByteRange):**
  eliminates `@signpdf/signpdf` runtime dependency; `signPdfWithPadesCms()`
  finds the placeholder via `/<(\x00{1000,})>/`, calculates `ByteRange` from
  bracket positions, patches `/ByteRange` with actual values (space-padded),
  builds PAdES CMS with `signingCertificateV2` (OID 1.2.840.113549.1.9.16.2.47)
  + full cert chain + SHA-256, hex-encodes and writes directly into the PDF
  buffer; only `@signpdf/placeholder-pdf-lib`, `pdf-lib` and `node-forge`
  remain as runtime signing deps

* **signing -- retry-finalize endpoint for stuck documents:**
  new `POST /documents/:id/retry-finalize` (3 calls/hour); lets the creator
  re-trigger server-side PDF finalization for documents stuck in
  `AWAITING_FINALIZATION`

* **signing -- full i18n of statuses, roles and dates:**
  all document statuses (PENDING, VIEWED, SIGNED, PARTIAL, COMPLETED, CANCELLED,
  REJECTED, AWAITING_FINALIZATION) and recipient roles (SIGNER, APPROVER, CC)
  resolved through the i18n system via a `statusKeyMap` lookup; dates formatted
  locale-aware via `Intl.DateTimeFormat`

* **signing -- dual E2E key resolution (team path + share path):**
  signing detail page resolves the AES decryption key via two paths: team
  folder (wrapped team key) or non-team share (share e2e-key endpoint);
  `shareId` only returned to the document creator

* **upload -- File System Access API, streaming progress and cancellation:**
  single-file download streams directly to disk on Chrome/Edge via
  `showSaveFilePicker` + `createWritable`; falls back to Blob accumulation on
  Firefox/Safari; real-time byte-level progress bar driven by a `TransformStream`
  in the response body pipeline; `AbortSignal` cancellation cleans up the
  writable stream and removes the empty stub file

* **upload -- resilient retry for large file uploads:**
  up to 20 retries per chunk (exponential backoff 5s->120s with jitter) + 3
  recovery cycles (2-min pause + counter reset) before giving up -- ~80 total
  attempts per chunk; permanent HTTP errors (4xx) keep the original 5-retry
  limit; user notified via toast when retrying or entering recovery mode

* **preview -- video file preview:**
  video files (`video/*`) previewed via the existing `VideoPreview` component
  in `FileDecider`; non-E2E files streamed natively by the browser with no
  memory overhead; E2E files capped at 100 MB (`VIDEO_PREVIEW_MAX_SIZE_E2E`)
  because `useDecryptedBlobUrl` loads the full file into memory; beyond that
  threshold the preview button is not shown; `doesFileSupportPreview` now accepts
  an optional second argument `{ fileSizeBytes?, isE2EEncrypted? }`

* **auth -- account lockout after 5 consecutive failed login attempts:**
  account locked for 15 minutes; added `failedLoginAttempts Int @default(0)`
  and `lockedUntil DateTime?` to the Prisma `User` model; lock reset on
  successful login; constants `MAX_LOGIN_ATTEMPTS = 5` and
  `LOCKOUT_DURATION_MINUTES = 15`

* **team -- per-member activity and signature visibility permissions:**
  added `canViewActivity` and `canViewSignatures` booleans to `TeamMember`
  (Prisma schema); admins toggle per member via the member actions menu;
  backend enforcement in `getTeamDocuments()` (403 if `canViewSignatures` is
  false); frontend: conditional rendering of `Tabs.Tab` + `Tabs.Panel`

* **team -- per-folder download and delete granular permissions:**
  added `canDownload` and `canDelete` booleans to `TeamFolderAccess` (Prisma
  schema, default `true`); configurable per member per folder via two `Switch`
  controls in the access management modal; folder detail page disables action
  buttons when flags are `false`; `setFolderAccess` forces both flags to `false`
  when `permission=NONE`

* **team/settings -- mobile responsive member list:**
  member table switches to card layout on screens narrower than 680 px

* **self-hosted -- full feature defaults for all users:**
  all users receive the open collaboration feature set; no commercial endpoints
  and no upload size or expiration limits unless configured via environment
  variables; `showHomePage` now defaults to `true`; admin UI no longer shows
  renewal metadata


### Bug Fixes

* **upload -- S3 multipart TTL extended from 30 min to 60 min:**
  previous TTL could expire during the client exponential-backoff retry cycle
  (up to 38 min); raised to 60 min to cover the full client retry window

* **upload -- NoSuchUpload detection and clean-restart signal:**
  `isS3UploadGone()` in `s3.service.ts` detects `NoSuchUpload` / HTTP 404;
  `upload-worker.js` signals a full restart from chunk 0 on "session not found"
  and "completion failed" HTTP 500 messages

* **upload -- HTTP 503 short backoff capped at 30 s:**
  NestJS 503 uses short exponential backoff (5s-10s-20s-30s cap) instead of
  120 s, since the S3 multipart session remains alive during NestJS restarts

* **upload -- team E2E key unwrap failure no longer crashes upload:**
  when the team key cannot be unwrapped (new device, regenerated user key),
  upload continues without E2E and shows an error toast; previously crashed or
  fell back to the personal user key

* **upload -- CompleteMultipartUpload/Abort race condition:**
  on `CompleteMultipartUpload` failure the session is aborted to free S3
  resources and the client is signaled to restart from chunk 0; prevents
  duplicate objects if Complete succeeded but the response was lost in transit

* **upload -- recovery pause reduced from 2 min to 1 min**

* **signing -- recipient lookup by email when `userId` is absent:**
  `getDocumentForUser` now matches recipients by email address in addition to
  `userId`, fixing cases where recipients added by email could not see documents

* **signing -- `shareId` only exposed to the document creator**

* **share -- admin users no longer capped by global `maxExpiration`:**
  when `planMaxExpirationDays === 0` (unlimited), added explicit unlimited case
  in validation cascade; global `share.maxExpiration` config no longer applies
  to authenticated users with unlimited access

* **robots.txt -- explicit Allow for `/auth/signIn/` and `/auth/signUp/`:**
  prevents bots from treating authentication pages as disallowed

* **migration -- Prisma chain repaired (non-destructive, no data loss):**
  removed `20260522150000_remove_saas_fields` which always failed on both
  fresh installs and upgrades (legacy compatibility fields already handled by
  `20260512125117`, Team not yet created); commercial columns are removed
  directly from source migrations instead; the Docker entrypoint now
  automatically detects the stuck FAILED record in `_prisma_migrations` and
  marks it as `rolled_back_at` before `prisma migrate deploy` runs -- existing
  production databases upgrade without any manual intervention or data loss


### Security

* **CRITICAL -- auth bypass on LDAP authentication (CWE-287):**
  missing `await` before `ldapService.authenticate()` in `auth.service.ts`
  caused the promise to always evaluate as truthy, allowing any LDAP user to
  bypass password validation entirely; added `await`

* **CRITICAL -- path traversal in local file storage (CWE-23):**
  `getFileByKey()` and `storeFileByKey()` in `local.service.ts` did not
  sanitise the key parameter; replaced with UUID format validation + allowlist
  path construction

* **CRITICAL -- reset password token expiry not enforced (CWE-613):**
  `resetPassword()` in `auth.service.ts` was not verifying token expiration;
  added expiry check, wrapped in `prisma.$transaction()`, and invalidated all
  existing sessions on success

* **CRITICAL -- invitation access bypass (CWE-863):**
  legacy access checks allowed any user with a PENDING team invitation to pass
  gated team routes; removed the `pendingInvite` lookup block -- only active
  team members now get elevated access

* **HIGH -- JWT decode bypass in signOut (CWE-347):**
  `jwtService.decode()` (no signature verification) was used as fallback when
  `verify()` failed, allowing an attacker to forge a token with an arbitrary
  `refreshTokenId` and delete another user's refresh token; replaced with
  `jwtService.verify(token, { ignoreExpiration: true })`

* **HIGH -- refresh token rotation to prevent replay attacks (CWE-613):**
  tokens are now rotated on each use; old token deleted and a new pair
  (access + refresh) returned

* **HIGH -- login token invalidation on new sign-in (CWE-384):**
  `deleteMany()` before token creation in `signIn()` to prevent session
  fixation

* **HIGH -- security headers via helmet v7 (OWASP A05):**
  added `helmet` to `main.ts` with CSP, HSTS, X-Content-Type-Options,
  X-Frame-Options and Referrer-Policy

* **HIGH -- cookie `sameSite` raised to `"strict"` (CWE-352):**
  `access_token` and `refresh_token` changed from `"lax"` to `"strict"` to
  prevent CSRF attacks on same-site endpoints

* **HIGH -- global `ValidationPipe` with `whitelist: true` (OWASP A03):**
  strips unexpected DTO fields globally -- mass assignment protection

* **HIGH -- `HttpOnly` flag missing on `access_token` expiration cookie (OWASP A05):**
  `signOut` and `deleteCurrentUser` now set `access_token` with `httpOnly: true`;
  `sameSite` raised to `"strict"` on `deleteCurrentUser`

* **HIGH -- Caddy `trusted_proxies` restricted from `0.0.0.0/0` (CWE-291):**
  restricted to loopback + RFC-1918 ranges (`127.0.0.0/8 10.0.0.0/8
  172.16.0.0/12 192.168.0.0/16`); prevents `X-Forwarded-For` IP spoofing

* **HIGH -- OTP pepper runtime crash in `signing-otp.service.ts`:**
  `configService.get("general.secret")` does not exist in config seed; `get()`
  throws before the `||` fallback executes, crashing every OTP send/verify
  call; replaced with `process.env.OTP_PEPPER || configService.get("internal.jwtSecret")`

* **HIGH -- Swagger bearer token strict equality (CWE-697):**
  replaced `==` with `===` in Swagger auth middleware

* **MEDIUM -- `setFolderAccess` contradictory permission state (CWE-285):**
  `canDownload` and `canDelete` could be set to `true` alongside
  `permission=NONE`; added server-side validation forcing both flags to `false`
  when permission is `NONE`

* **MEDIUM -- signing DTO hardening + `shareId` validator fix:**
  added `@MaxLength` on all text fields, `@ArrayMaxSize` on recipients/fields,
  `@Matches(/^\d{6}$/)` on OTP, `@IsISO8601` on `expiresAt`; fixed `@IsUUID`
  on `shareId` (share IDs are alphanumeric, not UUID) to
  `@Matches(/^[a-zA-Z0-9_-]+$/) @Length(3, 50)` -- was rejecting every signing
  request

* **MEDIUM -- `TypeError` 500 on unauthenticated `user.controller.ts` calls:**
  `JwtGuard` falls back to `allowUnauthenticatedShares` when auth fails, letting
  anonymous requests through with `user = undefined`; added
  `if (!user?.id) throw new UnauthorizedException()` guard on
  `updateCurrentUser`, `deleteCurrentUser`, `setEncryptionKey`,
  `removeEncryptionKey`, `verifyEncryptionKey`, `setWrappedKey`,
  `listWrappedKeys`, `removeWrappedKey`

* **MEDIUM -- `NotFoundException` log spam on deleted shares in signing:**
  `getEncryptedReverseShareKey` returns `null` instead of throwing, eliminating
  spurious 500 stack traces in logs

* **MEDIUM -- filename sanitization in `downloadDecryptedBlob`:**
  strips path separators and null bytes from server-provided filename before
  setting `a.download`

* **MEDIUM -- `scripts/tsconfig.json` invalid include glob (CWE-23):**
  `"include": ["/**/*.ts"]` referenced the filesystem root; fixed to
  `"./**/*.ts"`; `"moduleResolution"` updated to `"node16"`


### Dependencies

* **cve:** Caddy upgraded from v2.11.2 to v2.11.3 --
  CVE-2026-45135 (HIGH -- FastCGI `splitPos` unsafe Unicode, allows non-PHP
  file execution),
  CVE-2026-45692 (MEDIUM -- Admin `/config` API authorization bypass via array
  index),
  GHSA-gx7w-56w6-g48x (MEDIUM -- PKI endpoint prefix-based path matching bypass)

* **cve:** `qs>=6.15.2` and `brace-expansion>=5.0.6` in npm overrides --
  `qs` bumped from `^6.14.1` to `>=6.15.2` (CVE via body-parser);
  `brace-expansion` bumped from `>=5.0.5` to `>=5.0.6`
  (CVE-2026-45149 -- DoS via large numeric ranges);
  `npm install` confirms `found 0 vulnerabilities`

* **cve:** `brace-expansion>=5.0.6` in Docker npm-bundled dependencies --
  npm CLI bundles its own `minimatch` -> `brace-expansion` tree outside of
  project-level overrides; tarball-replacement in `Dockerfile` and
  `Dockerfile.full-build` updated from `5.0.5` to `5.0.6` (CVE-2026-45149)


## [1.21.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.21.2...v1.21.3) (2026-05-12)


### Dependencies

* **cve:** add `axios` >=1.16.0 override in all frontend packages to force
  transitive dependencies to resolve the patched version and fix
  CVE-2026-42035 (HTTP Response Splitting, CVSS 9.1, CRITICAL),
  CVE-2026-42264 (Prototype Pollution, CVSS 9.1, CRITICAL),
  CVE-2026-42033 (Prototype Pollution, CVSS 9.1, CRITICAL),
  CVE-2026-42044 (Improperly Controlled Object Modification, CVSS 8.3, HIGH),
  CVE-2026-42039 (Uncontrolled Recursion, CVSS 8.7, HIGH),
  CVE-2026-42038 (SSRF, CVSS 6.9, MEDIUM),
  CVE-2026-42043 (Incomplete Input Validation, CVSS 6.3, MEDIUM),
  CVE-2026-42041 (Prototype Pollution, CVSS 6.3, MEDIUM),
  CVE-2026-42042 (Sensitive Information Leak, CVSS 5.3, MEDIUM),
  CVE-2026-42037 (CRLF Injection, CVSS 6.9, MEDIUM),
  CVE-2026-42034 (DoS, CVSS 6.9, MEDIUM),
  CVE-2026-42040 (Improper Output Escaping, CVSS 6.3, MEDIUM),
  CVE-2026-42036 (DoS, CVSS 6.9, MEDIUM)
* **cve:** pin `next` to 16.2.6 in all frontend packages to fix
  CVE-2026-45109 (Authentication Bypass, CVSS 8.7, HIGH -- requires 16.2.6),
  CVE-2026-23870 (DoS, CVSS 8.7, HIGH),
  CVE-2026-44574 (Authentication Bypass, CVSS 8.6, HIGH),
  CVE-2026-44578 (SSRF, CVSS 7.7, HIGH),
  CVE-2026-44579 (DoS, CVSS 8.7, HIGH),
  CVE-2026-44575 (Authentication Bypass, CVSS 8.7, HIGH),
  CVE-2026-44577 (DoS, CVSS 8.2, HIGH),
  CVE-2026-44573 (Incorrect Authorization, CVSS 8.2, HIGH),
  CVE-2026-44576 (Interpretation Conflict, CVSS 6.3, MEDIUM),
  CVE-2026-44580 (XSS, CVSS 5.1, MEDIUM),
  CVE-2026-44572 (Extraneous Data Acceptance, CVSS 6.3, MEDIUM),
  CVE-2026-44582 (Weak Hash, CVSS 6.3, MEDIUM),
  CVE-2026-44581 (XSS, CVSS 2.3, LOW)


## [1.21.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.21.1...v1.21.2) (2026-05-12)


### Bug Fixes

* **frontend:** maintenance.tsx compile error -- `theme.spacing.xl * 2` is not
  valid with Mantine v6 CSSObject typing; replaced with
  `calc(${theme.spacing.xl} * 2)`
* **backend:** Prisma 7 changed the P2002 unique constraint error shape --
  `e.meta.target[0]` (Prisma 6) replaced with
  `(e.meta?.constraint as any)?.fields?.[0]` with fallback to
  `(e.meta?.target as any)?.[0]` and `"field"` in auth.service.ts and
  user.service.ts (4 occurrences total)
* **frontend:** axios interceptor in api.service.ts compared
  `original.url !== "/auth/signIn"` but axios stores the path without a
  leading slash; changed to `.includes("auth/signIn")` and
  `.includes("auth/token")` to prevent spurious token-refresh attempts on
  login 401 responses
* **frontend:** logo link in Header.tsx caused a navigation flash for
  authenticated users -- `href="/"` redirects to `/upload` for logged-in
  users; changed to `href={user ? "/upload" : "/"}`
* **frontend:** `<Notifications>` in _app.tsx was missing
  `position="bottom-right"` -- toasts appeared at the default top position
* **frontend:** `<strong>` tags inside `<FormattedMessage>` in the E2E confirm
  modals (account/index.tsx) rendered as literal text -- added
  `values={{ strong: (chunks) => <strong>{chunks}</strong> }}`
* **frontend:** sign-in error toast displayed the raw English backend message
  instead of a translated string -- replaced `toast.axiosError` with
  `toast.error(t("signIn.notify.error"))` and added `signIn.notify.error`
  to all locale files


### Dependencies

* **go:** bump Go 1.26.2 -> 1.26.3 in all Docker build stages to fix
  CVE-2026-33811 (HIGH), CVE-2026-33814 (HIGH), CVE-2026-39820 (HIGH),
  CVE-2026-39836 (HIGH), CVE-2026-42499 (HIGH),
  CVE-2026-39823 (MEDIUM), CVE-2026-39825 (MEDIUM), CVE-2026-39826 (MEDIUM)
* **cve:** bump `next` to 16.2.6 in frontend (security and compatibility)
* **cve:** bump `axios` to ^1.16.0 in frontend; add `axios` >=1.16.0 override
  in backend to fix CVE-2025-27152 (SSRF via absolute URL bypass, HIGH)
* **cve:** add `hono` >=4.12.18 and `@hono/node-server` >=1.19.13 overrides
  in backend (path-handling security fixes)
* **cve:** add `multer` ^2.1.0 override in backend
  (DoS / prototype pollution fix)
* **cve:** add `path-to-regexp` >=8.4.0 override in backend to fix
  CVE-2024-45296 (ReDoS via backtracking, CVSS 7.5, HIGH)
* **cve:** add `semver` ^7.5.4 override in backend to fix
  CVE-2022-25883 (ReDoS via untrusted version string, CVSS 7.5, HIGH)
* **cve:** add `word-wrap` ^1.2.4 override in backend to fix
  CVE-2023-26115 (ReDoS, CVSS 7.5, HIGH)
* **cve:** add `minimatch` ^10.2.3 override in backend to fix
  CVE-2022-3517 (ReDoS, CVSS 7.5, HIGH)
* **cve:** add `qs` ^6.14.1 override in backend to fix
  CVE-2022-24999 (Prototype Pollution, CVSS 7.5, HIGH)
* **cve:** add `tough-cookie` ^4.1.3 override in backend to fix
  CVE-2023-26136 (Prototype Pollution, CVSS 9.8, CRITICAL)
* **cve:** add `serialize-javascript` ^7.0.3 override in backend/frontend to
  fix CVE-2020-7660 (XSS via code injection, CRITICAL)
* **cve:** add `lodash` ^4.18.1 override in backend to fix
  CVE-2021-23337 (Command Injection, CVSS 7.2, HIGH) and
  CVE-2020-8203 (Prototype Pollution, CVSS 7.4, HIGH)
* **cve:** add `handlebars` ^4.7.8 override in backend to fix
  CVE-2021-23369 (RCE via template injection, CVSS 9.8, CRITICAL) and
  CVE-2021-23383 (Prototype Pollution, CVSS 9.8, CRITICAL)
* **cve:** add `minimist` ^1.2.8 override in backend to fix
  CVE-2021-44906 (Prototype Pollution, CVSS 9.8, CRITICAL)
* **cve:** add `async` ^3.2.6 override in backend to fix
  CVE-2021-43138 (Prototype Pollution, CVSS 7.8, HIGH)
* **cve:** add `underscore` ^1.13.8 override in backend to fix
  CVE-2021-23358 (Arbitrary Code Execution via template, CVSS 8.8, HIGH)
* **cve:** add `marked` ^4.3.0 override in backend (XSS in markdown parsing)
* **cve:** add `validator` ^13.15.22 override in backend
* **cve:** add `node-forge` ^1.3.2 override in backend
  (multiple: weak PRNG, LDAP injection)
* **cve:** add `jose` ^4.15.5 override in backend
  (JWT algorithm confusion hardening)
* **cve:** add `tar` ^7.5.11 override in backend; ^7.5.10 in frontend
* **cve:** add `diff` ^8.0.3, `picomatch` >=4.0.4, `brace-expansion` >=5.0.5
  overrides in backend and frontend
* **cve:** add `glob` ^10.5.0, `jws` ^3.2.3, `ip-address` >=10.1.1,
  `fast-uri` >=3.1.2, `fast-xml-builder` >=1.1.7, `effect` ^3.20.0,
  `defu` >=6.1.5, `crypto-js` ^4.2.0, `flatted` ^3.4.0,
  `file-type` ^21.3.2 overrides in backend


## [1.21.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.21.0...v1.21.1) (2026-04-25)


### Bug Fixes

* **docker:** copy `frontend/package.json` and `frontend/package-lock.json` into
  the runtime image so Snyk container scans resolve the correct dependency tree


### Dependencies

* **cve:** bump `fast-xml-parser` override 5.6.0 -> 5.7.2 in backend to fix
  CVE-2023-26920: Prototype pollution (parser)
  CVE-2023-34104: ReDoS (parser)
  CVE-2026-27942: Stack overflow in XMLBuilder with preserveOrder
  CVE-2026-25896: Entity encoding bypass via regex in DOCTYPE entities
* **cve:** add `postcss` >= 8.5.10 override in frontend to fix
  CVE-2026-41305 / SNYK-JS-POSTCSS-16189065 (XSS, Medium)
* bump `otplib` to ^13.0.0 (v13 API migration completed in 1.21.0)


## [1.21.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.20.0...v1.21.0) (2026-04-24)


### Features

* **download:** add HTTP 206 Partial Content (Range request) support for file
  downloads -- enables resume on interrupted downloads and improves
  compatibility with download managers and mobile browsers
* **s3:** paginate `ListObjectsV2` in `deleteAllFiles()` to correctly handle
  shares with more than 1000 objects
* **s3:** abort in-progress S3 multipart uploads when deleting all files for a
  share
* **s3:** add `cleanupStaleS3Multiparts()` cron job (every 6 hours) to purge
  abandoned multipart uploads older than 1 hour
* **s3:** `cleanupAbandonedUploads()` now sends `AbortMultipartUploadCommand`
  to S3/MinIO so uploaded parts are actually freed on the bucket
* **push:** add `TTL: 86400` and `urgency: "normal"` to web push notifications
  for better delivery reliability
* **upload:** add `POST /probe` bandwidth probe endpoint for adaptive upload
  chunk sizing
* **shares:** add bulk selection with select-all checkbox and bulk delete for
  My Shares and Reverse Shares (mobile + desktop)
* **middleware:** cache backend config for 60 seconds to avoid per-request
  fetch overhead, with try/catch fallback on previous cache


### Bug Fixes

* **download:** set `Content-Type: application/octet-stream` for attachment
  downloads -- prevents intermediary proxies / WAFs from inspecting, buffering,
  or compressing large response bodies (fixes 0-byte downloads on files with
  `application/json` or other inspectable MIME types)
* **download:** apply CSP `sandbox` header only on inline preview responses --
  setting it on fetch()-initiated download responses caused WebKit (Safari/iOS)
  to abort the stream mid-transfer
* **download:** add `Accept-Ranges: bytes` and `Cache-Control: no-transform`
  headers to all file responses
* **download:** use numeric `Content-Length` instead of string
* **jobs:** fix delete order in `deleteUnfinishedShares()` -- delete files from
  storage first, then remove the database record (previously inverted, leaving
  orphaned files on disk/S3)
* **jobs:** add type-safe `(e as Error).message` casts in catch blocks
* **jobs:** wrap `deleteAllFiles` in try/catch inside `deleteUnfinishedShares`
  so a single failing share does not abort cleanup of remaining shares
* **push:** clean up stale push subscriptions on `EPROTO`, `ECONNREFUSED`,
  `ECONNRESET`, `ETIMEDOUT`, and `ERR_SSL_WRONG_VERSION_NUMBER` errors --
  prevents log spam from permanently unreachable push endpoints
* **preview:** disable video file preview -- video files are no longer offered
  for inline preview as browser video players cause excessive memory usage and
  streaming issues with encrypted files
* **caddy:** add `transport http { flush_interval -1 }` to the trust-proxy
  Caddyfile for `/api/*` -- forces Caddy to flush every write immediately,
  preventing internal buffering that could stall large file downloads
* **share:** reset `createdAt` to `new Date()` in `revertComplete()` so shares
  being edited are not incorrectly deleted by the unfinished-shares cron job
* **auth:** filter 401 on `/auth/token` (access token refresh) and 403
  Forbidden resource responses in the aborted-request exception filter to
  prevent noisy Sentry/log entries for expected auth flows


### Improvements

* **auth:** migrate TOTP implementation from otplib v12 to v13 API --
  `generateSecret`, `verify`, `generateURI` named imports
* **dayjs:** use named locale imports instead of side-effect imports to prevent
  bundler tree-shaking; pass locale objects directly to `dayjs.locale()`
* **ui:** update copy-link icon from `TbLink` to `TbCopy` with teal/grape
  color scheme for improved visual consistency


### Dependencies

* bump `@prisma/client` and `prisma` to ^7.8.0
* bump `uuid` to ^14.0.0
* bump `otplib` to ^13.0.0
* bump `fast-xml-parser` to 5.6.0
* add `postinstall` script for `prisma generate`

(https://github.com/Simthem/PrivCloud_Sharing/compare/v1.19.1...v1.20.0) (2026-04-15)


### Build

* **docker:** compile Node.js 24 from source with `--shared-openssl` so the
  runtime links dynamically against OpenSSL 3.6.2 instead of the statically
  bundled OpenSSL 3.5.x -- this is the primary fix for CVE-2026-2673
* **docker:** compile OpenSSL 3.6.2 from the `openssl-3.6` branch (commit
  2157c9d8) in a dedicated multi-stage `openssl-builder` -- the resulting
  library is shared by Node and any native addon that needs TLS
* **docker:** compile gosu from source with Go 1.26.2-alpine -- eliminates 54
  Go stdlib CVEs inherited from the Debian gosu binary (built with Go 1.19.8)
* **docker:** compile Caddy 2.11.2 from source with Go 1.26.2-alpine, force
  patched Go dependencies (golang.org/x/net@latest, grpc@v1.79.3,
  certificates@v0.30.2, pgx/v5@v5.9.0, go-jose/v3@v3.0.5, go-jose/v4@v4.1.4,
  goldmark@v1.7.17, bbolt pinned to cae11e991754, otel@v1.43.0)
* **docker:** switch runner base image from `debian:bookworm-slim` to
  `debian:trixie-slim` (Debian 13) -- fixes ~86 system-level CVEs in glibc,
  zlib, ncurses, systemd, util-linux, libpam, gpgv
* **docker:** harden runner by stripping bash, ncurses, tar, e2fsprogs, mount,
  util-linux, perl-base, gpgv, apt, dpkg after installation
* **docker:** add `APT_CACHE_BUST` build arg to force-invalidate the apt cache
* **docker:** replace vulnerable npm packages in the npm bundle via direct
  tarball overwrite -- minimatch@latest (CVE-2026-27903/04), tar@latest
  (GHSA-qffp-2rhf-9h96), picomatch@4.0.4 (CVE-2026-33671/CVE-2026-33672),
  brace-expansion@5.0.5 (CVE-2026-33750)
* **docker:** overwrite `next/dist/compiled/picomatch/` in the Next.js
  standalone output with picomatch 4.0.4 + post-build verification check
* **docker:** add npm override for `path-to-regexp >= 8.4.0`
  (CVE-2026-4926/CVE-2026-4923)
* **docker:** move healthcheck into the Dockerfile (node fetch-based) --
  the runner image no longer ships curl
* **docker:** remove docker-compose healthcheck (now in Dockerfile)
* **caddy:** add `response_header_timeout 600s`, `read_buffer 1mb`,
  `write_buffer 512kb` for large upload/download support
* **caddy:** strip `Server` and `Via` response headers (information leak)
* **caddy:** fix `localhost` -> `127.0.0.1` in Caddyfile patcher -- resolves
  IPv6 issue where `localhost` resolves to `::1` but NestJS listens on IPv4
* **caddy:** add `trust-proxy` extension to the Caddyfile
* **frontend:** disable gzip compression in Next.js (`compress: false`) --
  delegate to the reverse proxy for better performance
* **frontend:** enable `optimizePackageImports` for react-icons, dayjs,
  @tanstack/react-query
* **frontend:** lazy-load all 28 i18n locale files via dynamic `import()`
  instead of static bundling -- reduces initial page weight
* **frontend:** lazy-load ReactQueryDevtools and Footer via `next/dynamic`
* **frontend:** add `Cache-Control: max-age=31536000, immutable` for `/img/*`
  and `/_next/static/*`
* **backend:** activate `rawBody: true` in NestJS for the re-encryption
  endpoint
* **backend:** set adaptive body-parser limit to
  `Math.max(chunkSize, 200_000_000) + 128` to support variable chunk sizes
* **backend:** add global `AbortedRequestFilter` to handle client-aborted
  requests cleanly without spamming error logs


### Features

* **e2e:** add file re-encryption endpoint `PUT /shares/:shareId/files/:fileId/reencrypt`
  -- when a user rotates their E2E key, each file can be re-encrypted
  server-side without downloading/re-uploading the full content.  Includes
  backend controller, service, and local/S3 storage implementations
* **e2e:** add `ReencryptModal` -- a frontend modal that orchestrates bulk
  re-encryption of all files in a share after key rotation
* **e2e:** add `E2EKeyPrompt` -- auto-prompt the user when the server holds
  an E2E key but local sessionStorage is empty (e.g. new browser/tab)
* **e2e:** add streaming decryption via `decryptStream()` async generator --
  processes large E2E files in constant memory instead of loading the entire
  file into RAM
* **e2e:** add `decryptFileAuto()` -- tries single-block mode first for files
  under 200 MB, then auto-detects the correct chunk size by probing 5 to
  200 MB candidates.  Fixes decryption failures when the chunk size changed
  between upload versions
* **e2e:** add `computeKeyHashFromEncoded()` with userId parameter to avoid
  cross-user hash collisions
* **sskr:** add SSKR key recovery (Shamir Secret Sharing) -- `SSKRGenerateModal`
  lets the user split their E2E key into N shards with a configurable
  threshold.  `combineShards()` reconstitutes the key from the minimum number
  of shards
* **download:** add client-side ZIP generation with `fflate` for E2E shares --
  `downloadAllAsZipE2E()` decrypts each file in-memory and packs them into a
  ZIP on the client side.  Replaces the removed `file-saver` dependency
* **download:** add `downloadSelectedAsZipE2E()` and `downloadSelectedAsZip()`
  for multi-file selection scenarios in `FileList`
* **upload:** add adaptive chunk sizing -- the upload client measures real-time
  bandwidth and dynamically adjusts chunk size between 5 and 200 MB.  The
  backend accepts a `clientChunkSize` field clamped to 1-200 MB
* **upload:** add SafeLine WAF 468 challenge handling in the Axios interceptor
  -- detects the anti-bot challenge, pauses uploads, shows a notification,
  and retries transparently after challenge completion
* **ui:** add multi-file selection in `FileList` -- checkboxes, select-all,
  grouped actions (download as zip, delete selected).  ~396 new lines
* **share:** add `previewEnabled` flag on shares (backend DTO + frontend type)
* **share:** add `getForOwner()` endpoint in share service -- owner-specific
  read that ignores `uploadLocked` during editing
* **share:** add `encryptedReverseShareKey` field to `updateReverseShare` DTO
  -- allows updating the E2E key of a reverse share via PATCH
* **user:** expose `createdAt` in `UserDTO`
* **email:** add `{name}` (title) and `{desc}` (description) template
  variables in `config.example.yaml`
* **i18n:** add ~90 new keys for E2E recovery, SSKR, SafeLine WAF challenge,
  re-encryption, key import/export (en-US + fr-FR)
* **i18n:** add lazy locale loading via `loadLocaleMessages()` with
  `setActiveMessages()` / `getActiveMessages()` global cache for
  `translateOutsideContext`
* **seo:** switch robots meta from `noindex` to `index, follow`
* **seo:** add `robots.txt` and `sitemap.xml`
* **html:** detect language dynamically from cookie or Accept-Language header
  in `_document.tsx` instead of hardcoding `fr`
* **ui:** use fluid container (no padding) on the home page
* **ui:** fix Mantine Select / NativeSelect / MultiSelect text contrast in
  dark mode


### Bug Fixes

* **auth:** the logout handler in `user.controller.ts` sent the literal string
  `"accessToken"` instead of an empty string when clearing the cookie -- the
  browser kept a non-empty cookie that confused the `logged_in` check
* **auth:** `getCurrentUser` now reads the `logged_in` cookie instead of
  `access_token` -- since `access_token` is now httpOnly, the frontend cannot
  read it directly
* **auth:** `createShare.guard.ts` returns 401 instead of 403 when the JWT is
  present but expired, allowing the client to refresh transparently
* **auth:** `JwtStrategy.validate()` now throws `UnauthorizedException` if the
  user has been deleted -- prevents access with a valid JWT for a removed
  account
* **auth:** SSR `getInitialProps` skips the refresh API call if no `logged_in`
  cookie is present -- avoids unnecessary 401s on anonymous page loads
* **auth:** disable automatic token refresh while an upload is active to
  prevent SafeLine WAF from killing the connection mid-transfer
* **auth:** raise consecutive-failure threshold -- the app no longer force-logs
  out the user after 2 refresh failures if an upload is active
* **auth:** reduce the client-side refresh interval from 10 s to 60 s -- the
  cookie-existence check is free
* **security:** `shareSecurity.guard.ts` error message changed from
  `"share_token_required"` to `"share_password_required"` to avoid confusion


### Security

* **cve-2026-2673** (HIGH): OpenSSL 3.5.0-3.5.5 / 3.6.0-3.6.1 --
  compile OpenSSL 3.6.2 from source
* **cve-2026-30851** (HIGH): Caddy < 2.11.2 -- upgrade to 2.11.2
* **cve-2026-30852** (MEDIUM): Caddy < 2.11.2 -- upgrade to 2.11.2
* **cve-2026-27141**: golang.org/x/net -- force @latest in Caddy build
* **cve-2026-27142, cve-2026-25679, cve-2026-27139**: Go stdlib -- Go 1.26.2
* **cve-2026-32280** (HIGH): Go stdlib -- Go 1.26.2
* **cve-2026-32282** (HIGH): Go stdlib -- Go 1.26.2
* **cve-2026-32281** (MEDIUM): Go stdlib -- Go 1.26.2
* **cve-2026-32288, cve-2026-32289** (MEDIUM): Go stdlib -- Go 1.26.2
* **cve-2026-32283, cve-2026-33810**: Go stdlib -- Go 1.26.2
* **cve-2026-27171** (MEDIUM): zlib 1.3.1-r2 (Alpine) -- apk upgrade
* **cve-2026-33186** (CRITICAL 9.1): google.golang.org/grpc < 1.79.3 --
  force grpc@v1.79.3
* **ghsa-q4r8-xm5f-56gw** (CRITICAL): smallstep/certificates < 0.30.2 --
  force certificates@v0.30.2
* **cve-2026-30836** (HIGH 7.8): smallstep/certificates -- same fix
* **cve-2026-34986** (HIGH 8.7): go-jose v3/v4 -- force v3@v3.0.5, v4@v4.1.4
* **cve-2026-33816** (HIGH 8.7): pgx/v5 < 5.9.0 -- force pgx/v5@v5.9.0
* **cve-2026-33815** (HIGH 8.2): pgx/v5 -- same fix
* **cve-2026-33817** (MEDIUM 6.9): bbolt -- pin to commit cae11e991754
* **snyk** (HIGH x4): go.opentelemetry.io/otel < 1.43.0 -- force @v1.43.0
* **snyk** (MEDIUM): goldmark XSS < 1.7.17 -- force @v1.7.17
* **cve-2026-27903, cve-2026-27904**: npm minimatch -- tarball replacement
* **ghsa-qffp-2rhf-9h96**: npm tar path traversal -- tarball replacement
* **cve-2026-33671** (HIGH): picomatch < 4.0.4 -- tarball + Next.js patch
* **cve-2026-33672** (MEDIUM): picomatch -- same fix
* **cve-2026-33750** (MEDIUM): brace-expansion 5.0.4 ReDoS -- tarball 5.0.5
* **cve-2026-4926, cve-2026-4923**: path-to-regexp 8.3.0 -- npm override
* **cookies:** add `httpOnly: true` to the `access_token` cookie -- prevents
  client-side JS from reading the JWT (XSS mitigation)
* **cookies:** add `sameSite: "lax"` to all auth cookies on logout
* **sw.js:** add origin validation on `message` events -- reject messages
  from foreign origins
* **files:** force `Content-Disposition: attachment` for dangerous MIME types
  (SVG, HTML, XML) to prevent inline rendering (XSS via uploaded files)
* **rate-limit:** reduce auth endpoint throttle from 20 to 10 requests
* **rate-limit:** file upload is no longer exempt from rate limiting --
  capped at 5000 requests per hour
* **upload:** add server-side quota enforcement (`maxShareSize`) in
  `FileService.create()` -- previously missing for S3 storage
* **files:** add CWE-23/CWE-73 filename sanitization in `file.service.create()`
  -- reject `..`, `/`, `\`, `\x00`, enforce max length 255
* **username:** switch regex to `^[\p{L}\p{N}_.]*$` (Unicode-aware) for
  proper international character support while keeping validation strict
* **next.config.js:** add security headers -- `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` (camera, microphone, geolocation denied)
* **next.config.js:** disable `X-Powered-By` header


### Dependencies

* **frontend:** upgrade `next` 16.2.1 -> 16.2.3
* **frontend:** upgrade `axios` ^1.7.7 -> ^1.15.0
* **frontend:** add `fflate` ^0.8.2 (client-side ZIP, replaces file-saver)
* **frontend:** remove `file-saver` ^2.0.5
* **frontend:** move `@tanstack/react-query-devtools` from dependencies to
  devDependencies
* **frontend:** upgrade `follow-redirects` 1.15.11 -> 1.16.0 (transitive)
* **backend:** upgrade `@nestjs/core` ^11.1.17 -> ^11.1.18
* **backend:** upgrade `@prisma/adapter-better-sqlite3` ^7.6.0 -> ^7.7.0
* **backend:** upgrade `@prisma/client` ^7.6.0 -> ^7.7.0
* **backend:** upgrade `prisma` ^7.6.0 -> ^7.7.0
* **backend:** remove `@nestjs/config` ^4.0.2
* **backend:** remove `passport-local` ^1.0.0
* **backend:** remove `rimraf` ^6.0.1
* **backend:** remove devDependencies: `@nestjs/testing`, `@types/better-sqlite3`,
  `@types/cron`, `@types/supertest`


### Code Quality

* **i18n:** translate all remaining French code comments to English


## [1.19.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.19.0...v1.19.1) (2026-04-05)


### Bug Fixes

* **backend:** add `esModuleInterop: true` to backend `tsconfig.json`
  and convert all callable/constructable namespace imports (`import *
  as X`) to default imports (`import X`) -- without `esModuleInterop`
  the compiled JS emits `X.default` which crashes at runtime on
  CommonJS modules.  Affected packages: `moment` (9 files),
  `archiver` (2 files), `qrcode-svg`, `clamscan`, `sharp`,
  `cookie-parser`

* **security:** sanitize `buildKeyFragment()` against DOM-based XSS
  (CWE-79) -- validate the encoded key matches strict base64url format
  (`/^[A-Za-z0-9_-]+$/`) before interpolating it into the URL fragment.
  A corrupted localStorage value is now silently ignored instead of
  being injected into the DOM via `copyToClipboard` or QR code modal


## [1.19.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.18.3...v1.19.0) (2026-04-05)


### Features

* **ui:** add QR code button to share links and reverse share links --
  a new QR code icon appears next to every link field (completed upload
  modal, reverse share created modal, share info modal) and in the
  action columns of the shares and reverse shares tables.  Clicking it
  opens a modal with a scannable QR code that points directly to the
  share or reverse share upload page.  Works with E2E-encrypted shares
  (the key fragment is embedded in the URL).  Uses `qrcode.react` for
  client-side SVG generation -- no external service involved


### Bug Fixes

* **ui:** fix QR code not scannable in dark mode -- the SVG had a
  transparent background, making black modules invisible on dark
  backgrounds.  Force explicit white background and black foreground,
  add quiet-zone margin via `marginSize`, raise error correction to
  "H" for better scan reliability.  Also display the encoded URL below
  the QR code with a copy button

* **ui:** fix share info modal link missing E2E key fragment -- the
  link displayed in the share informations modal did not include the
  encryption key hash, making it useless for E2E-encrypted shares.
  Now builds the link with `buildKeyFragment()` when the share is
  E2E-encrypted, consistent with all other link generation points

* **ui:** fix clipboard copy buttons not working inside iframes --
  `navigator.clipboard.writeText()` silently fails in iframe contexts
  that lack the `clipboard-write` Permissions-Policy.  Replaced all
  `useClipboard` (Mantine) and `CopyButton` usages with a custom
  `copyToClipboard` utility that tries the modern Clipboard API first,
  then falls back to legacy `document.execCommand("copy")` via a hidden
  textarea.  Copy buttons are now always visible (no longer gated behind
  `window.isSecureContext`).  Affected files: CopyTextField, shares,
  reverseShares, FileList, ManageShareTable, account/index

* **auth:** change `refresh_token` cookie from `sameSite: "strict"` to
  `sameSite: "lax"` -- fixes session loss when the app runs inside an
  iframe (e.g. Nextcloud External Sites).  `strict` cookies are not
  always transmitted on initial iframe loads depending on the browser.
  `lax` is still safe: the cookie remains `httpOnly`, path-restricted
  to `/api/auth/token`, and the endpoint only accepts POST requests

* **api:** rework SafeLine 468 anti-bot handler to avoid destructive
  page reloads during uploads -- when a 468 is received, the app now
  opens a hidden iframe to complete the SafeLine JS challenge and set
  the cookie, then transparently retries the original request.  A full
  page reload only happens as a last resort if the hidden iframe fails.
  This prevents long-running uploads from being killed when the
  SafeLine cookie expires mid-transfer


## [1.18.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.18.2...v1.18.3) (2026-04-04)


### Bug Fixes

* **auth:** return 401 instead of 500 when JWT-guarded endpoints receive an
  unauthenticated request while `allowUnauthenticatedShares` is enabled --
  affected `/oauth/status`, `/shares`, `/reverseShares`
* **auth:** add an Axios response interceptor that transparently refreshes the
  access token and retries the original request on a 401 -- eliminates the
  dead window between cookie expiry and the periodic refresh tick
* **auth:** reduce the client-side token refresh interval from 2 min to 10 s --
  the cookie-existence check is free (no network call); only the actual
  `POST /auth/token` fires when the cookie has expired
* **middleware:** skip redirect when the `logged_in` cookie is still present
  but the JWT has expired -- lets the page load so the client-side interceptor
  can refresh the token instead of silently bouncing to `/upload`
* **pwa:** move the `<link rel="manifest">` from a client-side JS injection to
  the static `<Head>` in `_document.tsx` -- Chrome DevTools now shows the icon
  previews in the Application > Manifest panel
* **ui:** hCaptcha widget now follows the app color scheme (dark / light) on
  every form that uses it -- sign-in, sign-up, password reset, captcha modal,
  password modal, and upload modal
* **waf:** handle SafeLine WAF HTTP 468 (anti-bot challenge) in the Axios
  interceptor -- triggers a full page reload so the browser can complete the
  challenge natively instead of silently failing on every API call.  The 468
  status code is non-standard and specific to SafeLine; other WAFs
  (Cloudflare, BunkerWeb) use generic codes (403 / 503) that cannot be
  safely intercepted the same way
* **auth:** the 401 interceptor no longer swallows refresh failures -- when the
  refresh token is dead it redirects to sign-in instead of silently retrying
  every API call in a loop
* **auth:** SSR now refreshes the access token server-side when the cookie has
  expired but the refresh token is still valid -- eliminates the flash of
  logged-out UI on every full page load after 13 min of inactivity.  The new
  Set-Cookie is forwarded to the browser so the session resumes seamlessly
* **auth:** session recovery is no longer a one-shot fire-and-forget at mount.
  A `visibilitychange` listener re-attempts recovery when the tab / iframe
  becomes visible, and the periodic timer now also runs when user is null
  (guarded by the `logged_in` cookie) so the UI catches up automatically
  without requiring a manual click on "Se connecter"
* **cve-2026-2673:** replace the openssl-3.5 branch + VERSION.dat sed hack
  with the openssl-3.6 branch (contains fix commit 2157c9d8) -- the binary
  now identifies as OpenSSL 3.6.2 which is the first 3.6.x version that
  fixes CVE-2026-2673 (3.6.0 and 3.6.1 are also affected).  Only the
  `-dev` pre-release tag is stripped; PATCH=2 is already set on the branch


## [1.18.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.18.1...v1.18.2) (2026-04-04)


### Security

* **deps:** force `go-jose/v3@3.0.5` and `go-jose/v4@4.1.4` in the Caddy
  builder stage -- fixes CVE-2026-34986 (CVSS 8.7, uncaught exception in JOSE
  cipher)
* **deps:** override `defu >=6.1.5` in the backend -- fixes CVE-2026-35209
  (CWE-1321, prototype pollution via GHSA-737v-mqg7-c878)


## [1.18.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.18.0...v1.18.1) (2026-04-04)


### Security

* **deps:** override `lodash >=4.18.1` in the `docs/` workspace -- the backend
  override already existed but `docs/` still pulled `4.17.23` with a prototype
  pollution CVE
* **share-guard:** enforce password check for reverse-share and share creators --
  ownership previously bypassed password protection entirely
* **oauth:** clear one-time OAuth state cookies on callback success and on
  sign-out -- prevents cookie jar bloat and mitigates state replay risk
* **oauth:** add 15 s `AbortSignal.timeout` to all OIDC fetch calls (token,
  discovery, JWKS) -- prevents indefinite hangs when the identity provider is
  unresponsive
* **oauth:** move OIDC nonce from cache to the OAuth state cookie -- eliminates
  the dependency on the multi-store cache for the OAuth flow; no more timeout
  warnings when Redis is slow or unreachable


### Bug Fixes

* **cache:** memory store was never created when Redis is disabled -- `stores`
  array stayed empty, so every `cache.set()` call hung forever; the OIDC nonce
  write always hit the 5 s timeout as a result
* **cache:** add `nonBlocking: true` to the cacheable config so secondary store
  (Redis) writes are fire-and-forget; the primary memory store is still awaited
  but a slow or unreachable Redis no longer blocks `cache.set()` / `cache.get()`
* **cache:** support Unix socket paths for Redis -- when `redis-url` starts with
  `/`, pass `{ socket: { path } }` to `@redis/client` instead of a URL string
  (the built-in URL parser rejects `redis+unix://` schemes)
* **cache:** convert TTL from seconds to milliseconds -- config value was
  interpreted as ms by cache-manager v6 / keyv, so a 300 s TTL expired after
  0.3 s, effectively disabling the cache
* **cache:** attach error handler on the underlying `RedisClient` instance
  (`keyvRedis.client.on("error")`) to prevent `SocketClosedUnexpectedly` from
  crashing the process as an unhandled event
* **auth:** add a non-httpOnly `logged_in` marker cookie (same lifetime as
  `refresh_token`) so the client can detect an active session even after the
  short-lived `access_token` cookie has expired; cleared on sign-out
* **auth:** session recovery `useEffect` now checks for `logged_in` instead of
  `access_token` -- previously the recovery never triggered when a user came
  back after 13 min because the access token cookie was already gone
* **auth:** `refreshAccessToken()` now re-throws on failure so the chained
  `getCurrentUser()` call does not fire when there is no valid refresh token
* **auth:** skip session recovery entirely for unauthenticated visitors (no
  `logged_in` cookie) -- removes spurious 401 errors in the browser console on
  every first page load
* **e2e:** sanitize imported encryption key by stripping non-base64url
  characters -- invisible chars (ZWSP, NBSP, newlines from copy-paste) corrupted
  hash verification
* **e2e:** auto-refresh encryption key hash on every authenticated page load --
  keeps the server-side hash in sync across browsers and devices
* **e2e:** add debug logging on key hash mismatch -- logs first 8 chars of
  stored vs submitted hash for diagnosis
* **jobs:** delete share files before removing the DB record -- prevents orphaned
  files on disk; file deletion errors no longer block cleanup of the share row
* **s3:** skip deletion gracefully when no files are found for a share -- avoids
  a crash when cleaning up empty or already-purged shares
* **sw:** skip caching cross-origin requests in the service worker -- Safeline
  WAF challenge scripts were being intercepted and cached, breaking the WAF flow
* **pwa:** change `start_url` from `/` to `/upload` in manifest -- on mobile
  PWA reopen the user lands directly on the upload page instead of the home page
  where they had to navigate to sign-in manually; `/upload` is a public route
  that works for both authenticated and unauthenticated users
* **pwa:** remove `/account` from the service worker app shell cache -- auth-
  required pages must not be pre-cached (the install fetch has no session
  cookies and caches a redirect); bump cache version to `privcloud-v6`
* **auth:** redirect to `/upload` after client-side session recovery when the
  current page is `/` or an auth page -- prevents the user from being stuck on
  the sign-in form after automatic token refresh
* **gitignore:** remove PWA ignore rules (`sw.*`, `workbox-*`) -- the service
  worker is now maintained by hand and must be tracked in the repository


### Performance

* **frontend:** strip built-in Next.js legacy polyfills via `postinstall` hook
  -- saves ~15 KiB; `browserslist` already targets modern browsers only
* **a11y:** add `aria-label` to hamburger menu buttons in Header and
  ConfigurationHeader for screen reader accessibility
* **admin:** move hamburger menu icon to the right side in ConfigurationHeader
  on mobile -- consistent with the main app Header layout
* **theme:** fix white text on bright primary color in modals and portals (e.g.
  amber palette) -- inject `filledTextColor` fix via `defaultProps.styles` at
  component-styles priority so it wins CSS specificity races in emotion portals;
  also apply the contrast fix to Button labels, ActionIcon, Badge, and Progress


### Ops

* **docker:** add DB diagnostics to the entrypoint -- logs file size, inode,
  WAL state and user/reverse-share counts before and after each Prisma operation;
  replaced opaque `npm run prod` with explicit `prisma migrate deploy && prisma
  db seed && node dist/src/main`
* **prisma:** log resolved database path at startup in `prisma.config.ts` and
  seed script -- helps diagnose path resolution issues in containerized setups
* **prisma:** log DB integrity stats (E2E key count, reverse share count) after
  connect


### Chore

* **tsconfig:** bump frontend target from `es5` to `es2017` and switch
  `moduleResolution` from `node` to `bundler` -- fixes TS 7.0 deprecation
  warnings; consistent with Next.js 16 and the modern browserslist
* **tsconfig:** replace deprecated `baseUrl` with explicit `paths` mapping in
  the backend config -- fixes TS 7.0 deprecation warning while preserving all
  103 `from "src/..."` imports


## [1.18.0](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.17.5...v1.18.0) (2026-04-02)


### Security

* **share-guard:** reverse share public-access flag is now always respected --
  previously E2E reverse shares were forced private regardless of `publicAccess`;
  since files are encrypted (ciphertext is useless without K_rs from the URL
  fragment), the `publicAccess` flag is the sole access control lever
* **file-guard:** fix `FileSecurityGuard` bypass that allowed unauthorized file
  downloads under certain conditions
* **hcaptcha:** fix proxy bypass for hCaptcha verification -- Node.js 24 native
  `fetch()` uses its own internal undici copy and ignores npm undici's
  `setGlobalDispatcher()`; replaced `globalThis.fetch` with explicit
  `undici.fetch()` + `ProxyAgent` in `main.ts` (global scope) and
  `hcaptcha.guard.ts` (belt-and-suspenders); network errors now throw
  `ServiceUnavailableException(503)` instead of misleading `BadRequestException`
* **deps:** patch lodash prototype pollution CVE by adding npm override
  `lodash@^4.18.1` in backend `package.json`


### Features

* **push-notifications:** full Web Push notification system
  - backend: new `push` module (controller, service, DTO) with VAPID-based
    delivery via `web-push` library
  - backend: Prisma migration `add_push_subscription` for `PushSubscription`
    model (endpoint, p256dh, auth keys per user)
  - backend: VAPID public/private key pair and toggle stored as admin
    configuration entries (`pushNotifications.*`)
  - frontend: `PushNotificationSection` in account settings page with
    subscribe/unsubscribe controls and permission status display
  - frontend: `NotificationBell` component in the header navbar -- bell icon
    that toggles push subscription directly; green indicator dot when active,
    processing animation while subscribing
  - admin: push notification category in configuration sidebar with i18n
    translations (FR/EN)
* **push-notifications/header:** notification bell is placed before the upload
  link on desktop, and next to the burger menu on mobile (always visible outside
  the dropdown)
* **cookie-consent:** add GDPR-compliant cookie consent banner component
  (`CookieConsent.tsx`) with accept/reject controls and persistent preference
* **wake-lock:** keep screen active during file uploads using the Wake Lock API
  (`useWakeLock.hook.ts`); automatically released when upload completes or fails
* **pwa:** improved Progressive Web App support
  - fix `manifest.json` configuration (icons, theme_color, start_url, display,
    screenshots for install prompt)
  - add custom service worker (`sw.js`) with cache versioning (v3) and
    network-first strategy for API calls
  - add offline fallback page (`offline.tsx`)
* **theme:** add six color palettes (victoria, stprive, ocean, crimson, amber,
  slate) with WCAG AA compliant contrast enforcement
  - `luminance()` helper for WCAG relative luminance calculation
  - `filledTextColor()` auto-switches text to dark on bright backgrounds
    (luminance threshold 0.183)
  - `lightVariantColor()` picks high-contrast text shade for light variants
  - component style overrides for `Button`, `ActionIcon`, `ThemeIcon`, `Badge`,
    and `Switch` to enforce readability across all palettes
* **reverse-share:** display reverse share encryption key (K_rs) in browser --
  new key icon button per E2E reverse share in the reverse shares list; opens a
  modal with reveal/copy controls, exactly like the master key in E2E user settings
* **reverse-share:** "never expires" option for reverse share links --
  new checkbox in the creation modal (shown when no max-expiration is configured);
  backend stores epoch 0 as "never", `isValid()` and `getAllByUser()` handle it
* **reverse-share:** edit reverse share expiration after creation --
  new pencil icon in the reverse shares list opens a modal to extend, shorten, or
  set "never expires"; backend `PATCH /reverseShares/:id` endpoint validates
  against `maxExpiration` config
* **reverse-share:** increase name maximum length from 30 to 90 characters
* **reverse-share:** allow unlimited uses for personal reverse shares
* **share:** show share name and description in the account shares list --
  merged ID/Name columns with description subtitle for better readability
* **share:** file preview card grid for reverse share creator links
  (`FileCardGrid.tsx`) -- the reverse share creator can preview uploaded files
  directly from the share page
* **share:** sender name and email fields for anonymous uploads -- new Prisma
  migration `add_sender_fields`, backend DTO validation, frontend input fields
  in the upload modal; stored alongside the share metadata
* **share:** E2E encryption support for anonymous/reverse-share uploads --
  ephemeral key generation client-side, automatic key sharing via email to the
  reverse share creator
* **logo:** accept PNG, JPEG, and WebP formats for admin logo upload (previously
  restricted to specific formats)
* **logo:** auto-generate optimized 200x200 homepage variant
  (`logo-200x200.webp`) on admin logo upload; homepage now uses the dedicated
  smaller asset instead of the full 512px logo
* **i18n:** add French and English translations for all new features (push
  notifications, cookie consent, reverse share editing, sender fields, wake lock,
  offline page)
* **share:** "never expires" option for regular shares -- new checkbox in the
  upload creation modal; the completed-upload modal displays "Never expires"
  when epoch 0 is detected
* **share:** separate anonymous max-expiration configuration -- anonymous users
  are validated against `anonymousMaxExpiration` instead of the authenticated
  max-expiration, allowing stricter limits for unauthenticated uploads
* **share:** increase share name and password max length from 30 to 90 characters
  (backend DTO `@Length(3, 90)` and frontend Yup validation)
* **account:** dark mode / light mode / system theme switcher (`ThemeSwitcher`
  component) in account settings with localStorage persistence; `_app.tsx` reads
  the cookie-stored scheme to avoid SSR hydration mismatches
* **meta:** configurable per-page meta description via `config.get("general.metaDescription")`
  with fallback; Open Graph and Twitter Card tags generated dynamically
* **seo:** add `robots: noindex` meta tag, `lang="fr"` on `<html>`, logo preload
  hint, and `theme-color` meta in `_document.tsx`
* **config:** add `NoCacheInterceptor` to configuration API endpoints --
  `Cache-Control: no-cache, must-revalidate, private` prevents reverse-proxy
  stale reads after admin config updates
* **auth:** skip `/users/me` network call when no `access_token` cookie is
  present -- avoids a pointless 401 round-trip on page load for unauthenticated
  visitors


### Bug Fixes

* **e2e/chunks:** fix per-chunk encryption/decryption for large files -- upload
  side (`EditableUpload.tsx`, `upload/index.tsx`) now encrypts each chunk
  independently with its own IV; download side (`crypto.util.ts`
  `decryptFileAuto()`, `share.service.ts`) correctly slices per-chunk
  `[IV || ciphertext || tag]` frames; backend `local.service.ts` computes
  `effectiveChunkSize` accounting for the 28-byte encryption overhead
  (`ENCRYPTION_OVERHEAD = 12 IV + 16 tag`) per chunk
* **body-parser:** fix `PayloadTooLargeError` on E2E encrypted uploads --
  `body-parser` raw limit was exactly `chunkSize` (15 MB) but encrypted chunks
  are `chunkSize + 28` bytes; limit now includes a 128-byte margin
* **jobs:** fix cron job incorrectly deleting reverse shares set to "never
  expires" -- `isExpired()` now returns `false` when expiration date is epoch 0
* **auth:** fix 401 authentication errors caused by cookie/JWT expiration timing
  mismatch
* **hydration:** fix React error #418 (SSR/client hydration mismatch) in
  `NotificationBell` -- browser-only API checks (`PushManager`, `serviceWorker`,
  `Notification`) are deferred until after hydration using a `mounted` state flag
  to ensure the first client render matches the server output
* **header:** fix burger menu visible on desktop after notification bell
  refactor -- wrap the mobile-only group (bell + burger) in a single `MediaQuery`
  with `display: none` above the `sm` breakpoint
* **zip:** server-side ZIP creation is skipped for E2E encrypted shares; files
  are downloaded individually to preserve per-file decryption
* **contrast:** fix white text on amber (`rgb(255, 193, 7)`) backgrounds being
  unreadable; fix `Switch` toggle tracks appearing white-on-white in admin
  configuration forms


### Performance

* **bundle:** replace `moment.js` with `dayjs` -- saves approximately 325 KiB
  from the client JavaScript bundle; all date formatting and relative-time
  operations migrated (`dayjs.ts` utility wrapper)
* **lighthouse:** address 9 Lighthouse / PageSpeed audit findings including image
  optimization, resource hints, accessibility annotations, and meta tags


### Dependencies

* **deps:** add `web-push` ^3.6.7 (backend, VAPID-based push delivery)
* **deps:** add `dayjs` (frontend, lightweight date library replacing moment.js)
* **deps:** remove `moment` from frontend dependencies
* **deps-override:** add `lodash@^4.18.1` override in backend `package.json`


## [1.17.5](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.17.4...v1.17.5) (2026-03-30)


### Security

* **share-guard:** enforce password and share-token checks for all users including
  admins -- `ShareSecurityGuard` previously short-circuited on admin + ownership
  before reaching the password verification; the admin bypass is now applied only
  after password/token validation


### Bug Fixes

* **e2e/reverse-share:** include E2E decryption key in reverse share creator
  notification email -- `sendMailToReverseShareCreator()` now accepts an optional
  `e2eKeyFragment` parameter and appends `#key=` to the share URL when present
  - backend `email.service.ts`: add `e2eKeyFragment` param, build URL with
    fragment when provided
  - backend `share.service.ts` `complete()`: pass `e2eKey` to
    `sendMailToReverseShareCreator()` unconditionally (the RS creator owns K_rs,
    this is not gated by `enableE2EKeyEmailSharing`)
  - frontend `upload/index.tsx`: always include K_rs in `completeShare()` call
    for reverse share uploads, regardless of the `shareE2EKeyViaEmail` checkbox
    (that checkbox controls third-party recipient key sharing, not owner delivery)


### Known Issues

* reverse share from unauthenticated user (no account): the reverse share creator
  does not receive an email notification after the upload completes -- the
  `complete()` flow only sends the email when `sendEmailNotification` is true and
  the uploader has no account, but the creator email lookup requires the reverse
  share relation which may not resolve the creator email correctly in this path
* sharing without any account is currently possible ONLY by sharing link by user
  himself
* **reverse-share:** editing a reverse share expiration does not pre-fill the
  previously chosen date -- the edit modal always starts with default values
  instead of reflecting the current expiration
* reverse share without simplified mode enabled allows the uploader to re-share
  files to other recipients


## [1.17.4](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.17.3...v1.17.4) (2026-03-29)


### Security

* **cwe-23:** add `SafeIdPipe` NestJS validation pipe to reject route parameters
  containing path traversal sequences (`/`, `\`, `..`, null bytes)
  - applied to all `@Param("id")` in `share.controller.ts` (9 endpoints)
  - applied to all `@Param` in `file.controller.ts` (5 endpoints: shareId, fileId)
  - applied to `@Param("provider")` in `oauth.controller.ts` (unlink endpoint)
* **cwe-23:** harden `share.service.ts` `createZip()` with `path.resolve()` +
  prefix check - ensures resolved file paths cannot escape `SHARE_DIRECTORY`; both
  the share directory and individual file IDs are validated before `fs.createReadStream`
* **cwe-347:** remove client-side JWT decode via `jose` library - access token
  refresh is now driven by cookie expiration instead of parsing the JWT `exp` claim;
  `access_token` cookie maxAge reduced from 3 months to 13 minutes (2 min safety
  margin before the 15 min JWT lifetime)
* **deps:** remove `jose` ^5.9.2 from frontend dependencies (no longer needed)
* **cve-2026-2673:** add `APT_CACHE_BUST` build arg to Dockerfile runner stage to
  force apt cache invalidation on rebuild, allowing openssl upgrade to >=3.5.6
* **deps:** add npm override `sirv` >=3.0.2 in `docs/package.json` to fix path
  traversal vulnerability via `@docusaurus/core` 3.9.2
* **headers:** add defense-in-depth security headers to both Caddyfile variants
  (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, X-XSS-Protection,
  X-Download-Options, X-Permitted-Cross-Domain-Policies, Permissions-Policy)


### Known Issues (Snyk Code false positives)

* **oauth.controller.ts:** Snyk reports `unlink()` method as `fs.unlink` path
  traversal - actual implementation calls `prisma.oAuthUser.delete()` and
  `ProviderGuard` whitelists provider values; not actionable
* **generate-example-config.ts:** Snyk reports hardcoded password - value is the
  placeholder `"my-secure-password"` in example YAML config generation; not a real
  credential


### Bug Fixes

* **e2e/reverse-share:** fix `OperationError` when owner downloads files from an
  E2E-encrypted reverse share without the `#key=` URL fragment - the encrypted
  reverse share key (`encryptedReverseShareKey`) is now included directly in the
  `GET /shares/:id` response and exposed via `ShareDTO`, eliminating the need for
  a separate authenticated API call that was unreliable due to permissive JWT guard
  behaviour
  - backend `share.service.ts` `get()`: include `reverseShare` relation, flatten
    `encryptedReverseShareKey` into the response (AES-GCM ciphertext, harmless
    without K_master)
  - backend `share.dto.ts`: add `@Expose() encryptedReverseShareKey`
  - frontend `share.type.ts`: add `encryptedReverseShareKey` to `Share` type
  - frontend `/share/[shareId]/index.tsx`: rewrite phase 2 key resolution to read
    `share.encryptedReverseShareKey` directly -- if present, unwrap K_rs client-side
    with K_master; if absent, fall back to K_master for regular shares
  - frontend `share.service.ts`: remove silent error swallowing in
    `getEncryptedE2eKey()` -- errors now propagate to callers
  - backend `@Get(":id/e2e-key")` endpoint kept for external API compatibility
* **preview/react-31:** fix `Objects are not valid as a React child` crash (React
  error #31) when previewing JSON-based files (e.g. Grafana dashboards) - Axios
  silently auto-parsed `application/json` responses into JavaScript objects instead
  of strings
  - add `responseType: "text"` to non-E2E preview fetches in `CodePreview` and
    `TextPreview` to prevent Axios JSON auto-parsing
  - add `ensureString()` defence-in-depth helper that safely converts any value
    to a renderable string (JSON.stringify fallback for objects)
  - add `truncateForPreview()` with 1 MiB limit to prevent browser freeze on
    very large text files


### Known Issues

* sharing without any account is currently not possible (requires authentication)
* reverse share without simplified mode enabled allows the uploader to re-share
  files to other recipients


## [1.17.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.17.2...v1.17.3) (2026-03-29)


### Dependencies

* **prisma:** major upgrade from Prisma 6 (6.19.2) to Prisma 7 (7.6.0)
  - migrate to `@prisma/adapter-better-sqlite3` driver adapter pattern
    (PrismaClient constructor now requires `adapter` instead of `datasourceUrl`)
  - add `prisma.config.ts` with `defineConfig()` for datasource URL, schema path,
    and seed command configuration (replaces schema-level `url` and package.json seed)
  - remove `url = env("DATABASE_URL")` from `schema.prisma` datasource block
  - fix `PrismaClientKnownRequestError` imports: use `Prisma` namespace
    (`Prisma.PrismaClientKnownRequestError`) instead of direct import
  - remove deprecated `@prisma/client/runtime/library` import path
* **deps:** add `@prisma/adapter-better-sqlite3` ^7.6.0, `better-sqlite3` ^12.8.0
* **deps-dev:** add `@types/better-sqlite3`


### Bug Fixes

* **prisma:** fix SQLite database path resolution mismatch between Prisma CLI and
  better-sqlite3 adapter -- Prisma CLI resolves `file:` relative URLs from the
  schema.prisma directory, but the adapter resolves from process.cwd(), causing the
  seed command to open an empty database instead of the migrated one; add
  `resolveDbUrl()` helper in constants.ts to normalize the path consistently
* **docker:** fix Prisma 7 deployment failures in Docker runner stage
  - copy `prisma.config.ts` to runner (required by `prisma migrate deploy`)
  - add `make` and `g++` to base stage for `better-sqlite3` native rebuild fallback
  - patch seed command in both `package.json` and `prisma.config.ts` with
    `--transpile-only` flag
* **docker:** fix ~300s build bottleneck caused by recursive `chown -R` on /opt/app
  - add `--chown=1000:1000` to all application COPY instructions in the runner stage
    (35 instructions, zero-cost ownership at copy time)
  - pre-create `/opt/app/backend/data` directory for Prisma SQLite at build time
  - add non-recursive chown on WORKDIR-created directories (`/opt/app`,
    `/opt/app/frontend`, `/opt/app/backend`, `/opt/app/backend/data`)
  - reduce final RUN to only chown the small Caddy home directory
* **prisma:** fix `prisma.config.ts` path resolution - `defineConfig()` datasource URL
  resolved `file:../data/` relative to the config file location (backend root) instead
  of the `prisma/` directory, causing `prisma migrate deploy` to create a new empty
  database at `/opt/app/data/` while the application data lived in
  `/opt/app/backend/data/`; add `resolveFileUrl()` helper that resolves relative paths
  from the `prisma/` directory, matching Prisma 6 behavior


### Known Issues

* **data-loss:** the `prisma.config.ts` path resolution bug caused `prisma migrate
  deploy` to operate on an empty database at `/opt/app/data/` in production. The
  application seed then reset the configuration, and the cleanup job purged all shares
  (both database metadata and S3 objects). Shares created before v1.17.3 deployment
  are unrecoverable.


## [1.17.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.17.1...v1.17.2) (2026-03-29)


### Features

* **security:** add hCaptcha integration for bot and abuse protection
  - new `hcaptcha` configuration category (enabled, siteKey, secretKey)
  - `HCaptchaGuard` with server-side token verification via hCaptcha siteverify API
  - guard automatically skips captcha check for authenticated users
* **auth:** protect sign-in, sign-up, and password reset forms with hCaptcha
  - frontend HCaptcha widget on `SignInForm`, `SignUpForm`, and `resetPassword` page
  - `captchaToken` field added to `AuthSignInDTO` and `AuthRegisterDTO`
* **share:** protect anonymous share creation (upload) with hCaptcha
  - captcha widget shown only for unauthenticated users in both standard
    and simplified upload modals
  - `captchaToken` field added to `CreateShareDTO`, stripped before Prisma persistence
* **share:** protect share access with hCaptcha
  - captcha-only modal for shares without password (`showCaptchaModal`)
  - captcha widget integrated into password entry modal for password-protected shares
  - `captchaToken` field added to `SharePasswordDTO`
* **admin:** add hCaptcha section in admin configuration panel with TbShieldCheck icon
* **config:** add hCaptcha section in `config.example.yaml` with documentation
* **i18n:** add hCaptcha and share captcha translation keys across all 29 locales
* **deps:** add `@hcaptcha/react-hcaptcha` ^1.11.0 frontend dependency


## [1.17.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.9...v1.17.1) (2026-03-28)


### Bug Fixes

* **oauth:** resolve OAuth callback hang caused by `cache.del()` blocking on unreachable Redis
  - cache-manager with dual-store (in-memory + Redis via @keyv/redis) blocks indefinitely
    when Redis is slow or unreachable; nonce has 5-min TTL so deletion is non-critical
  - switch `cache.del()` to fire-and-forget with `.catch()` guard
* **oauth:** wrap entire OAuth callback handler in try-catch safety net
  - with `@Res({ passthrough: true })`, unhandled non-HttpException errors left the
    connection open and the browser spinning; the handler now always sends an HTTP response
* **oauth:** route native `fetch()` through HTTP proxy via undici `setGlobalDispatcher()`
  - Node.js 24 uses an internal undici-based `fetch()` that ignores `HTTP_PROXY` and
    the `global-agent` http/https patches; OIDC discovery and token exchange calls
    bypassed Squid and timed out behind restrictive network setups
  - install undici at build time (`--no-save`, same pattern as `global-agent`) and
    call `setGlobalDispatcher(new ProxyAgent(proxyUrl))` at bootstrap
* **docker:** create Caddy home directories at build time with UID 1000
  - suppresses cosmetic "permission denied" errors on startup (config autosave,
    TLS storage lock); runtime user does not exist at build time


### Security

* **cve:** add npm override `path-to-regexp` >= 8.4.0 (CVE-2026-4926 HIGH, CVE-2026-4923 HIGH)
* **deps:** upgrade `@nestjs/core` to ^11.1.17 (latest patch)
* **cookies:** add `secure` attribute to OAuth state cookie (`oauth_{provider}_state`)
  - cookie was set with `sameSite: "lax"` but without `secure`, allowing transmission
    over plain HTTP when `secureCookies` config is enabled
* **cookies:** add `secure` attribute to share token cookie (`share_{id}_token`)
  - cookie was set with `httpOnly: true` but without `secure`, same issue as above
  - inject `ConfigService` into `ShareController` to read `general.secureCookies`


## [1.16.9](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.8...v1.16.9) (2026-03-26)


### Security

* **docker:** migrate runner from `node:24-slim` (Debian Bookworm 12) to `debian:trixie-slim` (Debian 13)
  - Bookworm system packages carried ~86 CVEs (Trivy) / ~12 CVEs (Scout):
    glibc 2.36 (CVE-2026-0861 HIGH), zlib 1.2.13 (CVE-2023-45853 CRITICAL),
    ncurses 6.4 (CVE-2025-69720 CRITICAL), systemd 252, util-linux 2.38,
    libpam 1.5.2 (CVE-2024-10041 MEDIUM), gpgv 2.2.40
  - Trixie (stable since mid-2025) brings: glibc 2.40+, zlib 1.3.1+,
    ncurses 6.5+, systemd 256+, util-linux 2.40+, libpam 1.5.3+, gnupg 2.4+
  - Node.js binary copied from `node:24-slim` build stage (glibc backwards-compatible 2.36->2.40)
  - `libssl3t64` (OpenSSL 3.x, renamed for time64 transition on Trixie)
  - npm copied from build stage (patched minimatch + tar)
* **docker:** add `caddyfile-patcher` intermediate build stage
  - patches Caddyfiles (localhost->127.0.0.1) in a build-only stage
  - runner no longer needs sed at runtime (defense-in-depth)
* **docker:** build `gosu` from source with Go 1.26.1 instead of Debian apt package
  - Debian-packaged gosu compiled with Go 1.19.8 injected 54 Go stdlib CVEs
    (4 CRITICAL, 20 HIGH, 28 MEDIUM, 2 LOW) into the final image
  - static binary, zero system dependencies, zero Go stdlib CVEs
* **docker:** aggressive 2-phase runner hardening (Trixie):
  - Phase 1 (apt purge): e2fsprogs, logsave, mount
  - Phase 2 (dpkg --force): bash + ncurses chain, tar, util-linux stack
    (bsdutils, util-linux, sysvinit-utils + libsystemd0/libudev1/libblkid1/
    libmount1/libsmartcols1), perl-base, apt + gpgv + full gnutls/gcrypt/
    tasn1/p11-kit/nettle chain, dpkg itself
  - final cleanup: remove /var/lib/apt, /var/lib/dpkg, /etc/apt, /var/log
* **docker:** replace curl-based HEALTHCHECK with Node.js `fetch()` API
* **docker:** replace `su-exec` with `gosu` (Debian equivalent, drop-in replacement)
* **docker:** replace Alpine `addgroup`/`adduser` with Debian `groupadd`/`useradd` in create-user.sh
* **cve:** add `picomatch` >= 4.0.4 override in all package.json (fixes CVE-2026-33671 HIGH ReDoS, CVE-2026-33672 MEDIUM Prototype Pollution)
* **docker:** patch picomatch 4.0.3 in npm bundled `tinyglobby` (stage base, tarball replacement like minimatch/tar)
* **docker:** patch Next.js 16.x pre-compiled picomatch in `dist/compiled/` via require() proxy + post-build standalone override


## [1.16.8](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.7...v1.16.8) (2026-03-19)


### Security

* **docker:** fix CVE-2026-33186 (CVSS 9.1, CRITICAL) - upgrade `google.golang.org/grpc` from 1.79.1 to 1.79.3 in Caddy binary
* **docker:** upgrade Go toolchain from 1.25.8 to 1.26.1 (fixes additional stdlib CVEs)
* **docker:** strip debug symbols from Caddy binary (`-ldflags='-s -w'`) to reduce attack surface
* **docker:** remove `python3` and `git` from runner image (not needed at runtime)
* **docker:** clean temporary caches in runner stage (`/tmp`, `/root/.npm`, `/root/.cache`)


## [1.16.7](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.6...v1.16.7) (2026-03-19)


### Bug Fixes

* **lint:** replace `next lint` with direct `eslint src/` call in frontend (Next.js 16 removed the built-in lint command)
* **lint:** migrate backend ESLint config to flat config format (`eslint.config.mjs`) for ESLint 9 compatibility


### Code Refactoring

* **frontend:** remove unused imports across 8 components (`useIntl`, `ActionIcon`, `Avatar`, `Button`, `MediaQuery`, `Box`, `createStyles`, `TbUser`, `useMemo`, `TbWorld`, `TbWorldCancel`)
* **frontend:** prefix unused callback parameters with `_` (`no-unused-vars`)
* **backend:** replace all `any` types with proper alternatives (`unknown`, `Record<string, unknown>`, `LogLevel`, `string`, `never`)
* **backend:** refactor `S3Service.getZip()` - remove async Promise executor antipattern
* **backend:** use argument-less `catch {}` for intentionally ignored exceptions


### Dependencies

* **backend:** add `@eslint/js` ^9.28.0 and `typescript-eslint` ^8.35.1 (required for ESLint 9 flat config)


## [1.16.6](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.5...v1.16.6) (2026-03-18)


### Security

* **cve:** override `file-type` -> ^21.3.2 in backend (CVE-2026-31808 - MEDIUM, CVE-2026-32630 - MEDIUM)
* **cve:** bump `tar` override ^7.5.10 -> ^7.5.11 in backend (CVE-2026-26960 - HIGH 8.2, CVE-2026-29786 - HIGH, CVE-2026-31802 - HIGH)
* **cve:** upgrade `newman` ^4.4.0 -> ^6.2.2 in devDependencies (eliminates 22 vulnerabilities from legacy postman-* transitive tree)
* **cve:** override `async` -> ^3.2.6 (GHSA-fwr7-v2mv-hh25 - Prototype Pollution, HIGH)
* **cve:** override `crypto-js` -> ^4.2.0 (GHSA-xwcq-pm8m-c4vf - weak PBKDF2, CRITICAL)
* **cve:** override `flatted` -> ^3.4.0 (GHSA-25h7-pfq9-p65f - unbounded recursion DoS, HIGH)
* **cve:** override `handlebars` -> ^4.7.8 (GHSA-f2jv-r9rf-7988 - RCE, CRITICAL + GHSA-765h-qjxv-5f44 - Prototype Pollution)
* **cve:** override `marked` -> ^4.3.0 (GHSA-rrrm-qjm4-v8hf - ReDoS, HIGH)
* **cve:** override `minimist` -> ^1.2.8 (GHSA-vh95-rmgr-6w4m - Prototype Pollution, CRITICAL)
* **cve:** override `postcss` -> ^8.4.31 (GHSA-7fh5-64p2-3v2j - line return parsing, MODERATE)
* **cve:** override `semver` -> ^7.5.4 (GHSA-c2qf-rxjj-qqgw - ReDoS, HIGH)
* **cve:** override `tough-cookie` -> ^4.1.3 (GHSA-72xf-g2v4-qvf3 - Prototype Pollution, MODERATE)
* **cve:** override `word-wrap` -> ^1.2.4 (GHSA-j8xg-fqg3-53r7 - ReDoS, MODERATE)
* **sast:** add `set -eu` strict mode to `create-user.sh` and `entrypoint.sh` (Semgrep bash/set-euo-pipefail)
* **sast:** guard `$CADDY_DISABLED` / `$TRUST_PROXY` with `${VAR:-}` for `set -u` compatibility


### Bug Fixes

* **build:** fix Next.js 16 Turbopack build error - add `turbopack: {}` to `next.config.js` (withPWA plugin injects webpack config, Next.js 16 defaults to Turbopack and refuses mixed configs)


### Known Issues

* **curl 8.17.0-r1** - 5 medium + 1 low CVEs (CVE-2025-14017, CVE-2025-13034, CVE-2025-15079, CVE-2025-14819, CVE-2025-14524, CVE-2025-15224); no fix available in Alpine repos
* **busybox 1.37.0-r30** - 1 medium CVE (CVE-2025-60876); no fix available in Alpine repos


## [1.16.5](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.4...v1.16.5) (2026-03-11)


### Security

* **cve:** upgrade Caddy from v2.11.1 to v2.11.2 in builder stage (fixes CVE-2026-30851 - CVSS 7.5 HIGH, CVE-2026-30852 - MEDIUM, affected range `>=2.10.0 <2.11.2`)


### Known Issues

* **curl 8.17.0-r1** - 5 medium + 1 low CVEs (CVE-2025-14017, CVE-2025-13034, CVE-2025-15079, CVE-2025-14819, CVE-2025-14524, CVE-2025-15224); no fix available in Alpine repos
* **busybox 1.37.0-r30** - 1 medium CVE (CVE-2025-60876); no fix available in Alpine repos


## [1.16.4](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.3...v1.16.4) (2026-03-10)


### Security

* **cve:** pin Go builder image to `golang:1.25.8-alpine` (fixes CVE-2026-27142 - CVSS 7.5, CVE-2026-25679 - CVSS 7.5, CVE-2026-27139 - CVSS 2.5 in golang/stdlib < 1.25.8, package location `/usr/bin/caddy`)
* **cve:** force `zlib >= 1.3.2-r0` in Docker base stage (fixes CVE-2026-22184 - CVSS 4.6, CVE-2026-27171 - CVSS 2.9 in alpine/zlib 1.3.1-r2, package location `/lib/apk/db/installed`)


## [1.16.3](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.2...v1.16.3) (2026-03-05)


### Security

* **cve:** patch npm-internal `tar` 7.5.9 -> 7.5.10 via tarball hotswap in Docker base stage (GHSA-qffp-2rhf-9h96 - path traversal, HIGH 8.2)
* **cve:** override `underscore` -> ^1.13.8 in backend (GHSA-qpx9-hpmf-5gmw - DoS via unlimited recursion in `_.flatten` / `_.isEqual`)
* **cve:** override `serialize-javascript` -> ^7.0.4 in docs (GHSA-5c6j-r48x-rmvq - RCE via `RegExp.flags` / `Date.prototype.toISOString`)


### Dependencies

* **backend:** upgrade `@nestjs/cache-manager` ^2.0.0 -> ^3.1.0 (adds NestJS 11 + `cache-manager` v6 peer support - eliminates ERESOLVE cascade on `npm audit fix`)
* **backend:** upgrade `@nestjs/schedule` ^2.2.3 -> ^6.1.1 (adds NestJS 10/11 + `@nestjs/core` v10/11 peer support - eliminates ERESOLVE cascade)
* **docs:** upgrade `@docusaurus/core` and `@docusaurus/preset-classic` ^3.5.2 -> 3.9.2 (aligns with devDependencies already pinned at 3.9.2)


## [1.16.2](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.1...v1.16.2) (2026-03-03)

### Size Optimizations
* **docker:** save ~24M by removing `prisma` and `typescript` from backend devDependencies (now in dependencies for runtime use) - reduces final image size from 834M to 810M


### Security

* **cve:** override `multer` -> `^2.1.0` in backend (GHSA-xf7r-hgr6-v32p - DoS via incomplete cleanup, GHSA-v52c-386h-88mc - DoS via resource exhaustion)
* **cve:** override `minimatch` -> `^10.2.3` in backend (GHSA-7r86-cg39-jmmj - ReDoS via GLOBSTAR segments, GHSA-23c5-xmqv-rm74 - ReDoS via nested extglobs)


### Dependencies

* **backend:** upgrade `@nestjs/cache-manager` v2 -> v3 (NestJS 11 compatible - fixes ERESOLVE conflicts on `reflect-metadata` and `cache-manager`)
* **backend:** upgrade `@nestjs/schedule` v2 -> v5 (NestJS 11 compatible - fixes ERESOLVE conflict on `@nestjs/common@^7||^8||^9`)
* **backend:** move `prisma` and `typescript` from devDependencies to dependencies (required at runtime for `prisma migrate deploy` and `prisma db seed`)
* **backend:** remove now-unnecessary overrides on `@nestjs/cache-manager` (`@nestjs/common`, `cache-manager`, `reflect-metadata`)


### Bug Fixes

* **docker:** remove `--legacy-peer-deps` from all `npm install` stages (frontend-deps, backend-deps, backend-builder) - no longer needed after NestJS packages upgrade
* **docker:** clean up runner stage - remove ~15 individual `COPY --from=backend-deps` for `ts-node`, `typescript`, `@tsconfig`, `prisma`, `@prisma`, `.bin/prisma` - these modules now survive `npm prune --omit=dev`


## [1.16.1](https://github.com/Simthem/PrivCloud_Sharing/compare/v1.16.0...v1.16.1) (2026-03-02)


### Security

* **cve:** recompile Caddy v2.11.1 from source (`go build`) to force `golang.org/x/net >= v0.51.0` (fixes CVE-2026-27141)
* **cve:** patch npm-internal minimatch 10.2.2 -> latest via tarball hotswap (fixes CVE-2026-27903, CVE-2026-27904)
* **cve:** override `serialize-javascript` 6.0.2 -> 7.0.3 in frontend & backend (CVE-2026-27520)
* **cve:** override `minimatch` 10.2.2 -> 10.2.4 in frontend & backend (CVE-2026-27903, CVE-2026-27904)
* **cve:** override `fast-xml-parser` 5.3.7 -> 5.4.1 in backend (CVE-2026-27634)
* **docker-scout:** integrate Docker Scout into GitLab CI/CD pipeline (SARIF output)
* **ci:** dual-fallback for Scout binary (GitLab Package Registry -> GitHub)


### Bug Fixes

* **ci:** fix trufflehog `grep -c` producing "0\n0" - use `|| true` + `${VAR:-0}`
* **ci:** fix nginx-security `PARENT_HEADERS` same grep pattern
* **ci:** fix `SCAN_IMAGE` self-referencing variable in GitLab CI
* **ci:** add `dependency-auto-fix` job (Renovate-style MR creation)


### Known Issues

* **multer ≤ 2.0.2** - 6 medium CVEs via `@nestjs/platform-express`; no upstream fix available
* **node:24-alpine** - 2 low CVEs in base image; no fix available


## [1.16.0](https://github.com/aottr/ottrbox/compare/v1.15.0...v1.16.0) (2026-02-24)


### Features

* **e2e:** end-to-end encryption for reverse shares (AES-256-GCM, Web Crypto API)
* **e2e:** per-share key (K_rs) wrapped with user master key, stored encrypted in DB
* **e2e:** key propagated via URL fragment for anonymous senders
* **e2e:** owner-side pre-decryption of K_rs keys in reverse share view
* **reverse-share:** share link copy includes E2E key fragment


### Security

* **cve:** upgrade base image from node:22-alpine to node:24-alpine (LTS Krypton)
* **cve:** replace Alpine Caddy package (v2.10.2) with official caddy:2-alpine multi-stage (v2.11.1)
  - fixes CVE-2025-44005 (severity 10), CVE-2025-47913, CVE-2025-59530, CVE-2025-58181, CVE-2025-47914, CVE-2025-64702, CVE-2025-47911, CVE-2025-58190, CVE-2025-66406, CVE-2025-62820, CVE-2026-23950, CVE-2026-26958, GHSA-mqqf-5wvp-8fh8
  - affected Go modules: smallstep/certificates, slackhq/nebula, x/crypto, x/net, quic-go, edwards25519, go-chi/chi
* **cve:** remove tar from frontend devDependencies (CVE-2026-23950, CVE-2026-23745, CVE-2026-24842, CVE-2026-26960)
* **cve:** override diff 4.0.4 -> 8.0.3 in backend (CVE-2026-24001)
* **cve:** override glob ^10.5.0 and minimatch ^10.2.1 (CVE-2025-64756, CVE-2026-26996)
* **cve:** all three npm projects report 0 vulnerabilities (npm audit --omit=dev)
* **proxy:** make HTTP_PROXY/HTTPS_PROXY fully configurable (not hardcoded in Dockerfile)
* **proxy:** clear proxy env vars in runner stage to prevent leaking into published image


### CI/CD

* add npm-audit job (native npm advisory API, more reliable than trivy fs for npm CVEs)
* add image-scan stage with trivy-image (scans built Docker image, detects Go binary CVEs)
* add grype-image job (independent secondary scanner for cross-validation)
* add syft-sbom job (generates SBOM/SPDX for compliance and future CVE response)
* update security-summary report to include all new scanner results


### Bug Fixes

* **frontend:** fix share links missing E2E key fragment in reverse share accordion
* **frontend:** localhost -> 127.0.0.1 for Alpine IPv6 resolution (middleware, _app, api proxy)
* **docker:** fix Caddyfile localhost -> 127.0.0.1 via sed for both normal and trust-proxy configs
* **backend:** String() wrapper in 5 guards for Prisma 6 stricter types
* **frontend:** useTranslate hook type cast fix for Prisma 6
* **frontend:** SiMicrosoft -> FaMicrosoft icon rename (react-icons v5)


### Dependencies

* next.js 14 -> 15.5.12
* @ducanh2912/next-pwa (replaces next-pwa, compatible with Next.js 15)
* NestJS 11, Prisma 6.19
* nodemailer ^7.0.11
* global-agent 3.0.0 (v4 ships uncompiled TS)


## [1.15.0](https://github.com/aottr/ottrbox/compare/v1.14.2...v1.15.0) (2025-12-21)


### Features

* add experimental flag for config values ([17775c9](https://github.com/aottr/ottrbox/commit/17775c92007e9acbff80a8bb72a15f22f38ba9ea))
* add setting to enable recipient retrieval ([2dd52e3](https://github.com/aottr/ottrbox/commit/2dd52e362bcd037729092df09e99f567db105864)), closes [#9](https://github.com/aottr/ottrbox/issues/9)
* add support to retrieve past recipients ([3d5fdce](https://github.com/aottr/ottrbox/commit/3d5fdce986fe7af6574f3ec027ec71624eb8d6ff)), closes [#9](https://github.com/aottr/ottrbox/issues/9)
* **admin:** opt-in allow admins to access all shares ([71f70f5](https://github.com/aottr/ottrbox/commit/71f70f5183c40bbf7bb07658b46346c76156639b)), closes [#16](https://github.com/aottr/ottrbox/issues/16)
* **ldap:** set minimum tls version if ldaps ([612c596](https://github.com/aottr/ottrbox/commit/612c596e501aa785302295c337834b4f75a2cb08)), closes [#24](https://github.com/aottr/ottrbox/issues/24)
* **reverse-share:** add name field to reverse share ([ae64d21](https://github.com/aottr/ottrbox/commit/ae64d21ed963237f8a1bd6b43b54047bcc0b4454)), closes [#14](https://github.com/aottr/ottrbox/issues/14)
* **reverse-share:** mark if reverse-share is private ([12cb3ac](https://github.com/aottr/ottrbox/commit/12cb3ac93a04cc5f6e9bc293631e68a5cab442f4)), closes [#21](https://github.com/aottr/ottrbox/issues/21)

## [1.14.2](https://github.com/aottr/ottrbox/compare/v1.14.0...v1.14.2) (2025-08-09)


### Features

* extend backend debug logging ([54fd77f](https://github.com/aottr/ottrbox/commit/54fd77fc41d3f4d372287149f922ed0b9a889d27)), closes [#8](https://github.com/aottr/ottrbox/issues/8)
* improve table props and loading state ([5ee3fdf](https://github.com/aottr/ottrbox/commit/5ee3fdf303014a07ef8cd585a8cfcb47faed5abd))
* migrate share view to tanstack-query, fix sorting ([3680888](https://github.com/aottr/ottrbox/commit/3680888b1741cfcacee67f866c5ecde6874ec915))
* migrate shares and reverseShares to tanstack-query ([8944403](https://github.com/aottr/ottrbox/commit/8944403eee6be9d6bcdbb1591fc279e2f4cb29ef))
* optimize navigation for mobile view ([2ea9d88](https://github.com/aottr/ottrbox/commit/2ea9d88612b4e320113d154db3cdb86926da1892)), closes [#2](https://github.com/aottr/ottrbox/issues/2)
* remove additional upload button ([0e7dbfa](https://github.com/aottr/ottrbox/commit/0e7dbfa12f5ff8cb1495cb1c803bb33a5f317efa))
* revalidate cache after upload for share edit ([e01cdd0](https://github.com/aottr/ottrbox/commit/e01cdd02b7fcc431fc48ea0e8b28a9efb949f14c))


### Bug Fixes

* label for sender name config ([979dc53](https://github.com/aottr/ottrbox/commit/979dc532e581cc0371354058201f2e9db7157140))
* restrict init user creation to the first admin ([05258ee](https://github.com/aottr/ottrbox/commit/05258ee1eb961500ed14a22eac17c3829dfe278f)), closes [#7](https://github.com/aottr/ottrbox/issues/7)
* return correct error message on edit-access without permission ([998075d](https://github.com/aottr/ottrbox/commit/998075ddda717f78c1bc703015e769cd641be678))
* share invalid error after last reversed share entry [#3](https://github.com/aottr/ottrbox/issues/3) ([10c20e6](https://github.com/aottr/ottrbox/commit/10c20e6b061149f54bef0e7135d3258362207cbe))

## [1.14.1](https://github.com/aottr/ottrbox/compare/v1.14.0...v1.14.1) (2025-07-23)


### Features

* improve table props and loading state ([883addf](https://github.com/aottr/ottrbox/commit/883addf28befadca03f03491bb980bc6578f2827))
* migrate share view to tanstack-query, fix sorting ([772369e](https://github.com/aottr/ottrbox/commit/772369e0a4efa5f585ca96a3e879624886cf9033))
* migrate shares and reverseShares to tanstack-query ([8e3cc3e](https://github.com/aottr/ottrbox/commit/8e3cc3efa52371872b9fa7d0ce59b26545e14e4b))
* remove additional upload button ([0e7dbfa](https://github.com/aottr/ottrbox/commit/0e7dbfa12f5ff8cb1495cb1c803bb33a5f317efa))
* revalidate cache after upload for share edit ([d8c5237](https://github.com/aottr/ottrbox/commit/d8c5237f6960829a16cbba86779d53f711cbe503))


### Bug Fixes

* return correct error message on edit-access without permission ([fd83610](https://github.com/aottr/ottrbox/commit/fd83610930dfcf4d54595d84b9506abd58df77a5))

## [1.14.0](https://github.com/aottr/ottrbox/compare/v1.13.0...v1.14.0) (2025-07-20)

### Features

* add sender name and replyTo email settings ([ae49eb3](https://github.com/aottr/ottrbox/commit/ae49eb3ed206ce7268624e95c53c9d48fdbd0706))

### Bug Fixes

* fallback to english for non-existing keys ([04eacf2](https://github.com/aottr/ottrbox/commit/04eacf2f727ec4a187967ddf13a23ad0729610ff))
* sort config items depending on order value ([78606ea](https://github.com/aottr/ottrbox/commit/78606ea7b9dd11888c764d07c2e82287e9b8672f))
## [1.13.0](https://github.com/stonith404/pingvin-share/compare/v1.12.0...v1.13.0) (2025-05-25)


### Features

* allow to use redis cache instead of memory cache ([#832](https://github.com/stonith404/pingvin-share/issues/832)) ([85f5143](https://github.com/stonith404/pingvin-share/commit/85f514316b0b808b8c063bf571df6b528a1b3de4))
* **backend:** allow to define path to the config file ([#838](https://github.com/stonith404/pingvin-share/issues/838)) ([cfdb29e](https://github.com/stonith404/pingvin-share/commit/cfdb29ed4dde875233b4bc3f510ae50976b963b8))

## [1.12.0](https://github.com/stonith404/pingvin-share/compare/v1.11.1...v1.12.0) (2025-05-07)


### Features

* **s3:** stream s3 content over a zip file ([#822](https://github.com/stonith404/pingvin-share/issues/822)) ([ccc783a](https://github.com/stonith404/pingvin-share/commit/ccc783ab6a00841a7041c454e77afb472d76999e))


### Bug Fixes

* disable HTML rendering in Markdown preview ([427e99c](https://github.com/stonith404/pingvin-share/commit/427e99c7b1d00ff6ed7b5fd879d8cf0f0d49281a))
* health check for containers with reverse proxy disabled ([#816](https://github.com/stonith404/pingvin-share/issues/816)) ([a790ac7](https://github.com/stonith404/pingvin-share/commit/a790ac73fd42d266a957e09a05b1894199605f6a)), closes [#809](https://github.com/stonith404/pingvin-share/issues/809)
* OIDC configuration from YAML configuration file doesn't get loaded ([48a6ceb](https://github.com/stonith404/pingvin-share/commit/48a6ceb3b4b4dfc0407dc6f9ee2e07cca1829cef))
* spelling mistake and add clarity in email template ([#824](https://github.com/stonith404/pingvin-share/issues/824)) ([af047c0](https://github.com/stonith404/pingvin-share/commit/af047c0bc152a955b3ab135f5a9ea3d62b32fb0f))
* use sandbox CSP for file previews ([1864951](https://github.com/stonith404/pingvin-share/commit/1864951bdbf573431e795109224a45545b86b54d))

## [1.11.1](https://github.com/stonith404/pingvin-share/compare/v1.11.0...v1.11.1) (2025-04-06)

## [1.11.0](https://github.com/stonith404/pingvin-share/compare/v1.10.4...v1.11.0) (2025-04-05)


### Features

* add env variable to disable caddy ([#797](https://github.com/stonith404/pingvin-share/issues/797)) ([27fca64](https://github.com/stonith404/pingvin-share/commit/27fca64a69067eaa094d1559ca1fee4f064d89a7))
* **s3:** allow disabling upload checksum ([#804](https://github.com/stonith404/pingvin-share/issues/804)) ([73a76a9](https://github.com/stonith404/pingvin-share/commit/73a76a9d5b9825a3dc396f49d76ddc5c303fce40))

## [1.10.4](https://github.com/stonith404/pingvin-share/compare/v1.10.3...v1.10.4) (2025-03-20)


### Bug Fixes

* admin role gets reset if signing in with an OIDC provider ([ccb7fdc](https://github.com/stonith404/pingvin-share/commit/ccb7fdca43a2d458243e56a24510fe5325fa7942))

## [1.10.3](https://github.com/stonith404/pingvin-share/compare/v1.10.2...v1.10.3) (2025-03-10)


### Bug Fixes

* error while signing in with OIDC if roles claim is undefined ([b737cba](https://github.com/stonith404/pingvin-share/commit/b737cba35e59255904eccae9e9de1cbd36284fb1))

## [1.10.2](https://github.com/stonith404/pingvin-share/compare/v1.10.1...v1.10.2) (2025-03-07)


### Bug Fixes

* don't throw error if group claim is missing ([e7b3c48](https://github.com/stonith404/pingvin-share/commit/e7b3c48ff48bd7cfb206c32ea97862b757057573))

## [1.10.1](https://github.com/stonith404/pingvin-share/compare/v1.10.0...v1.10.1) (2025-02-28)


### Bug Fixes

* admin property can't be set if OAuth2 user email doesn't match actual user's email ([1159d97](https://github.com/stonith404/pingvin-share/commit/1159d972a8c32a0d6bf53d161c2fc09e6f8dfb28))
* type error when trying to run the seed command ([b6d1720](https://github.com/stonith404/pingvin-share/commit/b6d1720fe637497ad624c6cdc40058b1b0f0c74c))

## [1.10.0](https://github.com/stonith404/pingvin-share/compare/v1.9.1...v1.10.0) (2025-02-28)


### Features

* add ability to configure application with a config file ([#740](https://github.com/stonith404/pingvin-share/issues/740)) ([9dfb52a](https://github.com/stonith404/pingvin-share/commit/9dfb52a14587065dacd9fcd2bb2efa1b458880a5))


### Bug Fixes

* confusing config configuration description for session duration ([28fdbc2](https://github.com/stonith404/pingvin-share/commit/28fdbc22814260040c78e27a62d86b84df83751f))
* page crash if new release check fails ([e848675](https://github.com/stonith404/pingvin-share/commit/e848675d634a08efe3aac4e02d98136c36b36bfc))
* smtp password gets autofilled in Firefox ([f429142](https://github.com/stonith404/pingvin-share/commit/f4291421b5531b0eeae5bcca9139f80c3cd43b4b))

## [1.9.1](https://github.com/stonith404/pingvin-share/compare/v1.9.0...v1.9.1) (2025-02-14)


### Bug Fixes

* page doesn't reload on user deletion ([a2e0313](https://github.com/stonith404/pingvin-share/commit/a2e031326e51f7663c2d864dd0d08a65f180318e))
* redirection to the OIDC end session endpoint ([ec92e85](https://github.com/stonith404/pingvin-share/commit/ec92e85c8d294b30117ad2599ad03b0bbb04574c))

## [1.9.0](https://github.com/stonith404/pingvin-share/compare/v1.8.2...v1.9.0) (2025-02-12)


### Features

* ability to add email to recipients list by clicking enter ([#760](https://github.com/stonith404/pingvin-share/issues/760)) ([70b577f](https://github.com/stonith404/pingvin-share/commit/70b577f5ac8385cfc6a22ffee4c7e317e3cc6403))

## [1.8.2](https://github.com/stonith404/pingvin-share/compare/v1.8.1...v1.8.2) (2025-01-21)


### Bug Fixes

* normal share gets attached to previously visited reverse share ([3a534c7](https://github.com/stonith404/pingvin-share/commit/3a534c7512ef82f3fa982f80e364f53c957306a0))
* wrong TOTP validation for password ([2b7d3c0](https://github.com/stonith404/pingvin-share/commit/2b7d3c0a8a3e527fc1f7f86795731d5ac77eda49))

## [1.8.1](https://github.com/stonith404/pingvin-share/compare/v1.8.0...v1.8.1) (2025-01-04)


### Bug Fixes

* wrong validation for expiration in reverse share modal ([b3ea96c](https://github.com/stonith404/pingvin-share/commit/b3ea96c1916980863fc6903c64cd2a7b32d66cfb))

## [1.8.0](https://github.com/stonith404/pingvin-share/compare/v1.7.2...v1.8.0) (2025-01-02)


### Features

* add legal page with configuration options ([#724](https://github.com/stonith404/pingvin-share/issues/724)) ([df1ffaa](https://github.com/stonith404/pingvin-share/commit/df1ffaa2bcc047668cdc207cf8f86d821778cf44))
* improve UI for timespan inputs on admin page ([#726](https://github.com/stonith404/pingvin-share/issues/726)) ([36afbf9](https://github.com/stonith404/pingvin-share/commit/36afbf91b7ba13e5ce42f2d91ec9898363a560b1))
* **MyShares:** show information about own share security options ([#720](https://github.com/stonith404/pingvin-share/issues/720)) ([b58dcdb](https://github.com/stonith404/pingvin-share/commit/b58dcdba0b8688b286be4cc71796e2862553972a))
* **UI:** improve filesize input and use it in settings ([#721](https://github.com/stonith404/pingvin-share/issues/721)) ([53c0551](https://github.com/stonith404/pingvin-share/commit/53c05518dfef4f65d76f5a1b301d0c5f8735576a))

## [1.7.2](https://github.com/stonith404/pingvin-share/compare/v1.7.1...v1.7.2) (2024-12-28)


### Bug Fixes

* crash on zip download if zip is larger than 4GB ([#709](https://github.com/stonith404/pingvin-share/issues/709)) ([bfd4049](https://github.com/stonith404/pingvin-share/commit/bfd4049c154caae037db0458863e5c8c5d398848))

## [1.7.1](https://github.com/stonith404/pingvin-share/compare/v1.7.0...v1.7.1) (2024-12-24)


### Bug Fixes

* incorrect ownership of the public folder ([6a97cc2](https://github.com/stonith404/pingvin-share/commit/6a97cc279c51bf125b9b516d1795f85b208e6ad5))

## [1.7.0](https://github.com/stonith404/pingvin-share/compare/v1.6.1...v1.7.0) (2024-12-19)


### Features

* add support for S3 as a storage provider  ([#659](https://github.com/stonith404/pingvin-share/issues/659)) ([5a54fe4](https://github.com/stonith404/pingvin-share/commit/5a54fe4cb7d9c22740edd8619c0a51044ca8c791))

## [1.6.1](https://github.com/stonith404/pingvin-share/compare/v1.6.0...v1.6.1) (2024-11-26)


### Bug Fixes

* error for non oidc oauth clients ([ba2e7e1](https://github.com/stonith404/pingvin-share/commit/ba2e7e122c45bfb2a783b15438112a79fee0c307))

## [1.6.0](https://github.com/stonith404/pingvin-share/compare/v1.5.0...v1.6.0) (2024-11-25)


### Features

* add config variable to specify the requested OIDC sopes ([da54ce6](https://github.com/stonith404/pingvin-share/commit/da54ce6ee020a9718f55ec30c614607d411f55c8))


### Bug Fixes

* add validation for share id and zip compression config variables ([3160f90](https://github.com/stonith404/pingvin-share/commit/3160f90e1d4bb3d6aa4017e98e400929fc4d3b2e))

## [1.5.0](https://github.com/stonith404/pingvin-share/compare/v1.4.0...v1.5.0) (2024-11-24)


### Features

* **share:** add share ID length setting ([#677](https://github.com/stonith404/pingvin-share/issues/677)) ([9d4bb55](https://github.com/stonith404/pingvin-share/commit/9d4bb55a0945450f8a42c212d7f23983db38f37f))


### Bug Fixes

* totp can't be enabled if user is a ldap user ([c8f05f2](https://github.com/stonith404/pingvin-share/commit/c8f05f2475a5a54550cf64ef57c8b612580273be))

## [1.4.0](https://github.com/stonith404/pingvin-share/compare/v1.3.0...v1.4.0) (2024-11-17)


### Features

* add "creatorEmail" config bariable to share recipient email message ([c7dacb2](https://github.com/stonith404/pingvin-share/commit/c7dacb26e87504a1c5e6b0d87cdcd5ed91b9cdf5))


### Bug Fixes

* remote arbitrary file overwrite on file upload endpoint ([6cf5c66](https://github.com/stonith404/pingvin-share/commit/6cf5c66fe2eda1e0a525edf7440d047fe2f0e35b))

## [1.3.0](https://github.com/stonith404/pingvin-share/compare/v1.2.4...v1.3.0) (2024-11-14)


### Features

* add 'secureCookies' configuration variable to explicitly set the secure flag and prevent confusion ([4ce6420](https://github.com/stonith404/pingvin-share/commit/4ce64206be7440a99299e1ed238ced7408c0563d))
* add confirm dialog for leaving the page if an upload is in progress ([d8084e4](https://github.com/stonith404/pingvin-share/commit/d8084e401d7572b2d6e38ffa20cb678a0fb0e615))


### Bug Fixes

* improve share completed dialog redirection for reverse shares ([4ef7ebb](https://github.com/stonith404/pingvin-share/commit/4ef7ebb0622f16d2d2c4d114b5fc15298e2ba24f))
* prevent deletion of last admin account ([e1a5d19](https://github.com/stonith404/pingvin-share/commit/e1a5d195448e3d741b77fb982ce515489a360562))
* throw error if no disk space is left ([c26de4e](https://github.com/stonith404/pingvin-share/commit/c26de4e881edfe6c7db617c0aeba89871397ebe2))
* use current window url instead of app url in frontend ([6f45c3b](https://github.com/stonith404/pingvin-share/commit/6f45c3b1fbf4a95b29e5742878b55a1afa0b8886))

## [1.2.4](https://github.com/stonith404/pingvin-share/compare/v1.2.3...v1.2.4) (2024-10-24)


### Bug Fixes

* don't enforce password lenght for sign in form because of LDAP ([428c1d2](https://github.com/stonith404/pingvin-share/commit/428c1d2b993a05a25cc94aabe56216b9ab969fa1))
* use app name as totp issuer ([c89ca7e](https://github.com/stonith404/pingvin-share/commit/c89ca7e64b08f437dd1b7e9bf2b9d674cc612228))

## [1.2.3](https://github.com/stonith404/pingvin-share/compare/v1.2.2...v1.2.3) (2024-10-23)


### Bug Fixes

* share password can be bypassed if a deleted share with the same id was visited before ([acbff6e](https://github.com/stonith404/pingvin-share/commit/acbff6e129d236452180f8b96775457d135ac080))

## [1.2.2](https://github.com/stonith404/pingvin-share/compare/v1.2.1...v1.2.2) (2024-10-18)


### Bug Fixes

* **admin:** change general config icon to gear ([#649](https://github.com/stonith404/pingvin-share/issues/649)) ([958b79d](https://github.com/stonith404/pingvin-share/commit/958b79d787585c367a693872fd105a326e6e8d38))
* environment variable `API_URL` can't be changed ([fe085b5](https://github.com/stonith404/pingvin-share/commit/fe085b58a5f3c0152df12957aa150c0876c2a074))

## [1.2.1](https://github.com/stonith404/pingvin-share/compare/v1.2.0...v1.2.1) (2024-10-15)


### Bug Fixes

* disallow passwort reset if it's a ldap user ([2e69224](https://github.com/stonith404/pingvin-share/commit/2e692241c57b001c9312302523c6374c0c24ea0c))
* error message for invalid max use count of reverse share ([613bae9](https://github.com/stonith404/pingvin-share/commit/613bae90330a76c0964352a3fe927df3697309eb))
* **oauth:** add `post_logout_redirect_uri` to OAuth logout redirect URI ([#638](https://github.com/stonith404/pingvin-share/issues/638)) ([bfbe8de](https://github.com/stonith404/pingvin-share/commit/bfbe8de98a6a7a2d32dd8d4dddbcc1d4ce6388f4))
* share can't be created if an invalid email is entered in mail recipients ([d5cd300](https://github.com/stonith404/pingvin-share/commit/d5cd3002a1661e58d584e12280be36f17948c38c))
* trim username, email and password on sign in and sign up page ([77a092a](https://github.com/stonith404/pingvin-share/commit/77a092a3cf089a4aa8b9897b5ad14e5500181d10))

## [1.2.0](https://github.com/stonith404/pingvin-share/compare/v1.1.3...v1.2.0) (2024-10-14)


### Features

* **oauth:** add ability to limit user IDs for Discord authentication ([#621](https://github.com/stonith404/pingvin-share/issues/621)) ([5883dff](https://github.com/stonith404/pingvin-share/commit/5883dff4cf0abe99b3ac8f0b56fdc9d04e80b51c))
* **oauth:** Add option to logout from OpenID Connect provider ([2b3ce3f](https://github.com/stonith404/pingvin-share/commit/2b3ce3ffd250f7e3052d43c1c1e76947abf91e55)), closes [#598](https://github.com/stonith404/pingvin-share/issues/598)


### Bug Fixes

* use unique port env variable for backend ([d6b8b56](https://github.com/stonith404/pingvin-share/commit/d6b8b56247814087c2b676fe2367300172b5a94b))

## [1.1.3](https://github.com/stonith404/pingvin-share/compare/v1.1.2...v1.1.3) (2024-09-27)


### Features

* improve the LDAP implementation ([#615](https://github.com/stonith404/pingvin-share/issues/615)) ([3310fe5](https://github.com/stonith404/pingvin-share/commit/3310fe53b3e4c89db78d57ede6c8d57d8137ecc1)), closes [#601](https://github.com/stonith404/pingvin-share/issues/601)


### Bug Fixes

* omit invalid username characters in oidc registration ([adc4af9](https://github.com/stonith404/pingvin-share/commit/adc4af996d30b295b06e4ee517aa53be62c0f6c1))

## [1.1.2](https://github.com/stonith404/pingvin-share/compare/v1.1.1...v1.1.2) (2024-09-24)


### Bug Fixes

* disable auto complete for email recipients and share password ([ee73293](https://github.com/stonith404/pingvin-share/commit/ee73293c0f822d3e79cfefd096c656d4c36a12d1))
* enable secure cookies if app url starts with https ([69752b8](https://github.com/stonith404/pingvin-share/commit/69752b8b417edda1ab4a4acedbdda09d545d6df8))

## [1.1.1](https://github.com/stonith404/pingvin-share/compare/v1.1.0...v1.1.1) (2024-09-18)


### Features

* add environment variable to trust the reverse proxy ([b13a81a](https://github.com/stonith404/pingvin-share/commit/b13a81a88ca871c5714b2ed52d0e12fb7ceca176))


### Bug Fixes

* disable email login if ldap is enabled ([d9cfe69](https://github.com/stonith404/pingvin-share/commit/d9cfe697d66e9db7bfbc2252b3700580793ce9bb))

## [1.1.0](https://github.com/stonith404/pingvin-share/compare/v1.0.4...v1.1.0) (2024-09-14)


### Features

* allow smpt without username and password ([8b3e28b](https://github.com/stonith404/pingvin-share/commit/8b3e28bac83e5326234096445395046ebdb0c4d7))
* auto redirect to oauth provider ([7dc2e56](https://github.com/stonith404/pingvin-share/commit/7dc2e56fee1afc1078774cc702c0f1fee9bae938))

## [1.0.4](https://github.com/stonith404/pingvin-share/compare/v1.0.3...v1.0.4) (2024-09-06)


### Bug Fixes

* oauth2 login can fail in some cases because the user can't be found ([92e1e82](https://github.com/stonith404/pingvin-share/commit/92e1e82e095075edf04019887f9c2048c21d00d6))

## [1.0.3](https://github.com/stonith404/pingvin-share/compare/v1.0.2...v1.0.3) (2024-09-03)


### Bug Fixes

* improve oidc error logging ([dee7098](https://github.com/stonith404/pingvin-share/commit/dee70987eb74eda4a9ab7332522fa5540cee9761))

## [1.0.2](https://github.com/stonith404/pingvin-share/compare/v1.0.1...v1.0.2) (2024-08-28)


### Bug Fixes

* default logo not displayed on fresh installations ([3e0735c](https://github.com/stonith404/pingvin-share/commit/3e0735c62079ac777fd08051b7e7602eebf74a5d))

## [1.0.1](https://github.com/stonith404/pingvin-share/compare/v1.0.0...v1.0.1) (2024-08-25)


### Features

* **email:** add {email} placeholder to user invitation email ([#564](https://github.com/stonith404/pingvin-share/issues/564)) ([8c5c696](https://github.com/stonith404/pingvin-share/commit/8c5c696c514a5fb450462184240b21553d7f1532))


### Bug Fixes

* **translations:** add missing string for ldap group ([64efac5](https://github.com/stonith404/pingvin-share/commit/64efac5b685bf2de9d65c6a4f8890d45afe6476d))

## [1.0.0](https://github.com/stonith404/pingvin-share/compare/v0.29.0...v1.0.0) (2024-08-25)


### Features

* **ldap:** Adding support for LDAP authentication ([#554](https://github.com/stonith404/pingvin-share/issues/554)) ([4186a76](https://github.com/stonith404/pingvin-share/commit/4186a768b310855282bc4876d1f294700963b8f5))


### Bug Fixes

* get started button on home page not working when sign-up is disabled ([4924f76](https://github.com/stonith404/pingvin-share/commit/4924f763947c9a6b79ba0d85887f104ed9545c78))
* internal server error if user has no password when trying to sign in ([9c381a2](https://github.com/stonith404/pingvin-share/commit/9c381a2ed6b3b7dfd95d4278889b937ffb85e01b))

## [0.29.0](https://github.com/stonith404/pingvin-share/compare/v0.28.0...v0.29.0) (2024-07-30)


### Features

* add more options to reverse shares ([#495](https://github.com/stonith404/pingvin-share/issues/495)) ([fe735f9](https://github.com/stonith404/pingvin-share/commit/fe735f9704c9d96398f3127a559e17848b08d140)), closes [#155](https://github.com/stonith404/pingvin-share/issues/155)
* sort share files by name by default ([27ee9fb](https://github.com/stonith404/pingvin-share/commit/27ee9fb6cb98177661bed20a0baa399b27e70b7e))


### Reverts

* Revert "fix: set max age of access token cookie to 15 minutes" ([14c2185](https://github.com/stonith404/pingvin-share/commit/14c2185e6f1a81d63e25fbeec3e30a54cf6a44c5))

## [0.28.0](https://github.com/stonith404/pingvin-share/compare/v0.27.0...v0.28.0) (2024-07-22)


### Features

* **auth:** Add role-based access management from OpenID Connect ([#535](https://github.com/stonith404/pingvin-share/issues/535)) ([70fd2d9](https://github.com/stonith404/pingvin-share/commit/70fd2d94be3411cc430f5c56e522028398127efb))


### Bug Fixes

* store only 10 share tokens in the cookies and clear the expired ones ([e5a0c64](https://github.com/stonith404/pingvin-share/commit/e5a0c649e36e0db419d04446affe2564c45cf321))

## [0.27.0](https://github.com/stonith404/pingvin-share/compare/v0.26.0...v0.27.0) (2024-07-11)


### Features

* add logs for successful registration, successful login and failed login ([d2bfb9a](https://github.com/stonith404/pingvin-share/commit/d2bfb9a55fdad6a05377b8552471cf1151304c90))
* **auth:** Allow to hide username / password login form when OAuth is enabled ([#518](https://github.com/stonith404/pingvin-share/issues/518)) ([e1a68f7](https://github.com/stonith404/pingvin-share/commit/e1a68f75f7b034f1ef9e45f26de584f13e355589)), closes [#489](https://github.com/stonith404/pingvin-share/issues/489)
* **smtp:** allow unauthorized mail server certificates ([#525](https://github.com/stonith404/pingvin-share/issues/525)) ([083d82c](https://github.com/stonith404/pingvin-share/commit/083d82c28b835c178f076e89ef8f5885e8ea31cb))

## [0.26.0](https://github.com/stonith404/pingvin-share/compare/v0.25.0...v0.26.0) (2024-07-03)


### Features

* **backend:** Make session duration configurable ([#512](https://github.com/stonith404/pingvin-share/issues/512)) ([367f804](https://github.com/stonith404/pingvin-share/commit/367f804a494c85b4caf879d51982339fb6b86ba1)), closes [#507](https://github.com/stonith404/pingvin-share/issues/507)


### Bug Fixes

* **oauth:** provider username is ignored when signing up using OAuth ([#511](https://github.com/stonith404/pingvin-share/issues/511)) ([31366d9](https://github.com/stonith404/pingvin-share/commit/31366d961f5827c200038b65ec9de5d4ddc8b898)), closes [#505](https://github.com/stonith404/pingvin-share/issues/505)
* set max age of access token cookie to 15 minutes ([2dac385](https://github.com/stonith404/pingvin-share/commit/2dac38560b6c54b6e7676dcd4682bfa57973292f))

## [0.25.0](https://github.com/stonith404/pingvin-share/compare/v0.24.2...v0.25.0) (2024-06-10)


### Features

* add auto open share modal config for global. ([#474](https://github.com/stonith404/pingvin-share/issues/474)) ([4fd2903](https://github.com/stonith404/pingvin-share/commit/4fd29037a08dbe505bdd8cf20f6f114cbade8483))
* **frontend:** locale for dates and tooltip for copy link button ([#492](https://github.com/stonith404/pingvin-share/issues/492)) ([1c7832a](https://github.com/stonith404/pingvin-share/commit/1c7832ad1fb445fd1dbe1c111be5a331eaa4b797))


### Bug Fixes

* share size not displayed on my shares page ([c0cc16f](https://github.com/stonith404/pingvin-share/commit/c0cc16fa430bc64afb024c19d5faf24456bd417c))

## [0.24.2](https://github.com/stonith404/pingvin-share/compare/v0.24.1...v0.24.2) (2024-05-22)


### Bug Fixes

* admin couldn't delete shares created by anonymous users ([7afda85](https://github.com/stonith404/pingvin-share/commit/7afda85f03d410a6c611860d0c3fb2b88a2e3679))
* whitespace in title on homepage ([74cd520](https://github.com/stonith404/pingvin-share/commit/74cd520cb8c4ea87822ab6d54c0bf010455f401b))

## [0.24.1](https://github.com/stonith404/pingvin-share/compare/v0.24.0...v0.24.1) (2024-05-04)


### Bug Fixes

* error on admin share management page if a share was created by an anonymous user ([c999df1](https://github.com/stonith404/pingvin-share/commit/c999df15e04a927f6e952db3c807b9591fb14894))

## [0.24.0](https://github.com/stonith404/pingvin-share/compare/v0.23.1...v0.24.0) (2024-05-04)


### Features

* add admin-exclusive share-management page ([#461](https://github.com/stonith404/pingvin-share/issues/461)) ([3b1c9f1](https://github.com/stonith404/pingvin-share/commit/3b1c9f1efb7d02469e92537a2d1378b6cb412878))
* add name property to share ([#462](https://github.com/stonith404/pingvin-share/issues/462)) ([b717663](https://github.com/stonith404/pingvin-share/commit/b717663b5c3a4a98e361e7e39b680f4852537c59))

## [0.23.1](https://github.com/stonith404/pingvin-share/compare/v0.23.0...v0.23.1) (2024-04-05)


### Bug Fixes

* **backend:** crash on unhandled promise rejections ([1da4fee](https://github.com/stonith404/pingvin-share/commit/1da4feeb895a13d0a0ae754bd716a84e8186d081))
* changing the chunk size needed an app restart ([24e100b](https://github.com/stonith404/pingvin-share/commit/24e100bd7be8bf20778bdf2767aa35cae8d7e502))
* disable js execution on raw file view ([9d1a12b](https://github.com/stonith404/pingvin-share/commit/9d1a12b0d1812214f1fe6fa56e3848091ce4945c))
* incorrect layout on 404 page ([3c5e0ad](https://github.com/stonith404/pingvin-share/commit/3c5e0ad5134ee2d405ac420152b5825102f65bfc))
* normal shares were added to the previous reverse share ([3972589](https://github.com/stonith404/pingvin-share/commit/3972589f76519b03074d916fb2460c795b1f0737))
* redirect vulnerability on error, sign in and totp page ([384fd19](https://github.com/stonith404/pingvin-share/commit/384fd19203b63eeb4b952f83a9e1eaab1b19b90d))

## [0.23.0](https://github.com/stonith404/pingvin-share/compare/v0.22.2...v0.23.0) (2024-04-04)


### Features

* add config variable to adjust chunk size ([0bfbaea](https://github.com/stonith404/pingvin-share/commit/0bfbaea49aad0c695fee6558c89c661687912e4f))


### Bug Fixes

* delete share files if user gets deleted ([e71f6cd](https://github.com/stonith404/pingvin-share/commit/e71f6cd1598ed87366074398042a6b88675587ca))
* error in logs if "allow unauthenticated shares" is enabled ([c6d8188](https://github.com/stonith404/pingvin-share/commit/c6d8188e4e33ba682551a3ca79205ff5a6d7ead5))
* memory leak while uploading files by disabling base64 encoding of chunks ([7a15fbb](https://github.com/stonith404/pingvin-share/commit/7a15fbb4651c2fee32fb4c1ee2c9d7f12323feb0))

## [0.22.2](https://github.com/stonith404/pingvin-share/compare/v0.22.1...v0.22.2) (2024-02-29)


### Bug Fixes

* extend access token cookie expiration ([013b988](https://github.com/stonith404/pingvin-share/commit/013b9886af5629b2ead6000b962267afc761c612))
* reduce refresh access token calls ([1aa3d8e](https://github.com/stonith404/pingvin-share/commit/1aa3d8e5e89b3696cc9554f41e9ce13806dde406))
* replace Nginx with Caddy to fix "premature close" error while downloading larger files ([43bff91](https://github.com/stonith404/pingvin-share/commit/43bff91db2ba4ec68d76e601f7bc42cb7a506bc5))

## [0.22.1](https://github.com/stonith404/pingvin-share/compare/v0.22.0...v0.22.1) (2024-02-18)


### Bug Fixes

* back links on error modals ([f52dffd](https://github.com/stonith404/pingvin-share/commit/f52dffdaac5a893804525913943f3f4f99b7c55a))
* prevent zoom on input field click on mobile ([9c734ec](https://github.com/stonith404/pingvin-share/commit/9c734ec439aeaeebe172caa41bf531e6d8b3fac3))
* replace middleware backend url with local backend url ([76df6f6](https://github.com/stonith404/pingvin-share/commit/76df6f66d965dd751146468abfafb0c6acd46310))
* user `id` and `totpVerified` can't be changed by user ([e663da4](https://github.com/stonith404/pingvin-share/commit/e663da45b1d15f5e6e33118e6a28e1504688034c))
* user enumaration on forgot password page ([64515d7](https://github.com/stonith404/pingvin-share/commit/64515d77cfc116a243d78610395ccc383ba62940))

## [0.22.0](https://github.com/stonith404/pingvin-share/compare/v0.21.5...v0.22.0) (2024-02-04)


### Bug Fixes

* **translations:** typo in string ([c189cd9](https://github.com/stonith404/pingvin-share/commit/c189cd97a502cee8ea79e5187d9288d636d4983c))

## [0.21.5](https://github.com/stonith404/pingvin-share/compare/v0.21.4...v0.21.5) (2024-01-14)


### Bug Fixes

* password can be changed with wrong password ([0ccb836](https://github.com/stonith404/pingvin-share/commit/0ccb8364448d27ea07c8b11972ff454d610893c6))

## [0.21.4](https://github.com/stonith404/pingvin-share/compare/v0.21.3...v0.21.4) (2024-01-09)


### Features

* **frontend:** add navigateToLink button for CopyTextField. close [#372](https://github.com/stonith404/pingvin-share/issues/372). ([#376](https://github.com/stonith404/pingvin-share/issues/376)) ([d775008](https://github.com/stonith404/pingvin-share/commit/d7750086b5b796cfc70d8dc0c7d0ab4bd1996ca0))

## [0.21.3](https://github.com/stonith404/pingvin-share/compare/v0.21.2...v0.21.3) (2024-01-02)


### Bug Fixes

* don't show validation error on upload modal if password or max views are empty ([fe09d0e](https://github.com/stonith404/pingvin-share/commit/fe09d0e25f6fbfc4e1c9302054d3387fe8b1f0ea))

## [0.21.2](https://github.com/stonith404/pingvin-share/compare/v0.21.1...v0.21.2) (2023-12-29)


### Bug Fixes

* missing logo images on fresh installation ([6fb31ab](https://github.com/stonith404/pingvin-share/commit/6fb31abd84b22cd464b6b45bf7ca6f83853e8720))
* missing translations on reset password page ([7a301b4](https://github.com/stonith404/pingvin-share/commit/7a301b455cdea4b1dbc04cc6223e094fee9aca7b))

## [0.21.1](https://github.com/stonith404/pingvin-share/compare/v0.21.0...v0.21.1) (2023-12-20)


### Features

* **oauth:** add oidc username claim ([#357](https://github.com/stonith404/pingvin-share/issues/357)) ([3ea52a2](https://github.com/stonith404/pingvin-share/commit/3ea52a24ef7c3b6845bc13382616ea0c8d784585))

## [0.21.0](https://github.com/stonith404/pingvin-share/compare/v0.20.3...v0.21.0) (2023-12-01)


### Features

* **oauth:** limited discord server sign-in ([#346](https://github.com/stonith404/pingvin-share/issues/346)) ([5f94c72](https://github.com/stonith404/pingvin-share/commit/5f94c7295ab8594ed2ed615628214e869a02da2d))

## [0.20.3](https://github.com/stonith404/pingvin-share/compare/v0.20.2...v0.20.3) (2023-11-17)


### Bug Fixes

* max expiration gets ignored if expiration is set to "never" ([330eef5](https://github.com/stonith404/pingvin-share/commit/330eef51e4f3f3fb29833bc9337e705553340aaa))

## [0.20.2](https://github.com/stonith404/pingvin-share/compare/v0.20.1...v0.20.2) (2023-11-11)


### Bug Fixes

* **oauth:** github and discord login error ([#323](https://github.com/stonith404/pingvin-share/issues/323)) ([fd44f42](https://github.com/stonith404/pingvin-share/commit/fd44f42f28c0fa2091876b138f170202d9fde04e)), closes [#322](https://github.com/stonith404/pingvin-share/issues/322) [#302](https://github.com/stonith404/pingvin-share/issues/302)
* reverse shares couldn't be created unauthenticated ([966ce26](https://github.com/stonith404/pingvin-share/commit/966ce261cb4ad99efaadef5c36564fdfaed0d5c4))

## [0.20.1](https://github.com/stonith404/pingvin-share/compare/v0.20.0...v0.20.1) (2023-11-05)


### Bug Fixes

* share information text color in light mode ([1138cd0](https://github.com/stonith404/pingvin-share/commit/1138cd02b0b6ac1d71c4dbc2808110c672237190))

## [0.20.0](https://github.com/stonith404/pingvin-share/compare/v0.19.2...v0.20.0) (2023-11-04)


### Features

* ability to add and delete files of existing share ([#306](https://github.com/stonith404/pingvin-share/issues/306)) ([98380e2](https://github.com/stonith404/pingvin-share/commit/98380e2d48cc8ffa831d9b69cf5c0e8a40e28862))

## [0.19.2](https://github.com/stonith404/pingvin-share/compare/v0.19.1...v0.19.2) (2023-11-03)


### Features

* ability to limit the max expiration of a share ([bbfc9d6](https://github.com/stonith404/pingvin-share/commit/bbfc9d6f147eea404f011c3af9d7dc7655c3d21d))
* change totp issuer to display logo in 2FAS app ([e0fbbec](https://github.com/stonith404/pingvin-share/commit/e0fbbeca3c1a858838b20aeead52694772b7d871))


### Bug Fixes

* jwt secret changes on application restart ([33742a0](https://github.com/stonith404/pingvin-share/commit/33742a043d6549783984ae7e8a3c30f0fe3917de))
* wrong validation of setting max share expiration to `0` ([acc35f4](https://github.com/stonith404/pingvin-share/commit/acc35f47178e230f50ce54d6f1ad5370caa3382d))

## [0.19.1](https://github.com/stonith404/pingvin-share/compare/v0.19.0...v0.19.1) (2023-10-22)


### Bug Fixes

* **oauth:** fix wrong redirectUri in oidc after change appUrl ([#296](https://github.com/stonith404/pingvin-share/issues/296)) ([119b1ec](https://github.com/stonith404/pingvin-share/commit/119b1ec840ad7f4e1c7c4bb476bf1eeed91d9a1a))

## [0.19.0](https://github.com/stonith404/pingvin-share/compare/v0.18.2...v0.19.0) (2023-10-22)


### Features

* **auth:** add OAuth2 login ([#276](https://github.com/stonith404/pingvin-share/issues/276)) ([02cd98f](https://github.com/stonith404/pingvin-share/commit/02cd98fa9cf9865d91494848aabaf42b19e4957b)), closes [#278](https://github.com/stonith404/pingvin-share/issues/278) [#279](https://github.com/stonith404/pingvin-share/issues/279) [#281](https://github.com/stonith404/pingvin-share/issues/281)


### Bug Fixes

* delete unfinished shares after a day ([d327bc3](https://github.com/stonith404/pingvin-share/commit/d327bc355c8583231e058731934cf51ab25d9ce5))

## [0.18.2](https://github.com/stonith404/pingvin-share/compare/v0.18.1...v0.18.2) (2023-10-09)


### Bug Fixes

* disable image optimizations for logo to prevent caching issues with custom logos ([3891900](https://github.com/stonith404/pingvin-share/commit/38919003e9091203b507d0f0b061f4a1835ff4f4))
* memory leak while downloading large files ([97e7d71](https://github.com/stonith404/pingvin-share/commit/97e7d7190dfe219caf441dffcd7830c304c3c939))

## [0.18.1](https://github.com/stonith404/pingvin-share/compare/v0.18.0...v0.18.1) (2023-09-22)


### Bug Fixes

* permission changes of docker container brakes existing installations ([6a4108e](https://github.com/stonith404/pingvin-share/commit/6a4108ed6138e7297e66fd1e38450f23afe99aae))

## [0.18.0](https://github.com/stonith404/pingvin-share/compare/v0.17.5...v0.18.0) (2023-09-21)


### Features

* show upload modal on file drop ([13e7a30](https://github.com/stonith404/pingvin-share/commit/13e7a30bb96faeb25936ff08a107834fd7af5766))


### Bug Fixes

* **docker:** Updated to newest version of alpine linux and fixed missing dependencies ([#255](https://github.com/stonith404/pingvin-share/issues/255)) ([6fa7af7](https://github.com/stonith404/pingvin-share/commit/6fa7af79051c964060bd291c9faad90fc01a1b72))
* nextjs proxy warning ([e9efbc1](https://github.com/stonith404/pingvin-share/commit/e9efbc17bcf4827e935e2018dcdf3b70a9a49991))

## [0.17.5](https://github.com/stonith404/pingvin-share/compare/v0.17.4...v0.17.5) (2023-09-03)


### Features

* **localization:** Added thai language ([#231](https://github.com/stonith404/pingvin-share/issues/231)) ([bddb87b](https://github.com/stonith404/pingvin-share/commit/bddb87b9b3ec5426a3c7a14a96caf2eb45b93ff7))


### Bug Fixes

* autocomplete on create share modal ([d4e8d4f](https://github.com/stonith404/pingvin-share/commit/d4e8d4f58b9b7d10b865eff49aa784547891c4e8))
* missing translation ([7647a9f](https://github.com/stonith404/pingvin-share/commit/7647a9f620cbc5d38e019225a680a53bd3027698))

## [0.17.4](https://github.com/stonith404/pingvin-share/compare/v0.17.3...v0.17.4) (2023-08-01)


### Bug Fixes

* redirection to `localhost:3000` ([ea0d521](https://github.com/stonith404/pingvin-share/commit/ea0d5216e89346b8d3ef0277b76fdc6302e9de15))

## [0.17.3](https://github.com/stonith404/pingvin-share/compare/v0.17.2...v0.17.3) (2023-07-31)


### Bug Fixes

* logo doesn't get loaded correctly ([9ba2b4c](https://github.com/stonith404/pingvin-share/commit/9ba2b4c82cdad9097b33f0451771818c7b972a6b))
* share expiration never doesn't work if using another language than English ([a47d080](https://github.com/stonith404/pingvin-share/commit/a47d080657e1d08ef06ec7425d8bdafd5a26c24a))

## [0.17.2](https://github.com/stonith404/pingvin-share/compare/v0.17.1...v0.17.2) (2023-07-31)


### Bug Fixes

* `ECONNREFUSED` with Docker ipv6 enabled ([c9a2a46](https://github.com/stonith404/pingvin-share/commit/c9a2a469c67d3c3cd08179b44e2bf82208f05177))

## [0.17.1](https://github.com/stonith404/pingvin-share/compare/v0.17.0...v0.17.1) (2023-07-30)


### Bug Fixes

* rename pt-PT.ts to pt-BR.ts ([2584bb0](https://github.com/stonith404/pingvin-share/commit/2584bb0d48c761940eafc03d5cd98d47e7a5b0ae))

## [0.17.0](https://github.com/stonith404/pingvin-share/compare/v0.16.1...v0.17.0) (2023-07-23)


### Features

* ability to define zip compression level ([7827b68](https://github.com/stonith404/pingvin-share/commit/7827b687fa022e86a2643e7a1951af8c7e80608c))
* add note to language picker ([7f0c31c](https://github.com/stonith404/pingvin-share/commit/7f0c31c2e09b3ee9aae6c3dfb54fac2f2b1dfe23))
* add share url alias `/s` ([231a2e9](https://github.com/stonith404/pingvin-share/commit/231a2e95b9734cf4704454e1945698753dbb378b))
* localization ([#196](https://github.com/stonith404/pingvin-share/issues/196)) ([b9f6e3b](https://github.com/stonith404/pingvin-share/commit/b9f6e3bd08dcfc050048fba582b35958bc7b6184))
* update default value of `maxSize` from `1073741824` to `1000000000` ([389dc87](https://github.com/stonith404/pingvin-share/commit/389dc87cac775d916d0cff9b71d3c5ff90bfe916))


### Bug Fixes

* confusion between GB and GiB ([5816b39](https://github.com/stonith404/pingvin-share/commit/5816b39fc6ef6fe6b7cf8e7925aa297561f5b796))
* mistakes in English translations ([70b425b](https://github.com/stonith404/pingvin-share/commit/70b425b3807be79a3b518cc478996c71dffcf986))
* wrong layout if button text is too long in modals ([f4c88ae](https://github.com/stonith404/pingvin-share/commit/f4c88aeb0823c2c18535c25fcf8e16afa8b53a56))

### [0.16.1](https://github.com/stonith404/pingvin-share/compare/v0.16.0...v0.16.1) (2023-07-10)


### Features

* Adding reverse share ability to copy the link ([#191](https://github.com/stonith404/pingvin-share/issues/191)) ([7574eb3](https://github.com/stonith404/pingvin-share/commit/7574eb3191f21aadd64f436e9e7c78d3e3973a07)), closes [#178](https://github.com/stonith404/pingvin-share/issues/178) [#181](https://github.com/stonith404/pingvin-share/issues/181)
* Adding reverse shares' shares a clickable link ([#190](https://github.com/stonith404/pingvin-share/issues/190)) ([0276294](https://github.com/stonith404/pingvin-share/commit/0276294f5219a7edcc762bc52391b6720cfd741d))


### Bug Fixes

* set link default value to random ([#192](https://github.com/stonith404/pingvin-share/issues/192)) ([a1ea7c0](https://github.com/stonith404/pingvin-share/commit/a1ea7c026594a54eafd52f764eecbf06e1bb4d4e)), closes [#178](https://github.com/stonith404/pingvin-share/issues/178) [#181](https://github.com/stonith404/pingvin-share/issues/181)

## [0.16.0](https://github.com/stonith404/pingvin-share/compare/v0.15.0...v0.16.0) (2023-07-09)


### Features

* Adding more informations on My Shares page (table and modal) ([#174](https://github.com/stonith404/pingvin-share/issues/174)) ([1466240](https://github.com/stonith404/pingvin-share/commit/14662404614f15bc25384d924d8cb0458ab06cd8))
* Adding the possibility of copying the link by clicking text and icons ([#171](https://github.com/stonith404/pingvin-share/issues/171)) ([348852c](https://github.com/stonith404/pingvin-share/commit/348852cfa4275f5c642669b43697f83c35333044))

## [0.15.0](https://github.com/stonith404/pingvin-share/compare/v0.14.1...v0.15.0) (2023-05-09)


### Features

* add env variables for port, database url and data dir  ([98c0de7](https://github.com/stonith404/pingvin-share/commit/98c0de78e8a73e3e5bf0928226cfb8a024b566a1))
* add healthcheck endpoint ([5132d17](https://github.com/stonith404/pingvin-share/commit/5132d177b8ab4e00a7e701e9956222fa2352d42c))
* allow to configure clamav with environment variables ([1df5c71](https://github.com/stonith404/pingvin-share/commit/1df5c7123e4ca8695f4f1b7d49f46cdf147fb920))
* configure ports, db url and api url with env variables ([e5071cb](https://github.com/stonith404/pingvin-share/commit/e5071cba1204093197b72e18d024b484e72e360a))

### [0.14.1](https://github.com/stonith404/pingvin-share/compare/v0.14.0...v0.14.1) (2023-04-07)


### Bug Fixes

* boolean config variables can't be set to false ([39a7451](https://github.com/stonith404/pingvin-share/commit/39a74510c1f00466acaead39f7bee003b3db60d7))

## [0.14.0](https://github.com/stonith404/pingvin-share/compare/v0.13.1...v0.14.0) (2023-04-01)


### Features

* **share, config:** more variables, placeholder and reset default ([#132](https://github.com/stonith404/pingvin-share/issues/132)) ([beece56](https://github.com/stonith404/pingvin-share/commit/beece56327da141c222fd9f5259697df6db9347a))


### Bug Fixes

* bool config variable can't be changed ([0e5c673](https://github.com/stonith404/pingvin-share/commit/0e5c67327092e4751208e559a2b0d5ee2b91b6e3))

### [0.13.1](https://github.com/stonith404/pingvin-share/compare/v0.13.0...v0.13.1) (2023-03-14)


### Bug Fixes

* empty file can't be uploaded in chrome ([9f2097e](https://github.com/stonith404/pingvin-share/commit/9f2097e788dfb79c2f95085025934c3134a3eb38))

## [0.13.0](https://github.com/stonith404/pingvin-share/compare/v0.12.1...v0.13.0) (2023-03-14)


### Features

* add preview modal ([c807d20](https://github.com/stonith404/pingvin-share/commit/c807d208d8f0518f6390f9f0f3d0eb00c12d213b))
* sort shared files ([b25c30d](https://github.com/stonith404/pingvin-share/commit/b25c30d1ed57230096b17afaf8545c7b0ef2e4b1))


### Bug Fixes

* replace "pingvin share" with dynamic app name ([f55aa80](https://github.com/stonith404/pingvin-share/commit/f55aa805167f31864cb07e269a47533927cb533c))
* set password manually input not shown ([8ff417a](https://github.com/stonith404/pingvin-share/commit/8ff417a013a45a777308f71c4f0d1817bfeed6be))
* show line breaks in txt preview ([37e765d](https://github.com/stonith404/pingvin-share/commit/37e765ddc7b19554bc6fb50eb969984b58bf3cc5))
* upload file if it is 0 bytes ([f82099f](https://github.com/stonith404/pingvin-share/commit/f82099f36eb4699385fc16dfb0e0c02e5d55b1e3))

### [0.12.1](https://github.com/stonith404/pingvin-share/compare/v0.12.0...v0.12.1) (2023-03-11)


### Bug Fixes

* 48px icon does not update ([753dbe8](https://github.com/stonith404/pingvin-share/commit/753dbe83b770814115a2576c7a50e1bac9dc8ce1))

## [0.12.0](https://github.com/stonith404/pingvin-share/compare/v0.11.1...v0.12.0) (2023-03-10)


### Features

* ability to change logo in frontend ([8403d7e](https://github.com/stonith404/pingvin-share/commit/8403d7e14ded801c3842a9b3fd87c3f6824c519e))


### Bug Fixes

* crypto is not defined ([8f71fd3](https://github.com/stonith404/pingvin-share/commit/8f71fd343506506532c1a24a4c66a16b1021705f))
* home page shown even if disabled ([3ad6b03](https://github.com/stonith404/pingvin-share/commit/3ad6b03b6bd80168870049582683077b689fa548))

### [0.11.1](https://github.com/stonith404/pingvin-share/compare/v0.11.0...v0.11.1) (2023-03-05)


### Bug Fixes

* old config variable prevents to create a share ([8b77e81](https://github.com/stonith404/pingvin-share/commit/8b77e81d4c1b8a2bf798595f5a66079c40734e09))

## [0.11.0](https://github.com/stonith404/pingvin-share/compare/v0.10.2...v0.11.0) (2023-03-04)


### Features

* custom branding ([#112](https://github.com/stonith404/pingvin-share/issues/112)) ([fddad3e](https://github.com/stonith404/pingvin-share/commit/fddad3ef708c27052a8bf46f3076286d102f6d7e))
* invite new user with email ([f984050](https://github.com/stonith404/pingvin-share/commit/f9840505b82fcb04364a79576f186b76cc75f5c0))


### Bug Fixes

* frontend error when user deleted ([0317f3a](https://github.com/stonith404/pingvin-share/commit/0317f3a508dc88ffe2c33413704f7df03a2372ea))

### [0.10.2](https://github.com/stonith404/pingvin-share/compare/v0.10.1...v0.10.2) (2023-02-13)


### Bug Fixes

* pdf preview tries to render on server ([c3af0fe](https://github.com/stonith404/pingvin-share/commit/c3af0fe097582f69b63ed1ad18fb71bff334d32a))

### [0.10.1](https://github.com/stonith404/pingvin-share/compare/v0.10.0...v0.10.1) (2023-02-12)


### Bug Fixes

* non administrator user redirection error while setup isn't finished ([dc8cf3d](https://github.com/stonith404/pingvin-share/commit/dc8cf3d5ca6b4f8a8f243b8e0b05e09738cf8b61))
* setup wizard doesn't redirect after completion ([7cd9dff](https://github.com/stonith404/pingvin-share/commit/7cd9dff637900098c9f6e46ccade37283d47321b))

## [0.10.0](https://github.com/stonith404/pingvin-share/compare/v0.9.0...v0.10.0) (2023-02-10)


### ⚠ BREAKING CHANGES

* reset password with email

### Features

* allow multiple shares with one reverse share link ([ccdf8ea](https://github.com/stonith404/pingvin-share/commit/ccdf8ea3ae1e7b8520c5b1dd9bea18b1b3305f35))
* **frontend:** server side rendering to improve performance ([38de022](https://github.com/stonith404/pingvin-share/commit/38de022215a9b99c2eb36654f8dbb1e17ca87aba))
* reset password with email ([5d1a7f0](https://github.com/stonith404/pingvin-share/commit/5d1a7f0310df2643213affd2a0d1785b7e0af398))


### Bug Fixes

* delete all shares of reverse share ([86a7379](https://github.com/stonith404/pingvin-share/commit/86a737951951c911abd7967d76cb253c4335cb0c))
* invalid redirection after jwt expiry ([82f204e](https://github.com/stonith404/pingvin-share/commit/82f204e8a93e3113dcf65b1881d4943a898602eb))
* setup status doesn't change ([064ef38](https://github.com/stonith404/pingvin-share/commit/064ef38d783b3f351535c2911eb451efd9526d71))
* share creation without reverseShareToken ([b966270](https://github.com/stonith404/pingvin-share/commit/b9662701c42fe6771c07acb869564031accb2932))
* share fails if a share was created with a reverse share link recently ([edc10b7](https://github.com/stonith404/pingvin-share/commit/edc10b72b7884c629a8417c3c82222b135ef7653))

## [0.9.0](https://github.com/stonith404/pingvin-share/compare/v0.8.0...v0.9.0) (2023-01-31)


### Features

* direct file link ([008df06](https://github.com/stonith404/pingvin-share/commit/008df06b5cf48872d4dd68df813370596a4fd468))
* file preview ([91a6b3f](https://github.com/stonith404/pingvin-share/commit/91a6b3f716d37d7831e17a7be1cdb35cb23da705))


### Bug Fixes

* improve send test email UX ([233c26e](https://github.com/stonith404/pingvin-share/commit/233c26e5cfde59e7d51023ef9901dec2b84a4845))

## [0.8.0](https://github.com/stonith404/pingvin-share/compare/v0.7.0...v0.8.0) (2023-01-26)


### Features

* reverse shares ([#86](https://github.com/stonith404/pingvin-share/issues/86)) ([4a5fb54](https://github.com/stonith404/pingvin-share/commit/4a5fb549c6ac808261eb65d28db69510a82efd00))


### Bug Fixes

* Add meta tags to new pages ([bb64f6c](https://github.com/stonith404/pingvin-share/commit/bb64f6c33fc5c5e11f2c777785c96a74b57dfabc))
* admin users were created while the setup wizard wasn't finished ([ad92cfc](https://github.com/stonith404/pingvin-share/commit/ad92cfc852ca6aa121654d747a02628492ae5b89))

## [0.7.0](https://github.com/stonith404/pingvin-share/compare/v0.6.1...v0.7.0) (2023-01-13)


### Features

* add ClamAV to scan for malicious files ([76088cc](https://github.com/stonith404/pingvin-share/commit/76088cc76aedae709f06deaee2244efcf6a22bed))


### Bug Fixes

* invalid github release link on admin page ([349bf47](https://github.com/stonith404/pingvin-share/commit/349bf475cc7fc1141dbd2a9bd2f63153c4d5b41b))

### [0.6.1](https://github.com/stonith404/pingvin-share/compare/v0.6.0...v0.6.1) (2023-01-11)


### Features

* delete all sessions if password was changed ([02e41e2](https://github.com/stonith404/pingvin-share/commit/02e41e243768de34de1bdc8833e83f60db530e55))


### Bug Fixes

* shareUrl uses wrong origin ([f1b44f8](https://github.com/stonith404/pingvin-share/commit/f1b44f87fa64d3b21ca92c9068cb352d0ad51bc0))
* update password doesn't work ([74e8956](https://github.com/stonith404/pingvin-share/commit/74e895610642552c98c0015d0f8347735aaed457))

## [0.6.0](https://github.com/stonith404/pingvin-share/compare/v0.5.1...v0.6.0) (2023-01-09)


### Features

* chunk uploads ([#76](https://github.com/stonith404/pingvin-share/issues/76)) ([653d72b](https://github.com/stonith404/pingvin-share/commit/653d72bcb958268e2f23efae94cccb72faa745af))


### Bug Fixes

* access token refreshes even it is still valid ([c8ad222](https://github.com/stonith404/pingvin-share/commit/c8ad2225e3c9ca79fea494d538b67797fbc7f6ae))
* error message typo ([72c8081](https://github.com/stonith404/pingvin-share/commit/72c8081e7c135ab1f600ed7e3d7a0bf03dabde34))
* migration for v0.5.1 ([f2d4895](https://github.com/stonith404/pingvin-share/commit/f2d4895e50d3da82cef68858752fb7f6293e7a20))
* refresh token expires after 1 day instead of 3 months ([a5bef5d](https://github.com/stonith404/pingvin-share/commit/a5bef5d4a4ae75447ca1f65259c5541edfc87dd8))

### [0.5.1](https://github.com/stonith404/pingvin-share/compare/v0.5.0...v0.5.1) (2023-01-04)


### Features

* show version and show button if new release is available on admin page ([71658ad](https://github.com/stonith404/pingvin-share/commit/71658ad39d7e3638de659e8230fad4e05f60fdd8))
* use cookies for authentication ([faea1ab](https://github.com/stonith404/pingvin-share/commit/faea1abcc4b533f391feaed427e211fef9166fe4))


### Bug Fixes

* email configuration updated without restart ([1117465](https://github.com/stonith404/pingvin-share/commit/11174656e425c4be60e4f7b1ea8463678e5c60d2))

## [0.5.0](https://github.com/stonith404/pingvin-share/compare/v0.4.0...v0.5.0) (2022-12-30)


### Features

* custom mail subject ([cabaee5](https://github.com/stonith404/pingvin-share/commit/cabaee588b50877872d210c870bfb9c95b541921))
* improve config UI ([#69](https://github.com/stonith404/pingvin-share/issues/69)) ([5bc4f90](https://github.com/stonith404/pingvin-share/commit/5bc4f902f6218a09423491404806a4b7fb865c98))
* manually switch color scheme ([ef21bac](https://github.com/stonith404/pingvin-share/commit/ef21bac59b11dc68649ab3b195dcb89d2b192e7b))


### Bug Fixes

* refresh token gets deleted on session end ([e5b50f8](https://github.com/stonith404/pingvin-share/commit/e5b50f855c02aa4b5c9ee873dd5a7ab25759972d))

## [0.4.0](https://github.com/stonith404/pingvin-share/compare/v0.3.6...v0.4.0) (2022-12-21)


### Features

* custom email message ([0616a68](https://github.com/stonith404/pingvin-share/commit/0616a68bd2e0c9cb559ebdf294e353dd3f69c9a5))
* TOTP (two-factor) Authentication ([#55](https://github.com/stonith404/pingvin-share/issues/55)) ([16480f6](https://github.com/stonith404/pingvin-share/commit/16480f6e9572011fadeb981a388b92cb646fa6d9))

### [0.3.6](https://github.com/stonith404/pingvin-share/compare/v0.3.5...v0.3.6) (2022-12-13)


### Features

* add description field to share ([8728fa5](https://github.com/stonith404/pingvin-share/commit/8728fa5207524e9aee26d68eafe1b6fff367d749))


### Bug Fixes

* remove dot in email link ([9b0c08d](https://github.com/stonith404/pingvin-share/commit/9b0c08d0cdeeeef217ccba57f593fea9d8858371))
* rerange accordion items ([844c47e](https://github.com/stonith404/pingvin-share/commit/844c47e1290fb0f7dedb41a18be59ed5ab83dabc))

### [0.3.5](https://github.com/stonith404/pingvin-share/compare/v0.3.4...v0.3.5) (2022-12-11)


### Features

* upload 3 files at same time ([d010a8a](https://github.com/stonith404/pingvin-share/commit/d010a8a2d366708b1bb5088e9c1e9f9378d3e023))


### Bug Fixes

* jobs never get executed ([05cbb7b](https://github.com/stonith404/pingvin-share/commit/05cbb7b27ef98a3a80dd9edc318f1dcc9a8bd442))
* only create zip if more than one file is in the share ([3d1d4d0](https://github.com/stonith404/pingvin-share/commit/3d1d4d0fc7c0351724387c3721280c334ae94d98))
* remove unnecessary port expose ([084e911](https://github.com/stonith404/pingvin-share/commit/084e911eed95eb22fea0bf185803ba32c3eda1a9))
* setup wizard table doesn't take full width ([9798e26](https://github.com/stonith404/pingvin-share/commit/9798e26872064edc1049138cf73479b1354a43ed))
* use node slim to fix arm builds ([797f893](https://github.com/stonith404/pingvin-share/commit/797f8938cac9cc3bb788f632d97eba5c49fe98a5))
* zip doesn't contain file extension ([5b01108](https://github.com/stonith404/pingvin-share/commit/5b0110877745f1fcde4952737a93c07ef4a2a92d))

### [0.3.4](https://github.com/stonith404/pingvin-share/compare/v0.3.3...v0.3.4) (2022-12-10)


### Bug Fixes

* show alternative to copy button if site is not using https ([7e877ce](https://github.com/stonith404/pingvin-share/commit/7e877ce9f4b82d61c9b238e17def9f4c29e7aeb8))
* sign up page available when registration is disabled ([c8a4521](https://github.com/stonith404/pingvin-share/commit/c8a4521677280d6aba89d293a1fe0c38adf9f92c))
* tables on mobile ([b1bfb09](https://github.com/stonith404/pingvin-share/commit/b1bfb09dfd5c90cc18847470a9ce1ce8397c1476))

### [0.3.3](https://github.com/stonith404/pingvin-share/compare/v0.3.2...v0.3.3) (2022-12-08)


### Features

* add support for different email and user ([888a0c5](https://github.com/stonith404/pingvin-share/commit/888a0c5fafc51b6872ed71e37d4b40c9bf6a07f1))


### Bug Fixes

* allow empty strings in config variable ([b8172ef](https://github.com/stonith404/pingvin-share/commit/b8172efd59fb3271ab9b818b13a7003342b2cebd))
* improve admin dashboard color and layout ([a545c44](https://github.com/stonith404/pingvin-share/commit/a545c444261c90105dcb165ebcf4b26634e729ca))
* obscure critical config variables ([bfb0d15](https://github.com/stonith404/pingvin-share/commit/bfb0d151ea2ba125e536a16b1873e143a67e9f64))
* obscured text length ([cbe37c6](https://github.com/stonith404/pingvin-share/commit/cbe37c679853ecef1522ed213e4cac5defd5b45a))
* space character in email ([907e56a](https://github.com/stonith404/pingvin-share/commit/907e56af0faccdbc8d7f5ab3418a4ad71ff849f5))

### [0.3.2](https://github.com/stonith404/pingvin-share/compare/v0.3.1...v0.3.2) (2022-12-07)


### Bug Fixes

* make share password optional ([57cb683](https://github.com/stonith404/pingvin-share/commit/57cb683c64eaedec2697ea6863948bd2ae68dd75))
* unauthenticated dialog not shown ([4a016ed](https://github.com/stonith404/pingvin-share/commit/4a016ed57db526ee900c567f7b7f0991f948c631))
* use session storage for share token ([5ea63fb](https://github.com/stonith404/pingvin-share/commit/5ea63fb60be0c508c38ba228cc8ac6dd7b403aac))

### [0.3.1](https://github.com/stonith404/pingvin-share/compare/v0.3.0...v0.3.1) (2022-12-05)


### Bug Fixes

* dropzone rejection on chrome ([75f57a4](https://github.com/stonith404/pingvin-share/commit/75f57a4e57fb13cc62e87428e8302b453ea6b44b))

## [0.3.0](https://github.com/stonith404/pingvin-share/compare/v0.2.0...v0.3.0) (2022-12-05)


### Features

* add add new config strategy to frontend ([493705e](https://github.com/stonith404/pingvin-share/commit/493705e4ef21cb638620b0037b9ff2cec8046c95))
* add administrator guard ([13f98cc](https://github.com/stonith404/pingvin-share/commit/13f98cc32c804c786c71b10dc4cf029d7795be76))
* add job that deleted temporary files ([b649d8b](https://github.com/stonith404/pingvin-share/commit/b649d8bf8e849aff3f350e3c5fd0151a063b9706))
* add new config strategy to backend ([1b5e53f](https://github.com/stonith404/pingvin-share/commit/1b5e53ff7ee00228eda6dc5c62d5cd8c3752b03b))
* add setup wizard ([b579b8f](https://github.com/stonith404/pingvin-share/commit/b579b8f3309e2d7070e6a82c5da76ab8029bee11))
* add user management ([7a3967f](https://github.com/stonith404/pingvin-share/commit/7a3967fd6f76a03461d05e962e82fe5130528ca5))
* add user operations to backend ([31b3f6c](https://github.com/stonith404/pingvin-share/commit/31b3f6cb2fc662623df92cdbaf803f1b98a696ae))


### Bug Fixes

* convert async function to sync function ([1dbfe0b](https://github.com/stonith404/pingvin-share/commit/1dbfe0bbc9821bbee02220484c87cf9fe12fd033))
* database migration by adding a username ([e9526fc](https://github.com/stonith404/pingvin-share/commit/e9526fc0390cc8ba70c824370041ea9aaf6f9ef9))
* docker build ([e958a83](https://github.com/stonith404/pingvin-share/commit/e958a83b87a452e42fb38c12d4b11d71b2323c2d))
* share password validation ([c795b98](https://github.com/stonith404/pingvin-share/commit/c795b988df437c85efb91e0f6f8ec782f38dbe3d))
* unable to update user privileges ([d4a0f1a](https://github.com/stonith404/pingvin-share/commit/d4a0f1a4f16b7980fb244a4e582ceeb9bfaff877))

## [0.2.0](https://github.com/stonith404/pingvin-share/compare/v0.1.1...v0.2.0) (2022-11-13)


### Features

* add email recepients functionality ([32ad43a](https://github.com/stonith404/pingvin-share/commit/32ad43ae27a29b946bfba0040cac7eb158c84553))


### Bug Fixes

* add public userDTO to prevent confusion ([0efd2d8](https://github.com/stonith404/pingvin-share/commit/0efd2d8bf96506cf7d7dc2dc3164a8d59009cec7))
* email sending when not signed in ([32eaee4](https://github.com/stonith404/pingvin-share/commit/32eaee42363250defa92913c738a2702ba3e2693))
* hide and disallow email recipients if disabled ([34db3ae](https://github.com/stonith404/pingvin-share/commit/34db3ae2a997498edaa70404807d0e770dad6edb))

### [0.1.1](https://github.com/stonith404/pingvin-share/compare/v0.1.0...v0.1.1) (2022-10-31)


### Bug Fixes

* add `ALLOW_UNAUTHENTICATED_SHARES` to docker compose file ([599d8ca](https://github.com/stonith404/pingvin-share/commit/599d8caa31dc018c14c959d6602ac652eaef5da2))
* only log jobs if they actually did something ([e40cc0f](https://github.com/stonith404/pingvin-share/commit/e40cc0f48beec09e18738de1b445cabd9daab09b))
* share finishes before all files are uploaded ([99de4e5](https://github.com/stonith404/pingvin-share/commit/99de4e57e18df54596e168a57b94c55d7a834472))

## [0.1.0](https://github.com/stonith404/pingvin-share/compare/v0.0.1...v0.1.0) (2022-10-29)


### Features

* add rate limiting ([712cfe6](https://github.com/stonith404/pingvin-share/commit/712cfe625a19dc9790cda5fbc2843fed0836b860))
* allow unauthenticated uploads ([84d29df](https://github.com/stonith404/pingvin-share/commit/84d29dff68d0ea9d76d9a35f9fb7dff95d3dda1b))
* **frontend:** remove footer ([c52a4d5](https://github.com/stonith404/pingvin-share/commit/c52a4d5e3ad717a10d15b7fe1dbf359b041c0976))


### Bug Fixes

* infinite loading when file size is small ([c2ddce6](https://github.com/stonith404/pingvin-share/commit/c2ddce62038e561d292f23fc6089562e64f1ffe9))
* only show not signed in warning if not signed in ([c6e1f07](https://github.com/stonith404/pingvin-share/commit/c6e1f07f51e9cdd914bb70fb19dd81b90a470563))
* opt out of static site generation to enable `publicRuntimeConfig` ([239b18c](https://github.com/stonith404/pingvin-share/commit/239b18cdae6367322bcdacb6b2bbaa1028295cc4))
* visitor count doesn't get incremented ([c8021a4](https://github.com/stonith404/pingvin-share/commit/c8021a42b7fb094e587325bf855fc3133b6b96b0))

### [0.0.1](https://github.com/stonith404/pingvin-share/compare/4bab33ad8a79302fd94c6d92a3ddf87cdff8b214...v0.0.1) (2022-10-17)


### Features

* add `linux/arm/v7` arch for docker image ([d9e5c28](https://github.com/stonith404/pingvin-share/commit/d9e5c286e3b53834276511227f219d0858ca0829))
* add progress indicator for uploading files ([8c84d50](https://github.com/stonith404/pingvin-share/commit/8c84d50159bdabc75a1199ffdf372b9586f67371))
* Added "never" expiration date ([56349c6](https://github.com/stonith404/pingvin-share/commit/56349c6f4cc739d07bcf8ad862b0868e09342883))
* automatically detect hour format ([4e3f6be](https://github.com/stonith404/pingvin-share/commit/4e3f6be8e322929b83a35c7789078260dca9eb58))
* extract logo to component ([58efc48](https://github.com/stonith404/pingvin-share/commit/58efc48ffa559b4bfa03e381bccb552c8fb830b9))
* improve share security ([6358ac3](https://github.com/stonith404/pingvin-share/commit/6358ac3918d1af1cc05aca634d9d32a8f35d251f))
* put db and uploads in same folder ([80cdcda](https://github.com/stonith404/pingvin-share/commit/80cdcda93c385a8f5c1e22c7b84740f5d8119ef1))
* remove appwrite and add nextjs backend ([4bab33a](https://github.com/stonith404/pingvin-share/commit/4bab33ad8a79302fd94c6d92a3ddf87cdff8b214))
* remove postgres & use a single docker container ([388ac39](https://github.com/stonith404/pingvin-share/commit/388ac395ba85aae8a91ddfb5f5637a80a3e6f16b))
* replace tooltip with toast ([a33b5b3](https://github.com/stonith404/pingvin-share/commit/a33b5b37d92071e643a0bf78a9d6ecf29bebc65a))
* use system color theme ([d902aae](https://github.com/stonith404/pingvin-share/commit/d902aae03ff33d39c733cf1bce88ae58ff4cd888))


### Bug Fixes

* account dropdown on mobile ([caed1f4](https://github.com/stonith404/pingvin-share/commit/caed1f40ad2e32f241d0254652b42e19d8ec18d5))
* action docker file path ([e818a29](https://github.com/stonith404/pingvin-share/commit/e818a2944260dd3e773d6fdf187d21ebffb9c561))
* actions syntax error ([ce6568d](https://github.com/stonith404/pingvin-share/commit/ce6568d2b836965feb4250cec981bc75eb273fdd))
* add error handling for uploading ([e2b3e6a](https://github.com/stonith404/pingvin-share/commit/e2b3e6a1e86af95e1d9d20e7dd179c1a0ee6109f))
* add rule to check if user is owner of share ([2c47b2a](https://github.com/stonith404/pingvin-share/commit/2c47b2a28468dd6beaf88892aaa867ca579905ca))
* delete files when deleting share manually ([ffd538f](https://github.com/stonith404/pingvin-share/commit/ffd538f1408733ae3ba36bdd3a57995986fb0fad))
* delete share if user deleted ([b57092c](https://github.com/stonith404/pingvin-share/commit/b57092ce3ee1806922c9a1e1959d66d752b70067))
* dto returns ([02beb66](https://github.com/stonith404/pingvin-share/commit/02beb669107f022cf6bd6cf072cf499bbc92914c))
* error when refresh token is expired ([0823d28](https://github.com/stonith404/pingvin-share/commit/0823d28e230642e49553519e7883764637766773))
* file names with special characters ([bfbf3d8](https://github.com/stonith404/pingvin-share/commit/bfbf3d8130c07a4db4026cbf6a1fae78ca409fb8))
* get theme on inital load ([a40c2de](https://github.com/stonith404/pingvin-share/commit/a40c2ded823e391c95161feda3a5e8799ca9d2d1))
* improve failed upload error handling ([1259922](https://github.com/stonith404/pingvin-share/commit/1259922847170fe7deb480e117d90e0bf0b31b0a))
* my shares doesn't make an api request ([247ce92](https://github.com/stonith404/pingvin-share/commit/247ce92744b64beff2b7bb19c9ae3a3d1e724159))
* refresh token on visit after 15 minutes ([d153f20](https://github.com/stonith404/pingvin-share/commit/d153f202e6ea07982a098692817d377801f5adf3))
* remove build target linux/arm/v7 as prisma doesn't support it ([c16cbb3](https://github.com/stonith404/pingvin-share/commit/c16cbb3f42745bff3910433e68416b9f84faaff1))
* remove filetype from file list ([68ce8af](https://github.com/stonith404/pingvin-share/commit/68ce8af197598f7c4a729bab8081904f01002b6b))
* remove unused env variable ([cc17e7e](https://github.com/stonith404/pingvin-share/commit/cc17e7e641806b7fef2dbeb19e545e8e9177f769))
* security accerdion ([8c2c930](https://github.com/stonith404/pingvin-share/commit/8c2c930153e0a271acf4896276b820c1ad6c0b8b))
* share not found if unauthenticated ([aa5b125](https://github.com/stonith404/pingvin-share/commit/aa5b12536723c1697a0e876f1f4f901cb4d4b33e))
* space in actions ([dcd39ee](https://github.com/stonith404/pingvin-share/commit/dcd39ee612e048437ed1b11486700cb91e7d377c))
* spacing issues ([43519d9](https://github.com/stonith404/pingvin-share/commit/43519d9f26a4d26e3d6132efe8c88d0d107540ce))
* system test github action ([a2c9755](https://github.com/stonith404/pingvin-share/commit/a2c9755756932086c63a282330f80e410137b1d9))
* upload volume path ([7522221](https://github.com/stonith404/pingvin-share/commit/7522221ee163cb0bd6144e7b924c77065f223fb9))
* wrong environment configuration for `ALLOW_REGISTRATION` ([759db40](https://github.com/stonith404/pingvin-share/commit/759db40ac9f42ff71a795ceec521a7f9531d71c9))
