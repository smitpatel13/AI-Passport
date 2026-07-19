import { googleWorkspaceReportsScope, sanitizeRawMetadata } from "@ai-passport/connectors";
import { loadEnv } from "@ai-passport/config";
import {
  decodeConnectorTokenKey,
  encryptConnectorToken,
  type ConnectorTokenEnvelope,
} from "@ai-passport/db";

export const googleOAuthStateCookie = "ai-passport.google-oauth-state";
export const googleWorkspaceExternalAccountId = "google-workspace-admin-reports";
export const googleWorkspaceSourceSystem = "google_workspace_oauth_token";

interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

export interface StoredGoogleTokenMetadata {
  oauth: {
    grantedScopes: string[];
    tokenType: string | null;
  };
  tokenSet: {
    accessToken: Omit<ConnectorTokenEnvelope, "ciphertext">;
    refreshToken?: Omit<ConnectorTokenEnvelope, "ciphertext">;
  };
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const env = loadEnv();
  const clientId = env.GOOGLE_WORKSPACE_OAUTH_CLIENT_ID;
  const clientSecret = env.GOOGLE_WORKSPACE_OAUTH_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Google Workspace OAuth client id and secret are required.");
  }

  return {
    clientId,
    clientSecret,
    redirectUri:
      env.GOOGLE_WORKSPACE_OAUTH_REDIRECT_URI ??
      `${env.NEXT_PUBLIC_APP_URL}/api/connectors/google/callback`,
  };
}

export function createGoogleAuthorizationUrl(input: {
  config: GoogleOAuthConfig;
  state: string;
}): URL {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");

  url.searchParams.set("access_type", "offline");
  url.searchParams.set("client_id", input.config.clientId);
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("redirect_uri", input.config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", googleWorkspaceReportsScope);
  url.searchParams.set("state", input.state);

  return url;
}

export async function exchangeGoogleAuthorizationCode(input: {
  code: string;
  config: GoogleOAuthConfig;
  fetchImpl?: typeof fetch;
}): Promise<GoogleTokenResponse> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    client_id: input.config.clientId,
    client_secret: input.config.clientSecret,
    code: input.code,
    grant_type: "authorization_code",
    redirect_uri: input.config.redirectUri,
  });
  const response = await fetchImpl("https://oauth2.googleapis.com/token", {
    body,
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    method: "POST",
  });
  const parsed = (await response.json()) as GoogleTokenResponse;

  if (!response.ok) {
    const sanitized = sanitizeRawMetadata(parsed as Record<string, unknown>);
    const error = typeof sanitized.error === "string" ? sanitized.error : "unknown_error";

    throw new Error(`Google OAuth token exchange failed: ${error}.`);
  }

  return parsed;
}

export function encryptedGoogleTokenData(input: {
  accessToken: string;
  expiresIn?: number;
  organizationId: string;
  refreshToken?: string;
  scope?: string;
  tokenType?: string;
}) {
  const key = decodeConnectorTokenKey(process.env.CONNECTOR_TOKEN_ENCRYPTION_KEY);
  const keyId = "connector-token-key";
  const accessToken = encryptConnectorToken(input.accessToken, {
    aad: `google:${input.organizationId}:access`,
    key,
    keyId,
  });
  const refreshToken = input.refreshToken
    ? encryptConnectorToken(input.refreshToken, {
        aad: `google:${input.organizationId}:refresh`,
        key,
        keyId,
      })
    : null;
  const tokenMetadata: StoredGoogleTokenMetadata = {
    oauth: {
      grantedScopes: input.scope?.split(/\s+/).filter(Boolean) ?? [],
      tokenType: input.tokenType ?? null,
    },
    tokenSet: {
      accessToken: {
        algorithm: accessToken.algorithm,
        authTag: accessToken.authTag,
        iv: accessToken.iv,
        keyId: accessToken.keyId,
      },
      ...(refreshToken
        ? {
            refreshToken: {
              algorithm: refreshToken.algorithm,
              authTag: refreshToken.authTag,
              iv: refreshToken.iv,
              keyId: refreshToken.keyId,
            },
          }
        : {}),
    },
  };

  return {
    encryptedAccessToken: accessToken.ciphertext,
    encryptedRefreshToken: refreshToken?.ciphertext,
    encryptedTokenMetadata: tokenMetadata,
    tokenAuthTag: refreshToken?.authTag ?? accessToken.authTag,
    tokenExpiresAt: input.expiresIn ? new Date(Date.now() + input.expiresIn * 1000) : null,
    tokenIv: refreshToken?.iv ?? accessToken.iv,
    tokenKeyId: accessToken.keyId,
  };
}
