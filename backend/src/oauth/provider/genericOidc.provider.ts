import { isEmail } from "class-validator";
import { InternalServerErrorException, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { createHttpsProxyAgent } from "../../utils/https-proxy-agent.util";
import * as jmespath from "jmespath";
import * as jose from "jose";
import { nanoid } from "nanoid";
import { ConfigService } from "../../config/config.service";
import { OAuthCallbackDto } from "../dto/oauthCallback.dto";
import { OAuthSignInDto } from "../dto/oauthSignIn.dto";
import { ErrorPageException } from "../exceptions/errorPage.exception";
import {
  OAuthProvider,
  OAuthToken,
  AuthEndpointResult,
  AuthEndpointOptions,
} from "./oauthProvider.interface";

// Asymmetric signatures only: the JWKS never holds a shared secret.
const ID_TOKEN_ALGORITHMS = [
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "EdDSA",
];

export abstract class GenericOidcProvider implements OAuthProvider<OidcToken> {
  protected discoveryUri: string;
  private configuration: OidcConfigurationCache;
  private jwk: OidcJwkCache;
  private jwksAgent: ReturnType<typeof createHttpsProxyAgent> | undefined;
  private remoteJwks: ReturnType<typeof jose.createRemoteJWKSet> | undefined;
  protected logger: Logger = new Logger(
    Object.getPrototypeOf(this).constructor.name,
  );

  protected constructor(
    protected name: string,
    protected keyOfConfigUpdateEvents: string[],
    protected config: ConfigService,
    protected jwtService: JwtService,
  ) {
    this.discoveryUri = this.getDiscoveryUri();
    this.config.addListener("update", (key: string) => {
      if (this.keyOfConfigUpdateEvents.includes(key)) {
        this.deinit();
        this.discoveryUri = this.getDiscoveryUri();
      }
    });
  }

  protected getRedirectUri(): string {
    return `${this.config.get("general.appUrl")}/api/oauth/callback/${
      this.name
    }`;
  }

  async getConfiguration(): Promise<OidcConfiguration> {
    if (!this.configuration || this.configuration.expires < Date.now()) {
      await this.fetchConfiguration();
    }
    return this.configuration.data;
  }

  async getJwk(): Promise<OidcJwk[]> {
    if (!this.jwk || this.jwk.expires < Date.now()) {
      await this.fetchJwk();
    }
    return this.jwk.data;
  }

  async getAuthEndpoint(
    state: string,
    options: AuthEndpointOptions = {},
  ): Promise<AuthEndpointResult> {
    const configuration = await this.getConfiguration();
    const endpoint = configuration.authorization_endpoint;

    const nonce = nanoid();

    return {
      url:
        endpoint +
        "?" +
        new URLSearchParams({
          client_id: this.config.getOAuth(this.name, "clientId"),
          response_type: "code",
          scope:
            this.name == "oidc"
              ? this.config.get(`oauth.oidc-scope`)
              : "openid email profile",
          redirect_uri: this.getRedirectUri(),
          state,
          nonce,
          ...(options.codeChallenge && this.supportsPkce(configuration)
            ? {
                code_challenge: options.codeChallenge,
                code_challenge_method: "S256",
              }
            : {}),
          // Re-authentication: a fresh sign-in, not a silent session reuse.
          ...(options.reauthenticate ? { prompt: "login", max_age: "0" } : {}),
        }).toString(),
      nonce,
    };
  }

  async getToken(query: OAuthCallbackDto): Promise<OAuthToken<OidcToken>> {
    const configuration = await this.getConfiguration();
    const endpoint = configuration.token_endpoint;
    const redirectUri = this.getRedirectUri();

    const body = new URLSearchParams({
      client_id: this.config.getOAuth(this.name, "clientId"),
      ...(await this.getClientCredentials(endpoint)),
      grant_type: "authorization_code",
      code: query.code,
      redirect_uri: redirectUri,
      ...(query.codeVerifier && this.supportsPkce(configuration)
        ? { code_verifier: query.codeVerifier }
        : {}),
    }).toString();

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });

    const token = (await res.json()) as OidcToken;

    const tokenError = (token as unknown as Record<string, unknown>).error;
    if (
      !res.ok ||
      tokenError ||
      typeof token.id_token !== "string" ||
      !token.id_token
    ) {
      this.logger.error(
        `Token exchange failed for provider ${this.name} (HTTP ${res.status}${describeTokenError(token)})`,
      );
      throw new ErrorPageException("invalid_token");
    }

    return {
      accessToken: token.access_token,
      expiresIn: token.expires_in,
      idToken: token.id_token,
      refreshToken: token.refresh_token,
      tokenType: token.token_type,
      rawToken: token,
    };
  }

  async getUserInfo(
    token: OAuthToken<OidcToken>,
    query: OAuthCallbackDto,
    claim?: string,
    roleConfig?: {
      path?: string;
      generalAccess?: string;
      adminAccess?: string;
    },
  ): Promise<OAuthSignInDto> {
    const idTokenData = await this.verifyIdToken(token.idToken);

    if (!idTokenData) {
      this.logger.error(
        `Cannot extract ID token from OAuth response for provider ${this.name}`,
      );
      throw new InternalServerErrorException();
    }

    // The controller reads the nonce from the state cookie.
    const nonce = query.nonce;

    if (!nonce || nonce !== idTokenData.nonce) {
      this.logger.error(
        `ID token nonce validation failed for provider ${this.name}`,
      );
      throw new ErrorPageException("invalid_token");
    }
    const username = claim
      ? idTokenData[claim]
      : idTokenData.preferred_username ||
        idTokenData.name ||
        idTokenData.nickname;

    let isAdmin: boolean;

    if (roleConfig?.path) {
      // A path to read roles from the token is configured
      let roles: string[] = [];
      try {
        const rolesClaim = jmespath.search(idTokenData, roleConfig.path);
        if (Array.isArray(rolesClaim)) {
          roles = rolesClaim;
        }
      } catch {
        this.logger.warn(
          `Roles not found at the configured claim path for provider ${this.name}`,
        );
      }

      if (
        roleConfig.generalAccess &&
        !roles.includes(roleConfig.generalAccess)
      ) {
        // Role for general access is configured and the user does not have it
        this.logger.error(
          `ID token does not grant general access for provider ${this.name}`,
        );
        throw new ErrorPageException("user_not_allowed");
      }
      if (roleConfig.adminAccess) {
        // Role for admin access is configured
        isAdmin = roles.includes(roleConfig.adminAccess);
      }
    }

    if (!username) {
      this.logger.error(
        `Cannot resolve a username from the verified ID token for provider ${this.name}`,
      );
      throw new ErrorPageException("cannot_get_user_info", undefined, [
        `provider_${this.name}`,
      ]);
    }

    return {
      provider: this.name as OAuthSignInDto["provider"],
      email: this.hasVerifiedEmail(idTokenData) ? idTokenData.email : undefined,
      ...(!this.vouchesMailbox && { emailDomainOnly: true }),
      unverifiedEmail: this.hasVerifiedEmail(idTokenData)
        ? undefined
        : this.unverifiedEmail(idTokenData),
      providerId: idTokenData.sub,
      providerUsername: username,
      ...(isAdmin !== undefined && { isAdmin }),
      idToken: `${this.name}:${token.idToken}`,
      ...(typeof idTokenData.auth_time === "number" && {
        authTime: idTokenData.auth_time,
      }),
    };
  }

  async recoverVerifiedEmail(
    idToken: string,
    subject: string,
  ): Promise<string | undefined> {
    try {
      const verified = await jose.compactVerify(
        idToken,
        await this.getRemoteJwks(),
      );
      const stored: unknown = JSON.parse(
        Buffer.from(verified.payload).toString("utf8"),
      );
      if (
        !stored ||
        typeof stored !== "object" ||
        Array.isArray(stored) ||
        !("iat" in stored)
      ) {
        return undefined;
      }
      const issuedAt = stored.iat;
      if (
        typeof issuedAt !== "number" ||
        !Number.isSafeInteger(issuedAt) ||
        issuedAt < 0 ||
        issuedAt > Math.floor(Date.now() / 1000)
      ) {
        return undefined;
      }
      const notBefore = "nbf" in stored ? stored.nbf : issuedAt;
      if (
        typeof notBefore !== "number" ||
        !Number.isSafeInteger(notBefore) ||
        notBefore < 0 ||
        notBefore > Math.floor(Date.now() / 1000)
      ) {
        return undefined;
      }
      // Only legacy recovery uses an authenticated historical validity date.
      const claims = await this.verifyIdToken(
        idToken,
        new Date(Math.max(issuedAt, notBefore) * 1000),
      );
      return claims.sub === subject &&
        typeof claims.email === "string" &&
        this.hasVerifiedEmail(claims)
        ? claims.email.toLowerCase()
        : undefined;
    } catch {
      return undefined;
    }
  }

  protected abstract getDiscoveryUri(): string;

  protected async getClientCredentials(
    _tokenEndpoint: string,
  ): Promise<Record<string, string>> {
    return { client_secret: this.config.getOAuth(this.name, "clientSecret") };
  }

  protected hasVerifiedEmail(idToken: OidcIdToken): boolean {
    return idToken.email_verified === true;
  }

  // Providers known to accept S256 even when discovery does not say so.
  protected readonly alwaysPkce: boolean = false;

  protected supportsPkce(configuration: OidcConfiguration): boolean {
    return (
      this.alwaysPkce ||
      configuration.code_challenge_methods_supported?.includes("S256") === true
    );
  }

  // False when the provider vouches for the domain, not for the mailbox.
  protected readonly vouchesMailbox: boolean = true;

  protected unverifiedEmail(idToken: OidcIdToken): string | undefined {
    return typeof idToken.email === "string" && isEmail(idToken.email)
      ? idToken.email.toLowerCase()
      : undefined;
  }

  protected getExpectedIssuers(
    configuration: OidcConfiguration,
    _idToken: OidcIdToken,
  ): string | string[] {
    return configuration.issuer;
  }

  private async fetchConfiguration(): Promise<void> {
    const res = await fetch(requireSecureUrl(this.discoveryUri), {
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
    if (!res.ok) {
      throw new Error(`OIDC discovery failed (HTTP ${res.status})`);
    }
    const data = (await res.json()) as OidcConfiguration;
    for (const url of [
      data.issuer,
      data.authorization_endpoint,
      data.token_endpoint,
      data.jwks_uri,
    ]) {
      requireSecureUrl(url);
    }
    const expires = res.headers.has("expires")
      ? new Date(res.headers.get("expires")).getTime()
      : Date.now() + 1000 * 60 * 60 * 24;
    this.configuration = { expires, data };
  }

  private async fetchJwk(): Promise<void> {
    const configuration = await this.getConfiguration();
    const res = await fetch(requireSecureUrl(configuration.jwks_uri), {
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
    const expires = res.headers.has("expires")
      ? new Date(res.headers.get("expires")).getTime()
      : Date.now() + 1000 * 60 * 60 * 24;
    this.jwk = {
      expires,
      data: (await res.json())["keys"],
    };
  }

  private deinit() {
    this.discoveryUri = undefined;
    this.configuration = undefined;
    this.jwk = undefined;
    this.remoteJwks = undefined;
    this.jwksAgent?.destroy();
    this.jwksAgent = undefined;
  }

  /**
   * Build (or return cached) a JOSE RemoteJWKSet bound to the provider's jwks_uri.
   */
  private async getRemoteJwks() {
    if (!this.remoteJwks) {
      const configuration = await this.getConfiguration();
      const url = new URL(configuration.jwks_uri);
      if (url.protocol !== "https:") {
        throw new Error("OIDC JWKS must use HTTPS");
      }
      // JOSE v4 uses node:https, independently of the fetch dispatcher used for
      // discovery and token exchange. Route its verified TLS tunnel explicitly.
      this.jwksAgent = createHttpsProxyAgent(url);
      this.remoteJwks = jose.createRemoteJWKSet(url, {
        agent: this.jwksAgent,
        timeoutDuration: 15_000,
      });
    }
    return this.remoteJwks;
  }

  // Authentication uses the current time unless legacy recovery supplies a date.
  private async verifyIdToken(
    idToken: string,
    currentDate?: Date,
  ): Promise<OidcIdToken> {
    try {
      const jwks = await this.getRemoteJwks();
      const configuration = await this.getConfiguration();
      const clientId = this.config.getOAuth(this.name, "clientId");
      if (typeof clientId !== "string" || !clientId.trim()) {
        throw new jose.errors.JWTClaimValidationFailed(
          "Provider audience is not configured",
          "aud",
          "missing",
        );
      }

      const { payload } = await jose.jwtVerify(idToken, jwks, {
        audience: clientId,
        algorithms: ID_TOKEN_ALGORITHMS,
        ...(currentDate && {
          currentDate,
          requiredClaims: ["iat", "exp", "sub", "iss"],
        }),
      });
      const claims = payload as unknown as OidcIdToken;

      if (
        ![this.getExpectedIssuers(configuration, claims)]
          .flat()
          .includes(claims.iss)
      ) {
        throw new jose.errors.JWTClaimValidationFailed(
          'unexpected "iss" claim value',
          "iss",
          "check_failed",
        );
      }

      return claims;
    } catch (error) {
      // Never log the token, claims, raw error message or a proxy URL.
      let reason = "key_retrieval_failed";
      if (error instanceof jose.errors.JWTClaimValidationFailed) {
        reason = ["iss", "aud", "nbf"].includes(error.claim)
          ? `claim_${error.claim}_invalid`
          : "claim_invalid";
      } else if (error instanceof jose.errors.JWTExpired) {
        reason = "token_expired";
      } else if (error instanceof jose.errors.JWKSTimeout) {
        reason = "jwks_timeout";
      } else if (
        error instanceof jose.errors.JWKInvalid ||
        error instanceof jose.errors.JWKSInvalid
      ) {
        reason = "jwks_invalid";
      } else if (error instanceof jose.errors.JWKSNoMatchingKey) {
        reason = "signing_key_not_found";
      } else if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
        reason = "signature_invalid";
      } else if (error instanceof jose.errors.JOSEError) {
        reason = "token_or_jwks_invalid";
      } else if (error instanceof Error && "code" in error) {
        switch (error.code) {
          case "ENOTFOUND":
          case "EAI_AGAIN":
            reason = "jwks_dns_failed";
            break;
          case "ECONNREFUSED":
          case "ECONNRESET":
          case "ETIMEDOUT":
            reason = "jwks_connection_failed";
            break;
          case "ERR_TLS_CERT_ALTNAME_INVALID":
          case "CERT_HAS_EXPIRED":
          case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
          case "UNABLE_TO_GET_ISSUER_CERT_LOCALLY":
          case "DEPTH_ZERO_SELF_SIGNED_CERT":
          case "SELF_SIGNED_CERT_IN_CHAIN":
            reason = "jwks_tls_failed";
            break;
        }
      }
      this.logger.error(
        `ID token verification failed for provider ${this.name} (${reason})`,
      );
      throw new ErrorPageException("invalid_token");
    }
  }
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Provider metadata travels over HTTPS, plain HTTP only on this machine. */
export function requireSecureUrl(value: unknown): string {
  let url: URL;
  try {
    url = new URL(String(value));
  } catch {
    throw new Error("OIDC metadata holds an invalid URL");
  }
  if (
    url.protocol !== "https:" &&
    !(url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))
  ) {
    throw new Error("OIDC metadata must use HTTPS");
  }
  return url.toString();
}

function describeTokenError(token: unknown): string {
  const { error, error_codes: codes } = token as {
    error?: unknown;
    error_codes?: unknown;
  };
  const code = Array.isArray(codes) ? codes[0] : undefined;
  return [
    typeof error === "string" && /^[a-z_]{1,64}$/.test(error)
      ? `, ${error}`
      : "",
    Number.isInteger(code) ? `, code ${code}` : "",
  ].join("");
}

export interface OidcCache<T> {
  expires: number;
  data: T;
}

export interface OidcConfiguration {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
  jwks_uri: string;
  response_types_supported: string[];
  id_token_signing_alg_values_supported: string[];
  code_challenge_methods_supported?: string[];
  scopes_supported?: string[];
  claims_supported?: string[];
  frontchannel_logout_supported?: boolean;
  end_session_endpoint?: string;
}

export interface OidcJwk {
  e: string;
  alg: string;
  kid: string;
  use: string;
  kty: string;
  n: string;
}

export type OidcConfigurationCache = OidcCache<OidcConfiguration>;

export type OidcJwkCache = OidcCache<OidcJwk[]>;

export interface OidcToken {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  id_token: string;
}

export interface OidcIdToken {
  iss: string;
  sub: string;
  exp: number;
  iat: number;
  email: string;
  email_verified?: boolean;
  name: string;
  nickname: string;
  preferred_username: string;
  nonce: string;
  // Sent when the request asked for max_age.
  auth_time?: number;
  // Microsoft Entra only: the tenant, and whether its email domain owner is verified.
  tid?: string;
  xms_edov?: boolean | string | number;
}
