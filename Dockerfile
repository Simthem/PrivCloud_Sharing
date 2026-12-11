# Both cache images are published for linux/amd64 only. Any multi-platform
# build would silently reuse their amd64 content on the other platforms, so the
# release workflow pins platforms to linux/amd64. Use Dockerfile.full-build,
# which rebuilds OpenSSL and Node from source, to target another architecture.
# Both are pinned by digest, like every other base image: a republished cache
# changes the build only once its new digest is reviewed here. Another cache
# image needs its own digest argument too.
ARG OPENSSL_BUILDER_IMAGE=simthem/privcloud-sharing:openssl-builder-cache
ARG OPENSSL_BUILDER_SHA256=d122f209ed8940be51f03484db12bfc013d4c16fc3369785b61018f4ad5e22f5
ARG NODE_BUILDER_IMAGE=simthem/privcloud-sharing:node-builder-cache
ARG NODE_BUILDER_SHA256=aabf5dbaee701c5b708874efaaabd1aa07c15d191f1458e20be8bc2637d1bb8e

# ---------------------------
# Stage 0: Build Caddy from source with patched Go dependencies
# ---------------------------
# CVE-2026-27141: caddy:2-alpine ships a vulnerable golang.org/x/net.
# Build Caddy from source and pin patched Go dependencies explicitly.
# Go 1.26.5 fixes CVE-2026-42504, CVE-2026-27145, CVE-2026-42507,
# CVE-2026-27142, CVE-2026-25679, CVE-2026-27139
# + CVE-2026-32280 (HIGH), CVE-2026-32282 (HIGH), CVE-2026-32281 (MEDIUM),
# + CVE-2026-32288 (MEDIUM), CVE-2026-32289 (MEDIUM), CVE-2026-32283 (UNKNOWN),
# + CVE-2026-33810 (UNKNOWN) -- tous fixés en 1.26.2.
# + CVE-2026-33811 (HIGH), CVE-2026-33814 (HIGH), CVE-2026-39820 (HIGH),
# + CVE-2026-39836 (HIGH), CVE-2026-42499 (HIGH), CVE-2026-39823 (MEDIUM),
# + CVE-2026-39825 (MEDIUM), CVE-2026-39826 (MEDIUM) -- tous fixés en 1.26.3.
# + CVE-2026-39822 et CVE-2026-42505 -- corrigés par Go 1.26.5.
# + CVE-2026-111943 (HIGH, crypto/x509), corrigé par Go 1.26.10.
# + CVE-2026-97054 (net/http, MaxBytesReader), corrigé par Go 1.26.11.
# + CVE-2026-97044, CVE-2026-97047, CVE-2026-97048, CVE-2026-97049 et
# + CVE-2026-97053 (net/http, http2, mime), corrigés par Go 1.26.12.
# Caddy 2.11.3 requis pour fixer CVE-2026-30851 (HIGH), CVE-2026-30852 (MEDIUM),
# CVE-2026-45135 (HIGH - FastCGI splitPos), CVE-2026-45692 (MEDIUM - Admin /config bypass),
# GHSA-gx7w-56w6-g48x (MEDIUM - PKI path matching bypass).
# GHSA-wwhq-w58m-w29c (MEDIUM - CVE-2026-30852 fix bypass) - status: affected, no fix yet.
# Official Go release on the pinned Debian base.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS go-toolchain
ARG TARGETARCH
ENV GOTOOLCHAIN=local GOPATH=/go PATH=/go/bin:/usr/local/go/bin:$PATH
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y --no-install-recommends ca-certificates curl git && \
    GO_ARCH="${TARGETARCH:-amd64}" && \
    case "$GO_ARCH" in \
      amd64) GO_SHA256=625e6b3f7170876645a980a9c5813c1bba8b3182ba2d06f002b8dcbb599b9f1f ;; \
      arm64) GO_SHA256=f9d17b1a3568a74cf5ff519f43de64dd6b90460fb0fc875324b3df8aba991428 ;; \
      *) echo "Unsupported architecture: $GO_ARCH" >&2 && exit 1 ;; \
    esac && \
    curl -fsSL --retry 2 --retry-all-errors --connect-timeout 20 \
      "https://go.dev/dl/go1.26.12.linux-$GO_ARCH.tar.gz" -o /tmp/go.tar.gz && \
    echo "$GO_SHA256  /tmp/go.tar.gz" | sha256sum -c - && \
    tar -C /usr/local -xzf /tmp/go.tar.gz && \
    rm -f /tmp/go.tar.gz && \
    test "$(go version)" = "go version go1.26.12 linux/$GO_ARCH" && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

FROM go-toolchain AS caddy-builder
WORKDIR /caddy
# Pin the exact commit behind the reviewed v2.11.4 tag and verify the archive
# before any source from it is executed by the Go toolchain. When GitHub is
# unavailable, the same tag comes from the Go module proxy, checked against
# sum.golang.org and the pinned h1 hash.
RUN CADDY_SOURCE_URL=https://github.com/caddyserver/caddy/archive/e2eee6a7fce366321294c9c2a79f3146891dcbdf.tar.gz && \
    CADDY_MODULE=github.com/caddyserver/caddy/v2@v2.11.4 && \
    CADDY_MODULE_SUM='h1:XKxkMTgNSizEvKG6QHue6cAsFOteU2qA61w2tKkCWi0=' && \
    if curl -fsSL --retry 2 --retry-all-errors --retry-delay 5 --connect-timeout 20 --max-time 60 "$CADDY_SOURCE_URL" -o /tmp/caddy.tar.gz && \
       echo '4fc5abefc3f1699e928c6a5bb763da461cbb150d74be7353058c3433363efc9f9932383469664a435bc6c053021b30f1198c643d168e0a4bcf492ee1d1e99dcb  /tmp/caddy.tar.gz' | sha512sum -c -; then \
      tar xzf /tmp/caddy.tar.gz -C . --strip-components=1; \
    else \
      echo "GitHub archive unavailable, using the Go module proxy" && \
      CADDY_INFO="$(cd /tmp && go mod download -json "$CADDY_MODULE")" && \
      test "$(printf '%s' "$CADDY_INFO" | sed -n 's/^[[:space:]]*"Sum": "\(.*\)",$/\1/p')" = "$CADDY_MODULE_SUM" && \
      CADDY_DIR="$(printf '%s' "$CADDY_INFO" | sed -n 's/^[[:space:]]*"Dir": "\(.*\)",$/\1/p')" && \
      cp -R "$CADDY_DIR"/. . && chmod -R u+w . && \
      go clean -modcache; \
    fi && \
    rm -f /tmp/caddy.tar.gz && \
    test -f cmd/caddy/main.go && test -f modules/caddyhttp/celmatcher.go
# Backport the two source changes from upstream Caddy commit b2693fb so the
# v2.11.4 tag compiles against cel-go 0.29.x. Assertions make this fail closed
# if the pinned Caddy source no longer matches the reviewed patch.
RUN test "$(grep -Fc '[]interpreter.Interpretable{reqAttr}' modules/caddyhttp/celmatcher.go)" = "2" \
    && sed -i 's/\[\]interpreter\.Interpretable{reqAttr}/[]interpreter.InterpretableV2{reqAttr}/g' \
        modules/caddyhttp/celmatcher.go \
    && test "$(grep -Fc '[]interpreter.InterpretableV2{reqAttr}' modules/caddyhttp/celmatcher.go)" = "2" \
    && ! grep -Fq '[]interpreter.Interpretable{reqAttr}' modules/caddyhttp/celmatcher.go
# Force patched vulnerable dependencies.
# CVE-2026-33186 (CVSS 9.1, CRITICAL) : google.golang.org/grpc < 1.79.3
# GHSA-hrxh-6v49-42gf (CVSS 8.8, HIGH) : google.golang.org/grpc < 1.82.1
# GHSA-qc2q-p7wx-3px3 (MODERATE) : google.golang.org/grpc <= 1.83.0
# CVE-2026-84445 (HIGH) : google.golang.org/grpc 1.83.1 (xDS server DoS)
# GHSA-q4r8-xm5f-56gw (CRITICAL) + CVE-2026-30836 (CVSS 7.8, HIGH) : github.com/smallstep/certificates < 0.30.2
# CVE-2026-34986 (CVSS 8.7, HIGH) : github.com/go-jose/go-jose v3 < 3.0.5, v4 < 4.1.4
# CVE-2026-116587 (CVSS 8.7, HIGH) : github.com/go-jose/go-jose v3 <= 3.0.5, v4 < 4.1.6
# CVE-2026-116585 / CVE-2026-116586 (CVSS 6.9, MEDIUM) : go-jose v3 <= 3.0.5, v4 < 4.1.5
#   v4 is bumped. v3 has no fixed release, see the backport stage below.
# CVE-2026-116591 (CVSS 8.7, HIGH) : github.com/klauspost/compress{/fse,/huff0} < 1.20.2
# CVE-2026-33816 (CVSS 8.7, HIGH) : github.com/jackc/pgx/v5 < 5.9.0
# GHSA-j88v-2chj-qfwx (CVSS 2.3, LOW) : github.com/jackc/pgx/v5 < 5.9.2 [SQL Injection]
# CVE-2026-33815 (CVSS 9.8, CRITICAL) : pgx/v5 pgproto3 OOB write -- NO upstream fix (all versions).
#   VEX not_affected: pgx is a transitive dep of Caddy via smallstep/certificates;
#   Caddy never connects to PostgreSQL, vulnerable code is dead. See .docker/vex.json.
# CVE-2026-33817 (CVSS 6.9, MEDIUM) : go.etcd.io/bbolt (no release yet, pin to fix commit)
# CVE-2026-41178 (CVSS 6.9, MEDIUM) : go.opentelemetry.io/otel/baggage@v1.44.0
#                                     go.opentelemetry.io/otel/propagation@v1.44.0
# CVE-2026-40898 (CVSS 6.9, MEDIUM) : github.com/quic-go/quic-go/http3@v0.59.1
# CVE-2026-114437, CVE-2026-118681 : github.com/go-chi/chi/v5 middleware trust/origin validation issues < 5.5.0.
# CVE-2026-122132 : no fixed chi release yet. RedirectSlashes is not linked and the build fails if it ever is.
# CVE-2026-97050 : Go 1.26 only compiles encoding/json/v2 under GOEXPERIMENT=jsonv2. The build fails if it is ever linked.
# SNYK-GOLANG-GOOPENTELEMETRYIO* (HIGH x4) : go.opentelemetry.io/otel < 1.43.0
# CVE-2026-128085 (MEDIUM) : go.opentelemetry.io/otel{/sdk,/sdk/log,/trace} < 1.47.0 (attribute truncation bypass)
# SNYK-GOLANG-GITHUBCOMYUINGOLDMARKRENDERERHTML-15838406 (MEDIUM) : goldmark XSS < 1.7.17
# SNYK-GOLANG-GOLANGORGXCRYPTOSSH* (HIGH x5 + MEDIUM x7) : golang.org/x/crypto/ssh{,/agent} < 0.52.0
# GO-2026-5932 : golang.org/x/crypto/openpgp < 0.60.0.
#   golang.org/x/net v0.64.0 needs x/crypto v0.60.0, x/sys v0.50.0 and x/text v0.44.0, pinned below with it.
# CVE-2026-46600 : golang.org/x/net < 0.56.0
# CVE-2026-78661, CVE-2026-97045 : golang.org/x/net/html < 0.62.0
# CVE-2026-97044, CVE-2026-97047 : golang.org/x/net/idna and http2 < 0.64.0
# CVE-2026-56852 : golang.org/x/text < 0.39.0
# GHSA-gcjh-h69q-9w9g : github.com/google/cel-go <= 0.28.1
# CVE-2026-37236 : grpc-gateway v2.30.0, mitigated below by disabling
#                  X-HTTP-Method-Override in every ServeMux.
# go mod tidy runs FIRST, then we re-pin smallstep + bbolt AFTER to prevent transitive downgrade
# IMPORTANT: 'replace' directives are used (not 'require' bumps) for x/net, x/text, x/crypto, x/sys.
# Unlike 'go get' or 'go mod edit -require', replace directives survive 'go mod tidy' because
# tidy never removes them. MVS would downgrade pinned require versions back to the minimum
# needed by the dep graph; replace directives bypass MVS entirely.
# grpc is also re-pinned after all OpenTelemetry operations: those operations
# can otherwise replace the initial security pin with a still-vulnerable version.
# GHSA-gcjh-h69q-9w9g: Docker Scout marks cel-go < 0.30.0 as affected. Pin the
# reviewed v0.30.0 release, which contains the sentinel-field fix, and verify
# the compiled binary below so a transitive downgrade fails the image build.
RUN go get golang.org/x/net@v0.64.0 \
    && go get golang.org/x/text@v0.44.0 \
    && go get golang.org/x/crypto@v0.60.0 \
    && go get github.com/yuin/goldmark@v1.7.17 \
    && go get google.golang.org/grpc@v1.83.2 \
    && go get github.com/go-jose/go-jose/v3@v3.0.5 \
    && go get github.com/go-jose/go-jose/v4@v4.1.6 \
    && go get github.com/jackc/pgx/v5@v5.9.2 \
    && go get go.opentelemetry.io/otel@v1.47.0 \
    && go get go.opentelemetry.io/otel/sdk@v1.47.0 \
    && go get go.opentelemetry.io/otel/trace@v1.47.0 \
    && go get go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc@v1.47.0 \
    && go get go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp@v1.47.0 \
    && go get go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetrichttp@v1.47.0 \
    && go get go.opentelemetry.io/otel/log@v1.47.0 \
    && go get go.opentelemetry.io/otel/sdk/log@v1.47.0 \
    && go get go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc@v0.23.0 \
    && go get go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploghttp@v0.23.0 \
    && go get go.opentelemetry.io/otel/exporters/stdout/stdoutlog@v0.23.0 \
    && go get github.com/quic-go/quic-go/http3@v0.59.1 \
    && go get github.com/go-chi/chi/v5@v5.5.0 \
    && go get golang.org/x/sys@v0.50.0 \
    && go get github.com/smallstep/certificates@v0.30.2 \
    && go get go.etcd.io/bbolt@cae11e991754 \
    && go mod tidy \
    && go mod edit -require=github.com/smallstep/certificates@v0.30.2 \
    && go get github.com/smallstep/certificates@v0.30.2 \
    && go mod edit \
        -require=go.etcd.io/bbolt@v1.4.0-beta.0.0.20260331144421-cae11e991754 \
        -replace=go.etcd.io/bbolt=go.etcd.io/bbolt@v1.4.0-beta.0.0.20260331144421-cae11e991754 \
    && go mod download go.etcd.io/bbolt \
    && go mod tidy \
    && go mod edit \
        -replace=golang.org/x/net=golang.org/x/net@v0.64.0 \
        -replace=golang.org/x/text=golang.org/x/text@v0.44.0 \
        -replace=golang.org/x/crypto=golang.org/x/crypto@v0.60.0 \
        -replace=golang.org/x/sys=golang.org/x/sys@v0.50.0 \
        -replace=github.com/go-chi/chi/v5=github.com/go-chi/chi/v5@v5.5.0 \
        -replace=go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptrace-grpc=go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptrace-grpc@v1.47.0 \
        -replace=go.opentelemetry.io/otel/log=go.opentelemetry.io/otel/log@v1.47.0 \
        -replace=go.opentelemetry.io/otel/sdk/log=go.opentelemetry.io/otel/sdk/log@v1.47.0 \
        -replace=go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc=go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc@v0.23.0 \
        -replace=go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploghttp=go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploghttp@v0.23.0 \
        -replace=go.opentelemetry.io/otel/exporters/stdout/stdoutlog=go.opentelemetry.io/otel/exporters/stdout/stdoutlog@v0.23.0 \
    && go mod tidy \
    && go mod edit -require=github.com/go-chi/chi/v5@v5.5.0 \
    && go get google.golang.org/grpc@v1.83.2 \
    && go get github.com/google/cel-go@v0.30.0 \
    && go get github.com/klauspost/compress@v1.20.3 \
    && go get github.com/grpc-ecosystem/grpc-gateway/v2@v2.30.0 \
    && go mod tidy \
    && go mod edit -require=github.com/grpc-ecosystem/grpc-gateway/v2@v2.30.0 \
    && echo "=== Security replace pins verification ===" \
    && grep -E 'replace|x/net|x/text|x/crypto|x/sys|go-chi/chi/v5' go.mod \
    && test "$(go list -m -f '{{if .Replace}}{{.Replace.Version}}{{else}}{{.Version}}{{end}}' golang.org/x/net)" = "v0.64.0" \
    && test "$(go list -m -f '{{if .Replace}}{{.Replace.Version}}{{else}}{{.Version}}{{end}}' golang.org/x/text)" = "v0.44.0" \
    && go list -m golang.org/x/crypto | grep 'v0.60.0' \
    && go list -m github.com/go-chi/chi/v5 | grep 'v5.5.0' \
    && test "$(go list -m -f '{{.Version}}' google.golang.org/grpc)" = "v1.83.2" \
    && test "$(go list -m -f '{{.Version}}' github.com/google/cel-go)" = "v0.30.0" \
    && test "$(go list -m -f '{{.Version}}' github.com/klauspost/compress)" = "v1.20.3" \
    && test "$(go list -m -f '{{.Version}}' github.com/go-jose/go-jose/v4)" = "v4.1.6" \
    && test "$(go list -m -f '{{.Version}}' github.com/grpc-ecosystem/grpc-gateway/v2)" = "v2.30.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel)" = "v1.47.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/sdk)" = "v1.47.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/trace)" = "v1.47.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/sdk/log)" = "v1.47.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/log)" = "v1.47.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploggrpc)" = "v0.23.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploghttp)" = "v0.23.0" \
    && test "$(go list -m -f '{{.Version}}' go.opentelemetry.io/otel/exporters/stdout/stdoutlog)" = "v0.23.0" \
    && ! go list -deps ./cmd/caddy | grep -qx 'golang.org/x/crypto/openpgp'
# go-jose v3 has no fixed release. Build against v3.0.5 with the upstream v4
# fixes backported (.docker/patches), through a local replace so the binary
# declares the patched source instead of claiming to be upstream v3.0.5.
COPY .docker/patches/go-jose-v3.0.5-security-backport.patch /tmp/go-jose-v3.patch
RUN test "$(go list -m -f '{{.Version}}' github.com/go-jose/go-jose/v3)" = "v3.0.5" \
    && mkdir -p third_party \
    && cp -R "$(go env GOMODCACHE)/github.com/go-jose/go-jose/v3@v3.0.5" third_party/go-jose-v3 \
    && chmod -R u+w third_party/go-jose-v3 \
    && git -C third_party/go-jose-v3 apply -p1 /tmp/go-jose-v3.patch \
    && grep -Fq 'const maxNestingDepth = 10000' third_party/go-jose-v3/json/scanner.go \
    && grep -Fq 'if len(buffer) == 0 || len(buffer)%blockSize != 0 {' third_party/go-jose-v3/cipher/cbc_hmac.go \
    && grep -Fq 'var MaxRSAModulusBits = 4096' third_party/go-jose-v3/jwk.go \
    && go mod edit -replace=github.com/go-jose/go-jose/v3=./third_party/go-jose-v3 \
    && test "$(go list -m -f '{{.Replace.Path}}' github.com/go-jose/go-jose/v3)" = "./third_party/go-jose-v3" \
    && rm /tmp/go-jose-v3.patch

# grpc-gateway is linked through transitive OTLP/generated packages, so Caddy has
# no application-owned NewServeMux call where the official opt-out can be passed.
# Apply WithDisableHTTPMethodOverride inside the verified v2.30.0 constructor so
# every current or future transitive caller is hardened. Source-shape assertions
# make dependency drift fail the image build instead of silently dropping this.
RUN GRPC_GATEWAY_MUX="$(go env GOMODCACHE)/github.com/grpc-ecosystem/grpc-gateway/v2@v2.30.0/runtime/mux.go" \
    && test -f "$GRPC_GATEWAY_MUX" \
    && chmod u+w "$GRPC_GATEWAY_MUX" \
    && test "$(grep -Fc 'func NewServeMux(opts ...ServeMuxOption) *ServeMux {' "$GRPC_GATEWAY_MUX")" = "1" \
    && test "$(grep -Fc 'opts = append([]ServeMuxOption{WithDisableHTTPMethodOverride()}, opts...)' "$GRPC_GATEWAY_MUX")" = "0" \
    && sed -i '/^func NewServeMux(opts \.\.\.ServeMuxOption) \*ServeMux {$/a\    opts = append([]ServeMuxOption{WithDisableHTTPMethodOverride()}, opts...)' "$GRPC_GATEWAY_MUX" \
    && gofmt -w "$GRPC_GATEWAY_MUX" \
    && test "$(grep -Fc 'opts = append([]ServeMuxOption{WithDisableHTTPMethodOverride()}, opts...)' "$GRPC_GATEWAY_MUX")" = "1"

# Compiler Caddy (binaire statique, stripped, sans symboles de debug)
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /usr/bin/caddy ./cmd/caddy \
    && go version -m /usr/bin/caddy | head -n 1 | grep -F 'go1.26.12' \
    && go version -m /usr/bin/caddy | grep -Eq '=>[[:space:]]+golang[.]org/x/net[[:space:]]+v0[.]64[.]0' \
    && go version -m /usr/bin/caddy | grep -Eq \
        'dep[[:space:]]+google[.]golang[.]org/grpc[[:space:]]+v1[.]83[.]2' \
    && go version -m /usr/bin/caddy | grep -Eq \
        'dep[[:space:]]+github[.]com/grpc-ecosystem/grpc-gateway/v2[[:space:]]+v2[.]30[.]0' \
    && go version -m /usr/bin/caddy | grep -Eq \
        'dep[[:space:]]+github[.]com/go-jose/go-jose/v4[[:space:]]+v4[.]1[.]6' \
    && go version -m /usr/bin/caddy | grep -Eq \
        '=>[[:space:]]+[.]/third_party/go-jose-v3[[:space:]]+[(]devel[)]' \
    && go version -m /usr/bin/caddy | grep -Eq \
        'dep[[:space:]]+github[.]com/klauspost/compress[[:space:]]+v1[.]20[.]3' \
    && ! grep -q 'go-chi/chi/v5/middleware[.]RedirectSlashes' /usr/bin/caddy \
    && ! grep -q 'encoding/json/v2[.]' /usr/bin/caddy \
    && go clean -cache -modcache

# ---------------------------
# Stage 0b: Build the minimal runtime init
# ---------------------------
# This static helper prepares mounted directories, drops from root to PUID:PGID
# and execs Node without requiring a shell, passwd database, PAM or gosu.
FROM go-toolchain AS runtime-init-builder
WORKDIR /src
COPY scripts/docker/runtime-init.go .
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /runtime-init ./runtime-init.go \
    && go version -m /runtime-init | head -n 1 | grep -F 'go1.26.12' \
    && ! grep -q 'encoding/json/v2[.]' /runtime-init

# ---------------------------
# Stage 0c: Reuse the verified OpenSSL 3.5.9 LTS release
# ---------------------------
# Rebuild this cache with the openssl-builder target in Dockerfile.full-build.
# Keep its reviewed registry digest and the version assertion in sync.
# libssl.so.3 / libcrypto.so.3 retain the OpenSSL 3.x ABI.
FROM ${OPENSSL_BUILDER_IMAGE}@sha256:${OPENSSL_BUILDER_SHA256} AS openssl-builder
# Refresh all installed Debian packages. Require the liblzma security backport
# while accepting newer fixes, without forcing a downgrade of rebuilt caches.
RUN apt-get update && \
    apt-get upgrade -y && \
    dpkg --compare-versions "$(dpkg-query -W -f='${Version}' liblzma5)" ge '5.8.1-1+deb13u1' && \
    OPENSSL_VERSION="$(LD_LIBRARY_PATH=/usr/local/openssl/lib /usr/local/openssl/bin/openssl version)" && \
    echo "$OPENSSL_VERSION" && \
    printf '%s\n' "$OPENSSL_VERSION" | grep -q '^OpenSSL 3[.]5[.]9 ' && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# ---------------------------
# Stage 0d: Reuse Node.js 24.22.3 linked against OpenSSL 3.5.9
# ---------------------------
# Rebuild this cache with the node-builder target in Dockerfile.full-build.
# Check both the compiled versions and the effective shared-library paths.
FROM ${NODE_BUILDER_IMAGE}@sha256:${NODE_BUILDER_SHA256} AS node-builder
COPY --from=openssl-builder /usr/local/openssl /usr/local/openssl
# Refresh the Node cache OS independently and accept newer liblzma fixes.
RUN apt-get update && \
    apt-get upgrade -y && \
    dpkg --compare-versions "$(dpkg-query -W -f='${Version}' liblzma5)" ge '5.8.1-1+deb13u1' && \
    OPENSSL_VERSION="$(LD_LIBRARY_PATH=/usr/local/openssl/lib /usr/local/openssl/bin/openssl version)" && \
    echo "$OPENSSL_VERSION" && \
    printf '%s\n' "$OPENSSL_VERSION" | grep -q '^OpenSSL 3[.]5[.]9 ' && \
    test "$(LD_LIBRARY_PATH=/usr/local/openssl/lib /node-artifact/node --version)" = "v24.22.3" && \
    test "$(LD_LIBRARY_PATH=/usr/local/openssl/lib /node-artifact/node -p 'process.versions.openssl')" = "3.5.9" && \
    NODE_LINKS="$(LD_LIBRARY_PATH=/usr/local/openssl/lib ldd /node-artifact/node)" && \
    echo "$NODE_LINKS" && \
    printf '%s\n' "$NODE_LINKS" | grep -q '/usr/local/openssl/lib/libssl[.]so[.]3' && \
    printf '%s\n' "$NODE_LINKS" | grep -q '/usr/local/openssl/lib/libcrypto[.]so[.]3' && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# ---------------------------
# Stage 1: Base  (Debian Trixie slim)
# ---------------------------
# Migration Alpine -> Debian Bookworm slim (26/03/2026) :
# Élimine les CVEs non fixables upstream Alpine :
#   - curl 8.17.0-r1  (10 CVEs dont CVE-2026-3805 HIGH, pas de fix Alpine)
#   - busybox 1.37.0-r30 (CVE-2025-60876, pas de fix Alpine)
#   - nghttp2 1.68.0-r0 (CVE-2026-27135 HIGH, pas de fix Alpine)
# Debian bénéficie de backports sécurité plus rapides et n'utilise pas busybox.
# Impact taille : +20 MB base (~76 vs ~56 MB), négligeable sur l'image finale.
#
# checkov:skip=CKV_DOCKER_3:le stage de build ne produit pas l'utilisateur final.
# Le runtime distroless démarre avec les seules capacités CHOWN/SETUID/SETGID,
# puis runtime-init abandonne root avant d'exécuter Node.
# Official Node.js release, same version as the runtime node-builder.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS base
ARG TARGETARCH

ARG HTTP_PROXY
ARG HTTPS_PROXY
ARG NO_PROXY=localhost,127.0.0.1,::1

# Proxy for build (only applied if set via --build-arg)
ENV HTTP_PROXY=${HTTP_PROXY}
ENV HTTPS_PROXY=${HTTPS_PROXY}
ENV http_proxy=${HTTP_PROXY}
ENV https_proxy=${HTTPS_PROXY}
ENV NO_PROXY=${NO_PROXY}
# Caddy n'est PAS installé via apt : on utilise le binaire
# recompilé depuis les sources (stage caddy-builder) pour forcer
# golang.org/x/net >= v0.51.0 et corriger CVE-2026-27141.
# Caddy 2.11.2 corrige aussi CVE-2026-30851 et CVE-2026-30852.
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y --no-install-recommends \
        curl ca-certificates openssl python3 make g++ git xz-utils && \
    case "${TARGETARCH:-amd64}" in \
      amd64) NODE_ARCH=x64 && NODE_SHA256=4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb ;; \
      arm64) NODE_ARCH=arm64 && NODE_SHA256=6e51a2ada00f0011cc266f65d98922b403d7ad88f809ca2aa615a5fe1ce6e86c ;; \
      *) echo "Unsupported architecture: $TARGETARCH" >&2 && exit 1 ;; \
    esac && \
    curl -fsSL --retry 2 --retry-all-errors --connect-timeout 20 \
      "https://nodejs.org/dist/v24.22.3/node-v24.22.3-linux-$NODE_ARCH.tar.xz" -o /tmp/node.tar.xz && \
    echo "$NODE_SHA256  /tmp/node.tar.xz" | sha256sum -c - && \
    tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1 --no-same-owner && \
    rm -f /tmp/node.tar.xz && \
    test "$(node --version)" = "v24.22.3" && \
    apt-get clean && rm -rf /var/lib/apt/lists/* && \
    npm install -g npm@12.0.2 && \
    # CVE-2026-27903/04 : npm@11.11.0 embarque minimatch 10.2.2 (vuln).
    # On ne peut PAS faire "npm install" dans le répertoire de npm :
    # ça résout toutes ses deps internes dont @npmcli/docs (privé, 404).
    # -> Remplacement direct du package via tarball.
    MINIMATCH_URL=https://registry.npmjs.org/minimatch/-/minimatch-10.2.6.tgz && \
    curl -fsSL "$MINIMATCH_URL" -o /tmp/minimatch.tgz && \
    echo 'be92d012cf952c2af59d4d015d2d3b99a628170943007d209e042ebadb71230bad0c510c1ead9b957fbcbe98310dd2b72753f08c22627a9efb3a2b536782e5d4  /tmp/minimatch.tgz' | sha512sum -c - && \
    rm -rf /usr/local/lib/node_modules/npm/node_modules/minimatch && \
    mkdir -p /usr/local/lib/node_modules/npm/node_modules/minimatch && \
    tar xzf /tmp/minimatch.tgz -C /usr/local/lib/node_modules/npm/node_modules/minimatch --strip-components=1 && \
    # GHSA-qffp-2rhf-9h96 : npm bundle tar <= 7.5.9 (path traversal).
    # Même technique que minimatch : remplacement direct via tarball.
    TAR_URL=https://registry.npmjs.org/tar/-/tar-7.5.10.tgz && \
    curl -fsSL "$TAR_URL" -o /tmp/tar.tgz && \
    echo 'f2638fb35fffe6afeb9643523dc09e800ea18872580e648b108f1a307fc2752409356ced1c2f561cd6a6e7375095fa53c01f57a7b20112c1df5792ca30919503  /tmp/tar.tgz' | sha512sum -c - && \
    rm -rf /usr/local/lib/node_modules/npm/node_modules/tar && \
    mkdir -p /usr/local/lib/node_modules/npm/node_modules/tar && \
    tar xzf /tmp/tar.tgz -C /usr/local/lib/node_modules/npm/node_modules/tar --strip-components=1 && \
    # CVE-2026-112366 (HIGH) : aucune version npm corrigée après picomatch 4.0.7.
    # Installer la dernière base publiée, puis appliquer le correctif local vérifié.
    PICO_URL=https://registry.npmjs.org/picomatch/-/picomatch-4.0.7.tgz && \
    curl -fsSL "$PICO_URL" -o /tmp/picomatch.tgz && \
    echo 'a9c26ef3c436216a89b030f9dbd24a31dc069bf76f2275b81ef427470887f49b62849bf318eb1c0ed1c4df1d6904a794393cac43c91598b9c9da426eef285c18  /tmp/picomatch.tgz' | sha512sum -c - && \
    PICO_DIR=/usr/local/lib/node_modules/npm/node_modules/tinyglobby/node_modules/picomatch && \
    rm -rf "$PICO_DIR" && \
    mkdir -p "$PICO_DIR" && \
    tar xzf /tmp/picomatch.tgz -C "$PICO_DIR" --strip-components=1 && \
    # CVE-2026-33750 / CVE-2026-45149 + GHSA-3jxr-9vmj-r5cp +
    # CVE-2026-14257 / GHSA-mh99-v99m-4gvg:
    # npm -> minimatch -> brace-expansion < 5.0.12.
    BRACE_URL=https://registry.npmjs.org/brace-expansion/-/brace-expansion-5.0.12.tgz && \
    curl -fsSL "$BRACE_URL" -o /tmp/brace-expansion.tgz && \
    echo '628bd0debce168b308ac38cd0cc90d4b4d6d79af77aa11211b9c72f1febe47497e770dca8bee6c0a822823de368ae2d94c75a881692d830543854d3d88d12299  /tmp/brace-expansion.tgz' | sha512sum -c - && \
    find /usr/local/lib/node_modules/npm -path '*/node_modules/brace-expansion' -type d -prune -exec rm -rf {} + && \
    BRACE_DIR=/usr/local/lib/node_modules/npm/node_modules/brace-expansion && \
    mkdir -p "$BRACE_DIR" && \
    tar xzf /tmp/brace-expansion.tgz -C "$BRACE_DIR" --strip-components=1 && \
    node -e "const fs=require('fs'); const lock='/usr/local/lib/node_modules/npm/package-lock.json'; if (fs.existsSync(lock)) { const data=JSON.parse(fs.readFileSync(lock,'utf8')); const patch=(pkg)=>{ if (!pkg) return; pkg.version='5.0.12'; pkg.resolved='https://registry.npmjs.org/brace-expansion/-/brace-expansion-5.0.12.tgz'; pkg.integrity='sha512-YovQ3rzhaLMIrDjNDMkNS01tea93qhEhG5xy8f6+R0l+dw3Ki+5sCoIoI942iuLZTHWogWktgwVDhU09iNEimQ=='; }; if (data.packages) for (const [name,pkg] of Object.entries(data.packages)) if (name.endsWith('node_modules/brace-expansion')) patch(pkg); if (data.dependencies && data.dependencies['brace-expansion']) patch(data.dependencies['brace-expansion']); fs.writeFileSync(lock, JSON.stringify(data,null,2)+'\n'); }" && \
    find /usr/local/lib/node_modules/npm -path '*/node_modules/brace-expansion/package.json' \
      -exec node -e "const fs=require('fs'); const p=process.argv[1]; const v=JSON.parse(fs.readFileSync(p,'utf8')).version; if (v !== '5.0.12') { console.error(p + ': ' + v); process.exit(1); }" {} \;

COPY scripts/patch-picomatch.cjs /usr/local/lib/privcloud/patch-picomatch.cjs
RUN cd /usr/local/lib/node_modules/npm/node_modules/tinyglobby && \
    node /usr/local/lib/privcloud/patch-picomatch.cjs && \
    node -e "const a=require('/usr/local/lib/privcloud/patch-picomatch.cjs'); a.assertPatchedPicomatch(require('picomatch'))"

# ---------------------------
# Stage 1b: Frontend dependencies
# ---------------------------
FROM base AS frontend-deps
WORKDIR /opt/app/frontend
COPY frontend/package.json frontend/package-lock.json ./
COPY frontend/vendor ./vendor
COPY scripts/patch-picomatch.cjs /opt/app/scripts/patch-picomatch.cjs
COPY scripts/patch-fflate.cjs /opt/app/scripts/patch-fflate.cjs

RUN npm ci

# ---------------------------
# Stage 2: Frontend build
# ---------------------------
FROM base AS frontend-builder
WORKDIR /opt/app/frontend
COPY --from=frontend-deps /opt/app/frontend/node_modules ./node_modules
COPY global-agent-bootstrap.js ./global-agent-bootstrap.js
COPY frontend/ ./
COPY scripts/patch-fflate.cjs /opt/app/scripts/patch-fflate.cjs
RUN node /opt/app/scripts/patch-fflate.cjs

# Public verification prebuild inputs only. Do not copy private evidence or keys.
COPY scripts/build-public-verification.mjs /opt/app/scripts/build-public-verification.mjs
COPY LICENSE /opt/app/LICENSE
COPY verification/contractor/README.md \
     verification/contractor/FORMAT.md \
     verification/contractor/RESULTS.md \
     verification/contractor/results.json \
     verification/contractor/extended-results.json \
     verification/contractor/corpus.mjs \
     verification/contractor/real-corpus.mjs \
     verification/contractor/corpus-results.json \
     verification/contractor/candidate-scale.mjs \
     verification/contractor/candidate-scale-results.json \
     verification/contractor/decision-evaluation.mjs \
     verification/contractor/decision-evaluation-results.json \
     verification/contractor/photo-results.json \
     verification/contractor/ocr-results.json \
     verification/contractor/visible-copy-mark.ts \
     verification/contractor/forensic-decision.ts \
     verification/contractor/fragment-copy-mark.ts \
     verification/contractor/fragment-benchmark.mjs \
     verification/contractor/fragment-results.json \
     verification/contractor/preproduction-results.json \
     verification/contractor/visible-mark-benchmark.mjs \
     verification/contractor/visible-mark-results.json \
     verification/contractor/multiscale-copy-mark.ts \
     verification/contractor/multiscale-benchmark.mjs \
     verification/contractor/multiscale-results.json \
     verification/contractor/ocr-recreation.mjs \
     verification/contractor/register-photo.py \
     verification/contractor/requirements-photo.txt \
     verification/contractor/watermark.ts \
     verification/contractor/verifier.py \
     verification/contractor/benchmark.mjs \
     verification/contractor/screenshot.mjs \
     verification/contractor/screenshot-preflight.mjs \
     verification/contractor/chrome-protocol-pipe.cjs \
     verification/contractor/read-only.mjs \
     verification/contractor/package.json \
     verification/contractor/package-lock.json \
     /opt/app/verification/contractor/
COPY verification/contractor/test/evidence.test.mjs \
     verification/contractor/test/elapsed-notice.mjs \
     verification/contractor/test/execution.test.mjs \
     verification/contractor/test/fixture.mjs \
     verification/contractor/test/watermark.test.mjs \
     verification/contractor/test/read-only.test.mjs \
     verification/contractor/test/attribution.test.mjs \
     verification/contractor/test/chrome-protocol.test.mjs \
     verification/contractor/test/photo-registration.py \
     verification/contractor/test/ocr.test.mjs \
     verification/contractor/test/visible-mark.test.mjs \
     verification/contractor/test/multiscale.test.mjs \
     verification/contractor/test/fragment.test.mjs \
     verification/contractor/test/legacy-journal.test.mjs \
     /opt/app/verification/contractor/test/
COPY backend/src/teamExternal/evidence-verifier.py /opt/app/backend/src/teamExternal/evidence-verifier.py


# Next.js embarque sa propre copie compilée de picomatch. Remplacer cette copie
# par la base 4.0.7 corrigée localement avant le build couvre CVE-2026-112366,
# ainsi que les correctifs précédents CVE-2026-33671 et CVE-2026-33672.
RUN set -e; \
    COMPILED="node_modules/next/dist/compiled/picomatch"; \
    rm -rf "$COMPILED" && mkdir -p "$COMPILED"; \
    cp -R node_modules/picomatch/. "$COMPILED"/; \
    node /usr/local/lib/privcloud/patch-picomatch.cjs; \
    node -e "const a=require('/usr/local/lib/privcloud/patch-picomatch.cjs'); a.assertPatchedPicomatch(require('./node_modules/next/dist/compiled/picomatch'))"

# Normalize proxy settings before global-agent reads them.
ENV NODE_OPTIONS="--require ./global-agent-bootstrap.js"
ENV NEXT_TELEMETRY_DISABLED=1

COPY scripts/build-third-party-notices.mjs /opt/app/scripts/build-third-party-notices.mjs
RUN node /opt/app/scripts/build-third-party-notices.mjs
RUN npm run build

# Le runtime standalone reçoit uniquement la copie corrigée intégrée à Next.
# Le paquet npm picomatch reste un outil de build et ne doit pas entrer dans
# l'image finale ni être redétecté comme une dépendance runtime vulnérable.
RUN set -e; \
    COMPILED=".next/standalone/node_modules/next/dist/compiled/picomatch"; \
    REAL=".next/standalone/node_modules/picomatch"; \
    rm -rf "$COMPILED" && mkdir -p "$COMPILED" && \
    cp -R node_modules/picomatch/. "$COMPILED"/ && \
    (cd .next/standalone && NODE_OPTIONS= node /usr/local/lib/privcloud/patch-picomatch.cjs && \
      NODE_OPTIONS= node -e "const a=require('/usr/local/lib/privcloud/patch-picomatch.cjs'); a.assertPatchedPicomatch(require('./node_modules/next/dist/compiled/picomatch'))") && \
    node -e "const fs=require('fs'); const f='$COMPILED/package.json'; const p=JSON.parse(fs.readFileSync(f,'utf8')); const baseVersion=p.version; p.name='next-compiled-picomatch'; delete p.version; delete p.scripts; delete p.devDependencies; p.private=true; p.privcloudSecurityPatch={baseVersion,cve:'CVE-2026-112366'}; fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n')" && \
    rm -rf "$REAL" && \
    test ! -d "$REAL" && \
    test -z "$(find .next/standalone -type f -path '*/node_modules/picomatch/package.json' -print -quit)" && \
    grep -Fq 'CVE-2026-112366: reject single-branch extglobs' "$COMPILED/lib/parse.js"

# Snyk scans the standalone tree independently from the source node_modules.
# Fail the image build if tracing ever copies a vulnerable PostCSS package into
# that tree, instead of allowing a stale or nested copy to reach the image.
RUN set -e; \
    find .next/standalone -type f -name package.json \
      -exec node -e 'const fs=require("fs"); for (const p of process.argv.slice(1)) { const j=JSON.parse(fs.readFileSync(p,"utf8")); if (j.name !== "postcss") continue; const m=/^(\d+)\.(\d+)\.(\d+)/.exec(j.version); if (!m) throw new Error("Invalid PostCSS version in "+p+": "+j.version); const v=m.slice(1).map(Number); if (v[0] < 8 || (v[0] === 8 && v[1] < 5) || (v[0] === 8 && v[1] === 5 && v[2] < 23)) throw new Error("Vulnerable PostCSS in "+p+": "+j.version); }' {} +

# The standalone server does not install frontend dependencies. Keep its
# runtime manifest accurate and exclude build-only lock metadata from the image.
RUN node scripts/prepare-runtime-manifest.mjs

# ---------------------------
# Stage 3: Backend dependencies
# ---------------------------
# CVE-2026-4926 / CVE-2026-4923 : path-to-regexp 8.3.0 (via @nestjs/core, @nestjs/platform-express,
# @nestjs/swagger, router). Corrige par npm override "path-to-regexp": ">=8.4.0" dans package.json.
FROM base AS backend-deps
WORKDIR /opt/app/backend
COPY backend/package.json backend/package-lock.json ./
COPY backend/vendor ./vendor
COPY scripts/patch-picomatch.cjs /opt/app/scripts/patch-picomatch.cjs

RUN npm ci

# ---------------------------
# Stage 4: Backend build
# ---------------------------
FROM base AS backend-builder
WORKDIR /opt/app/backend
COPY --from=backend-deps /opt/app/backend/node_modules ./node_modules
COPY backend/ ./
# Prisma 7 : la commande seed est désormais dans prisma.config.ts (pas package.json).
# On patch les deux fichiers par sécurité (belt & suspenders) pour garantir --transpile-only.
RUN sed -i 's/ts-node prisma\/seed/ts-node --transpile-only prisma\/seed/g' package.json && \
    sed -i 's/ts-node prisma\/seed/ts-node --transpile-only prisma\/seed/g' prisma.config.ts
RUN npx prisma generate
RUN npm run build && npm prune --omit=dev

# ---------------------------
# Stage 5b: Caddyfile staging (build-only)
# ---------------------------
FROM base AS caddyfile-patcher
WORKDIR /opt/app
COPY ./reverse-proxy /opt/app/reverse-proxy

# ---------------------------
# Stage 5b: C++ runtime libraries with the fixed libstdc++
# ---------------------------
# CVE-2026-95619 / CVE-2026-102010 (fixed in 16.2.0-4) and CVE-2026-114690 /
# CVE-2026-114691 (fixed in 16.2.0-5): Debian fixes these libstdc++ flaws in
# gcc-16 and not for trixie (no-dsa). Node and its native addons
# (sharp, argon2) load libstdc++.so.6 and libgcc_s.so.1, whose ABI newer
# releases keep, and these two only need glibc 2.38, below the runtime's 2.41.
# The packages come from snapshot.debian.org and are checked by SHA-512. The
# build fails if either library asks for a newer glibc than the runtime has.
FROM base AS cxx-runtime
ARG TARGETARCH
ARG CXX_RUNTIME_URL=https://snapshot.debian.org/archive/debian/20261121T023257Z/pool/main/g/gcc-16
RUN set -eu; \
    arch="${TARGETARCH:-$(dpkg --print-architecture)}"; \
    case "$arch" in \
        amd64) triplet=x86_64-linux-gnu; \
            stdcxx=ea57fcd57772f96f52e40bb776cbbf25d15bea660ebfd70cbc383d264a4f90e5ef1b6ce7f6dfda709cb74974ae28c4f892cecf1c3c53da864c3f206b596e2ffb; \
            gcc_s=bfb8e4c12c0d113d6b7d18bb095bc2b075d07c7ddcaaedf025291d4a0ef07eaafa7b508dbd3805d6825d09621f0d7b9aca4d60a7c414fa392373779fb7eebfa2 ;; \
        arm64) triplet=aarch64-linux-gnu; \
            stdcxx=8ba16187db4efb4c8395046e0ec8d595ef66eb874a844614a69b15c6605738caaed9dc1982c4af0d8bd9e1d67b5de6507e342c69a7c4e9d03e7e8a1343db6f3a; \
            gcc_s=fd60e9791fe31bcf2178f04cb05cfb45617b6df3dfe51adda6da4291573c5ffdec39db6551f9ff70626e7af54c16458cf513bfb508d145f442e97683cb773f2b ;; \
        *) echo "No pinned C++ runtime for $arch" >&2; exit 1 ;; \
    esac; \
    cd /tmp; \
    curl -fsSL "$CXX_RUNTIME_URL/libstdc++6_16.2.0-5_${arch}.deb" -o libstdc++6.deb; \
    curl -fsSL "$CXX_RUNTIME_URL/libgcc-s1_16.2.0-5_${arch}.deb" -o libgcc-s1.deb; \
    printf '%s  %s\n' "$stdcxx" libstdc++6.deb "$gcc_s" libgcc-s1.deb | sha512sum -c -; \
    dpkg-deb -x libstdc++6.deb cxx; \
    dpkg-deb -x libgcc-s1.deb cxx; \
    mkdir /cxx; \
    cp -L "cxx/usr/lib/$triplet/libstdc++.so.6" "cxx/usr/lib/$triplet/libgcc_s.so.1" /cxx/; \
    for lib in /cxx/libstdc++.so.6 /cxx/libgcc_s.so.1; do \
        newest="$(grep -aoE 'GLIBC_2\.[0-9]+' "$lib" | sort -uV | tail -n 1)"; \
        test "$(printf '%s\n' "$newest" GLIBC_2.41 | sort -V | tail -n 1)" = GLIBC_2.41; \
    done; \
    rm -rf cxx libstdc++6.deb libgcc-s1.deb

# ---------------------------
# Stage 6: Assemble only the two C++ runtime libraries required by Node
# ---------------------------
# This stage is never published. It avoids installing a package manager in the
# final image while keeping native Node addons (sharp, argon2) operational.
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS runtime-layout
COPY --from=cxx-runtime /cxx/ /incoming-cxx/
# The multiarch triplet depends on the target platform (x86_64-linux-gnu on
# amd64, aarch64-linux-gnu on arm64), so it is derived at build time instead of
# being hardcoded: a hardcoded x86_64 path makes every non-amd64 leg of a
# multi-platform build fail with "cp: cannot stat".
#
# CVE-2026-2673: the patched OpenSSL 3.6 artifact is staged here too. Node was
# compiled with shared OpenSSL and loads precisely these two libraries. COPY has
# no shell to resolve the triplet, hence the staging through /incoming.
COPY --from=openssl-builder /usr/local/openssl/lib/libssl.so.3 /incoming/libssl.so.3
COPY --from=openssl-builder /usr/local/openssl/lib/libcrypto.so.3 /incoming/libcrypto.so.3
RUN set -eu; \
    TRIPLET="$(uname -m)-linux-gnu"; \
    LIBDIR="/runtime/usr/lib/${TRIPLET}"; \
    mkdir -p \
        "${LIBDIR}" \
        /runtime/home/privcloud-sharing/.config/caddy \
        /runtime/home/privcloud-sharing/.local/share/caddy \
        /runtime/opt/app/backend/data; \
    mv /incoming-cxx/libstdc++.so.6 /incoming-cxx/libgcc_s.so.1 "${LIBDIR}/"; \
    rmdir /incoming-cxx; \
    mv /incoming/libssl.so.3 "${LIBDIR}/libssl.so.3"; \
    mv /incoming/libcrypto.so.3 "${LIBDIR}/libcrypto.so.3"; \
    rmdir /incoming; \
    chown -R 1000:1000 \
        /runtime/home/privcloud-sharing \
        /runtime/opt/app/backend/data

# ---------------------------
# Stage 7: Shell-less distroless runtime
# ---------------------------
# base-nossl contains glibc, CA certificates and timezone data, but excludes
# OpenSSL. The patched OpenSSL build below is therefore the only libssl/libcrypto
# implementation in the runtime. There is no shell, apt, dpkg, tar, PAM,
# system SQLite, ACL/attr tooling or coreutils.
# This digest contains Debian's libc6 2.41-12+deb13u6 security update
# (CVE-2026-5450 and CVE-2026-5928 since deb13u4, CVE-2026-86805 and 13
# other glibc fixes since deb13u5, CVE-2026-136270 and 7 other glibc fixes
# since deb13u6).
# DSA-6572-1: it also contains ca-certificates 20250419+deb13u1.
# Its time zone rules are tzdata 2026f.
FROM gcr.io/distroless/base-nossl-debian13:latest@sha256:aab9cf53da97798026be648b5437aedac7ea65ef03cdc43b2a5f362e07f4f603 AS runner

COPY .docker/vex.json /usr/share/security/privcloud.vex.json

ENV NODE_ENV=docker
ENV HOME=/home/privcloud-sharing

# NODE_OPTIONS remains process-specific: proxy bootstrap is only enabled for
# the backend by entrypoint.mjs, never for SSR, Prisma or the healthcheck.

# Carries the C++ runtime libraries and the patched OpenSSL 3.6 pair
# (CVE-2026-2673), both placed under the target platform's multiarch triplet.
COPY --from=runtime-layout /runtime/ /

COPY --from=node-builder /node-artifact/node /usr/local/bin/node
COPY --from=runtime-init-builder /runtime-init /usr/local/bin/runtime-init


# --- Frontend ---
WORKDIR /opt/app/frontend
# Next.js standalone : le contenu de .next/standalone va à la racine de frontend/
# pour que server.js soit à /opt/app/frontend/server.js. Son manifeste minimal
# décrit le runtime réel. Le lockfile complet reste dans l'étape de build.
COPY --chown=1000:1000 --from=frontend-builder /opt/app/frontend/.next/standalone ./
COPY --chown=1000:1000 --from=frontend-builder /opt/app/frontend/.next/static ./.next/static
COPY --chown=1000:1000 --from=frontend-builder /opt/app/frontend/public ./public
COPY --chown=1000:1000 ./integrations/browser-extension ./public/install/browser-extension
COPY --chown=1000:1000 ./integrations/thunderbird-extension ./public/install/thunderbird-extension
COPY --chown=1000:1000 ./integrations/outlook-addin ./public/install/outlook-addin
COPY --chown=1000:1000 ./integrations/gmail-workspace-addon ./public/install/gmail-workspace-addon
COPY --chown=1000:1000 ./bridge/native-messaging ./public/install/native-messaging
COPY --chown=1000:1000 ./bridge/install ./public/install/companion/install
COPY --chown=1000:1000 ./bridge/src/privcloud-bridge.mjs ./public/install/companion/privcloud-companion.mjs
COPY --chown=1000:1000 ./bridge/src/native-transport.mjs ./public/install/companion/native-transport.mjs
COPY --chown=1000:1000 ./bridge/src/direct-upload.mjs ./public/install/companion/direct-upload.mjs
COPY --chown=1000:1000 ./bridge/package.json ./public/install/companion/package.json
COPY --chown=1000:1000 ./bridge/README.md ./public/install/companion/README.md
# Default images are copied without overwriting customized mounted images by
# runtime-init after it prepares and drops to the final volume owner.
COPY --chown=1000:1000 --from=frontend-builder /opt/app/frontend/public/img /tmp/img

# --- Backend ---
WORKDIR /opt/app/backend
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/node_modules ./node_modules
COPY --chown=1000:1000 backend/vendor/safe-diff ./vendor/safe-diff
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/dist ./dist
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/prisma ./prisma
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/package.json ./
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/tsconfig.json ./
COPY --chown=1000:1000 ./global-agent-bootstrap.js ./global-agent-bootstrap.js
# Prisma 7 : prisma.config.ts requis au runtime pour prisma migrate deploy & db seed.
# Le CLI Prisma charge nativement les fichiers .ts via jiti (pas besoin de ts-node).
COPY --chown=1000:1000 --from=backend-builder /opt/app/backend/prisma.config.ts ./

# global-agent : indispensable au RUNTIME pour préserver la politique de proxy
# explicite. Le paquet est verrouillé dans backend/package-lock.json.
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/global-agent ./node_modules/global-agent
# undici : requis pour configurer le ProxyAgent du fetch() natif Node.js.
# Le paquet est également verrouillé dans backend/package-lock.json.
# Sans ce paquet, les appels OAuth OIDC (Google) ignorent le proxy HTTP -> timeout.
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/serialize-error ./node_modules/serialize-error
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/matcher ./node_modules/matcher
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/globalthis ./node_modules/globalthis
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/semver ./node_modules/semver
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/escape-string-regexp ./node_modules/escape-string-regexp
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/define-data-property ./node_modules/define-data-property
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/define-properties ./node_modules/define-properties
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/es-define-property ./node_modules/es-define-property
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/es-errors ./node_modules/es-errors
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/gopd ./node_modules/gopd
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/has-property-descriptors ./node_modules/has-property-descriptors
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/object-keys ./node_modules/object-keys
COPY --chown=1000:1000 --from=backend-deps /opt/app/backend/node_modules/type-fest ./node_modules/type-fest

# --- Caddy : recompilé depuis les sources (golang.org/x/net patché) ---
COPY --from=caddy-builder /usr/bin/caddy /usr/bin/caddy

# --- Reverse proxy: validated Caddyfiles staged above ---
WORKDIR /opt/app
COPY --chown=1000:1000 --from=caddyfile-patcher /opt/app/reverse-proxy /opt/app/reverse-proxy
COPY --chown=1000:1000 ./scripts/docker/entrypoint.mjs ./scripts/docker/entrypoint.mjs
COPY --chown=1000:1000 ./scripts/docker/backend-node-options.cjs ./scripts/docker/backend-node-options.cjs
COPY --chown=1000:1000 LICENSE LICENSING.md COMMERCIAL_LICENSING.md ./
COPY --chown=1000:1000 LICENSES/ ./LICENSES/

EXPOSE 3000

# Exec form is required because this image intentionally contains no shell.
HEALTHCHECK --interval=10s --timeout=3s CMD ["node", "-e", "const p=process.env.BACKEND_PORT||'8080';const u=process.env.CADDY_DISABLED==='true'?`http://127.0.0.1:${p}/api/health`:'http://127.0.0.1:3000/api/health';fetch(u).then(r=>r.ok||process.exit(1)).catch(()=>process.exit(1))"]

# The init starts as root solely to prepare mounted writable directories. It
# clears supplementary groups and drops to PUID:PGID before execing Node.
USER 0
ENTRYPOINT ["/usr/local/bin/runtime-init"]
CMD ["node", "./scripts/docker/entrypoint.mjs"]
