import {
  ConnectorAccountStatus,
  ConnectorProvider,
  createAuditEvent,
  Prisma,
  prisma,
} from "@ai-passport/db";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { requireInternalUser } from "../../../../../lib/auth";
import { validateOrganizationAccess } from "../../../../../lib/organizations";
import {
  encryptedGoogleTokenData,
  exchangeGoogleAuthorizationCode,
  getGoogleOAuthConfig,
  googleOAuthStateCookie,
  googleWorkspaceExternalAccountId,
  googleWorkspaceSourceSystem,
  type StoredGoogleTokenMetadata,
} from "../../../../../lib/google-oauth";

export const dynamic = "force-dynamic";

interface StoredGoogleOAuthState {
  organizationId: string;
  state: string;
  userId: string;
}

function parseStateCookie(value: string | undefined): StoredGoogleOAuthState | null {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as Partial<StoredGoogleOAuthState>;

    if (
      typeof parsed.organizationId === "string" &&
      typeof parsed.state === "string" &&
      typeof parsed.userId === "string"
    ) {
      return parsed as StoredGoogleOAuthState;
    }
  } catch (_error) {
    return null;
  }

  return null;
}

function connectorsRedirect(request: NextRequest, status: string): NextResponse {
  return NextResponse.redirect(new URL(`/dashboard/connectors?google=${status}`, request.url));
}

function clearStateCookie() {
  cookies().set(googleOAuthStateCookie, "", {
    httpOnly: true,
    maxAge: 0,
    path: "/api/connectors/google",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

function existingTokenMetadata(value: unknown): StoredGoogleTokenMetadata | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as Partial<StoredGoogleTokenMetadata>;

  return candidate.tokenSet?.accessToken ? (candidate as StoredGoogleTokenMetadata) : null;
}

export async function GET(request: NextRequest) {
  const user = await requireInternalUser();
  const searchParams = request.nextUrl.searchParams;
  const error = searchParams.get("error");

  if (error) {
    return connectorsRedirect(request, "error");
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const storedState = parseStateCookie(cookies().get(googleOAuthStateCookie)?.value);

  clearStateCookie();

  if (
    !code ||
    !state ||
    !storedState ||
    storedState.state !== state ||
    storedState.userId !== user.id
  ) {
    return connectorsRedirect(request, "state-error");
  }

  await validateOrganizationAccess(user.id, storedState.organizationId);

  const tokenResponse = await exchangeGoogleAuthorizationCode({
    code,
    config: getGoogleOAuthConfig(),
  });

  if (!tokenResponse.access_token) {
    return connectorsRedirect(request, "token-error");
  }

  const existingConnector = await prisma.connectorAccount.findUnique({
    where: {
      organizationId_provider_externalAccountId: {
        externalAccountId: googleWorkspaceExternalAccountId,
        organizationId: storedState.organizationId,
        provider: ConnectorProvider.GOOGLE_WORKSPACE,
      },
    },
  });
  const encryptedTokens = encryptedGoogleTokenData({
    accessToken: tokenResponse.access_token,
    organizationId: storedState.organizationId,
    ...(tokenResponse.expires_in !== undefined ? { expiresIn: tokenResponse.expires_in } : {}),
    ...(tokenResponse.refresh_token ? { refreshToken: tokenResponse.refresh_token } : {}),
    ...(tokenResponse.scope ? { scope: tokenResponse.scope } : {}),
    ...(tokenResponse.token_type ? { tokenType: tokenResponse.token_type } : {}),
  });
  const previousTokenMetadata = existingTokenMetadata(existingConnector?.encryptedTokenMetadata);

  if (!tokenResponse.refresh_token && !existingConnector?.encryptedRefreshToken) {
    return connectorsRedirect(request, "refresh-token-missing");
  }

  const encryptedRefreshToken =
    encryptedTokens.encryptedRefreshToken ?? existingConnector?.encryptedRefreshToken ?? null;
  const encryptedTokenMetadata: StoredGoogleTokenMetadata = {
    ...encryptedTokens.encryptedTokenMetadata,
    tokenSet: {
      ...encryptedTokens.encryptedTokenMetadata.tokenSet,
      ...(!encryptedTokens.encryptedTokenMetadata.tokenSet.refreshToken &&
      previousTokenMetadata?.tokenSet.refreshToken
        ? { refreshToken: previousTokenMetadata.tokenSet.refreshToken }
        : {}),
    },
  };
  const connectorAccount = await prisma.connectorAccount.upsert({
    create: {
      displayName: "Google Workspace OAuth Token Audit",
      encryptedAccessToken: encryptedTokens.encryptedAccessToken,
      encryptedRefreshToken,
      encryptedTokenMetadata: encryptedTokenMetadata as unknown as Prisma.InputJsonValue,
      externalAccountId: googleWorkspaceExternalAccountId,
      organizationId: storedState.organizationId,
      provider: ConnectorProvider.GOOGLE_WORKSPACE,
      rawMetadata: {
        connectedBy: user.id,
        connectedByEmail: user.email,
        grantedScopes: tokenResponse.scope?.split(/\s+/).filter(Boolean) ?? [],
        sourceSystem: googleWorkspaceSourceSystem,
      },
      status: ConnectorAccountStatus.CONNECTED,
      tokenAuthTag: encryptedTokens.tokenAuthTag,
      tokenExpiresAt: encryptedTokens.tokenExpiresAt,
      tokenIv: encryptedTokens.tokenIv,
      tokenKeyId: encryptedTokens.tokenKeyId,
    },
    update: {
      displayName: "Google Workspace OAuth Token Audit",
      encryptedAccessToken: encryptedTokens.encryptedAccessToken,
      encryptedRefreshToken,
      encryptedTokenMetadata: encryptedTokenMetadata as unknown as Prisma.InputJsonValue,
      rawMetadata: {
        connectedBy: user.id,
        connectedByEmail: user.email,
        grantedScopes: tokenResponse.scope?.split(/\s+/).filter(Boolean) ?? [],
        reconnectedAt: new Date().toISOString(),
        sourceSystem: googleWorkspaceSourceSystem,
      },
      status: ConnectorAccountStatus.CONNECTED,
      tokenAuthTag: encryptedTokens.tokenAuthTag,
      tokenExpiresAt: encryptedTokens.tokenExpiresAt,
      tokenIv: encryptedTokens.tokenIv,
      tokenKeyId: encryptedTokens.tokenKeyId,
    },
    where: {
      organizationId_provider_externalAccountId: {
        externalAccountId: googleWorkspaceExternalAccountId,
        organizationId: storedState.organizationId,
        provider: ConnectorProvider.GOOGLE_WORKSPACE,
      },
    },
  });

  await createAuditEvent(prisma, {
    action: "connector.connected",
    entityId: connectorAccount.id,
    entityType: "ConnectorAccount",
    metadata: {
      provider: ConnectorProvider.GOOGLE_WORKSPACE,
      sourceSystem: googleWorkspaceSourceSystem,
    },
    organizationId: storedState.organizationId,
    userId: user.id,
  });

  return connectorsRedirect(request, "connected");
}
