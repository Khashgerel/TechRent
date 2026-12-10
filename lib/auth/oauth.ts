import type { OAuthProvider } from "@/lib/generated/prisma/enums";

/**
 * Google sign-in, hand-rolled.
 *
 * The authorization-code flow is three requests — send the visitor to the
 * provider, swap the returned code for a token, ask who they are — and this is
 * all of it. Auth.js would bring its own session and adapter conventions, and
 * TechRent already has a signed cookie it trusts (`./session`), so the smaller
 * piece is the flow rather than the framework.
 *
 * Facebook was offered once and has been retired. `OAuthProvider` keeps its
 * `FACEBOOK` value so no stored row is left pointing at a name the enum no
 * longer has, but nothing here serves it: it has no entry below, so its slug
 * resolves to nothing and its routes answer 404.
 *
 * No provider token is stored. The provider is asked who the visitor is once,
 * at sign-in, and nothing is ever called on their behalf afterwards.
 *
 * Free of `server-only` and of any database import so the pure parts — which
 * provider is configured, and how a provider's answer becomes a profile — can
 * be tested directly.
 */

export type ProviderConfig = {
  id: OAuthProvider;
  /** The `provider` path segment, e.g. /api/auth/google/callback. */
  slug: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
};

/**
 * Every provider on offer, keyed by its enum value.
 *
 * `satisfies` rather than an annotation so the map may be partial — a retired
 * provider has no entry — while `PROVIDERS.GOOGLE` still types as present.
 */
export const PROVIDERS = {
  GOOGLE: {
    id: "GOOGLE",
    slug: "google",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userInfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    scope: "openid email profile",
  },
} satisfies Partial<Record<OAuthProvider, ProviderConfig>>;

export function providerFromSlug(slug: string): ProviderConfig | null {
  const match = Object.values(PROVIDERS).find((p) => p.slug === slug);
  return match ?? null;
}

function credentialsFor(provider: OAuthProvider) {
  return {
    clientId: process.env[`${provider}_CLIENT_ID`],
    clientSecret: process.env[`${provider}_CLIENT_SECRET`],
  };
}

/**
 * Whether this provider has been given credentials.
 *
 * Sign-in buttons are only rendered for providers that answer true, so the
 * feature ships dormant and turns itself on when the secrets are added —
 * the same shape as `qpayConfigured`.
 */
export function providerConfigured(provider: OAuthProvider) {
  // A retired provider stays unconfigured even where its credentials are still
  // sitting in the environment, so pulling the secrets is tidying rather than
  // the thing that switches it off.
  if (!(provider in PROVIDERS)) return false;

  const { clientId, clientSecret } = credentialsFor(provider);
  return Boolean(clientId && clientSecret);
}

export function configuredProviders(): ProviderConfig[] {
  return Object.values(PROVIDERS).filter((p) => providerConfigured(p.id));
}

export function oauthEnabled() {
  return configuredProviders().length > 0;
}

export class OAuthConfigError extends Error {
  constructor(provider: OAuthProvider) {
    super(`${provider} sign-in is not configured`);
    this.name = "OAuthConfigError";
  }
}

export function redirectUriFor(baseUrl: string, provider: ProviderConfig) {
  return `${baseUrl.replace(/\/$/, "")}/api/auth/${provider.slug}/callback`;
}

/** The provider page to send the visitor to. */
export function authorizeUrlFor(
  provider: ProviderConfig,
  baseUrl: string,
  state: string,
) {
  const { clientId } = credentialsFor(provider.id);
  if (!clientId) throw new OAuthConfigError(provider.id);

  const url = new URL(provider.authorizeUrl);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUriFor(baseUrl, provider));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", provider.scope);
  url.searchParams.set("state", state);
  return url.toString();
}

export type OAuthProfile = {
  providerAccountId: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
};

/**
 * Turns Google's userinfo answer into the few fields an account needs.
 *
 * Shaped to the one provider on offer: `sub` for the identifier, `picture` as
 * a plain URL. A second provider would need its own reading of those keys —
 * they agree on almost none of them. Pure, and tested.
 */
export function normalizeProfile(
  raw: Record<string, unknown>,
): OAuthProfile | null {
  const id = raw.sub;
  if (typeof id !== "string" || id.length === 0) return null;

  const email = typeof raw.email === "string" ? raw.email.toLowerCase() : null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name : null;
  const avatarUrl = typeof raw.picture === "string" ? raw.picture : null;

  return { providerAccountId: id, name, email, avatarUrl };
}

/** Swaps the authorization code for an access token. */
export async function exchangeCode(
  provider: ProviderConfig,
  code: string,
  baseUrl: string,
): Promise<string> {
  const { clientId, clientSecret } = credentialsFor(provider.id);
  if (!clientId || !clientSecret) throw new OAuthConfigError(provider.id);

  const response = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUriFor(baseUrl, provider),
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `${provider.id} token exchange failed (${response.status})`,
    );
  }

  const body = (await response.json()) as { access_token?: unknown };
  if (typeof body.access_token !== "string") {
    throw new Error(`${provider.id} returned no access token`);
  }
  return body.access_token;
}

/** Asks the provider who the visitor is. */
export async function fetchProfile(
  provider: ProviderConfig,
  accessToken: string,
): Promise<OAuthProfile | null> {
  const response = await fetch(provider.userInfoUrl, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  if (!response.ok) return null;

  const raw = (await response.json()) as Record<string, unknown>;
  return normalizeProfile(raw);
}
