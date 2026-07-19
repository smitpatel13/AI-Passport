import { loadEnv } from "@ai-passport/config";
import {
  GoogleWorkspaceConnector,
  MockConnector,
  type ConnectorInventoryResult,
  type NormalizedExternalApp,
} from "@ai-passport/connectors";
import {
  assessAppRisk,
  type RiskFinding as CoreRiskFinding,
  type RiskSeverity as CoreRiskSeverity,
  type ScanJobData,
} from "@ai-passport/core";
import {
  ConnectorAccountStatus,
  ConnectorProvider,
  createAuditEvent,
  decodeConnectorTokenKey,
  decryptConnectorToken,
  encryptConnectorToken,
  Prisma,
  prisma,
  RiskSeverity,
  ScanStatus,
  type ConnectorTokenEnvelope,
  type DbClient,
} from "@ai-passport/db";
import type { Job } from "bullmq";

const riskSeverityMap: Record<CoreRiskSeverity, RiskSeverity> = {
  CRITICAL: RiskSeverity.CRITICAL,
  HIGH: RiskSeverity.HIGH,
  LOW: RiskSeverity.LOW,
  MEDIUM: RiskSeverity.MEDIUM,
};

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown scan failure.";
}

type ConnectorAccountRecord = Prisma.ConnectorAccountGetPayload<Record<string, never>>;

interface StoredGoogleTokenMetadata {
  oauth?: {
    grantedScopes?: string[];
    tokenType?: string | null;
  };
  tokenSet?: {
    accessToken?: Omit<ConnectorTokenEnvelope, "ciphertext">;
    refreshToken?: Omit<ConnectorTokenEnvelope, "ciphertext">;
  };
}

interface GoogleRefreshResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

function googleTokenMetadata(value: Prisma.JsonValue): StoredGoogleTokenMetadata {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as StoredGoogleTokenMetadata)
    : {};
}

function googleTokenEnvelope(
  connectorAccount: ConnectorAccountRecord,
  tokenType: "accessToken" | "refreshToken",
): ConnectorTokenEnvelope {
  const metadata = googleTokenMetadata(connectorAccount.encryptedTokenMetadata);
  const tokenMetadata = metadata.tokenSet?.[tokenType];
  const ciphertext =
    tokenType === "accessToken"
      ? connectorAccount.encryptedAccessToken
      : connectorAccount.encryptedRefreshToken;

  if (!tokenMetadata || !ciphertext) {
    throw new Error("Google Workspace connector requires reauthorization.");
  }

  return {
    ...tokenMetadata,
    ciphertext,
  };
}

function decryptGoogleToken(
  connectorAccount: ConnectorAccountRecord,
  tokenType: "accessToken" | "refreshToken",
): string {
  return decryptConnectorToken(googleTokenEnvelope(connectorAccount, tokenType), {
    aad: `google:${connectorAccount.organizationId}:${
      tokenType === "accessToken" ? "access" : "refresh"
    }`,
    key: decodeConnectorTokenKey(process.env.CONNECTOR_TOKEN_ENCRYPTION_KEY),
  });
}

function googleAccessTokenIsFresh(connectorAccount: ConnectorAccountRecord): boolean {
  if (!connectorAccount.encryptedAccessToken) {
    return false;
  }

  if (!connectorAccount.tokenExpiresAt) {
    return true;
  }

  return connectorAccount.tokenExpiresAt.getTime() > Date.now() + 60_000;
}

async function refreshGoogleAccessToken(connectorAccount: ConnectorAccountRecord): Promise<string> {
  const env = loadEnv();
  const clientId = env.GOOGLE_WORKSPACE_OAUTH_CLIENT_ID;
  const clientSecret = env.GOOGLE_WORKSPACE_OAUTH_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Google Workspace OAuth client id and secret are required for token refresh.");
  }

  const refreshToken = decryptGoogleToken(connectorAccount, "refreshToken");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    method: "POST",
  });
  const parsed = (await response.json()) as GoogleRefreshResponse;

  if (!response.ok || !parsed.access_token) {
    const providerError = parsed.error ?? `http_${response.status}`;

    throw new Error(`Google Workspace token refresh failed: ${providerError}.`);
  }

  const key = decodeConnectorTokenKey(process.env.CONNECTOR_TOKEN_ENCRYPTION_KEY);
  const encryptedAccessToken = encryptConnectorToken(parsed.access_token, {
    aad: `google:${connectorAccount.organizationId}:access`,
    key,
    keyId: connectorAccount.tokenKeyId ?? "connector-token-key",
  });
  const existingMetadata = googleTokenMetadata(connectorAccount.encryptedTokenMetadata);
  const encryptedTokenMetadata: StoredGoogleTokenMetadata = {
    ...existingMetadata,
    oauth: {
      grantedScopes:
        parsed.scope?.split(/\s+/).filter(Boolean) ?? existingMetadata.oauth?.grantedScopes ?? [],
      tokenType: parsed.token_type ?? existingMetadata.oauth?.tokenType ?? null,
    },
    tokenSet: {
      ...existingMetadata.tokenSet,
      accessToken: {
        algorithm: encryptedAccessToken.algorithm,
        authTag: encryptedAccessToken.authTag,
        iv: encryptedAccessToken.iv,
        keyId: encryptedAccessToken.keyId,
      },
    },
  };

  await prisma.connectorAccount.update({
    data: {
      encryptedAccessToken: encryptedAccessToken.ciphertext,
      encryptedTokenMetadata: encryptedTokenMetadata as Prisma.InputJsonValue,
      status: ConnectorAccountStatus.CONNECTED,
      tokenExpiresAt: parsed.expires_in
        ? new Date(Date.now() + parsed.expires_in * 1000)
        : connectorAccount.tokenExpiresAt,
      tokenKeyId: encryptedAccessToken.keyId,
    },
    where: { id: connectorAccount.id },
  });

  return parsed.access_token;
}

async function googleAccessToken(connectorAccount: ConnectorAccountRecord): Promise<string> {
  if (googleAccessTokenIsFresh(connectorAccount)) {
    return decryptGoogleToken(connectorAccount, "accessToken");
  }

  return refreshGoogleAccessToken(connectorAccount);
}

async function prepareScan(data: ScanJobData) {
  if (data.scanId) {
    const existingScan = await prisma.scan.findFirst({
      where: {
        connectorAccountId: data.connectorAccountId,
        id: data.scanId,
        organizationId: data.organizationId,
      },
    });

    if (!existingScan) {
      throw new Error("Queued scan was not found for this connector account.");
    }

    return prisma.scan.update({
      data: {
        errorMessage: null,
        rawMetadata: {
          job: {
            startedByJob: true,
          },
        },
        startedAt: new Date(),
        status: ScanStatus.RUNNING,
      },
      where: { id: existingScan.id },
    });
  }

  return prisma.scan.create({
    data: {
      connectorAccountId: data.connectorAccountId,
      organizationId: data.organizationId,
      rawMetadata: {
        job: {
          createdByWorker: true,
        },
      },
      startedAt: new Date(),
      status: ScanStatus.RUNNING,
    },
  });
}

function findingRawMetadata(finding: CoreRiskFinding): Prisma.InputJsonObject {
  return {
    recommendedAction: finding.recommendedAction,
    riskSignals: json(finding.riskSignals),
    type: finding.type,
  };
}

async function saveAppInventory(
  db: DbClient,
  input: {
    app: NormalizedExternalApp;
    connectorAccountId: string;
    organizationId: string;
    scanId: string;
  },
) {
  const assessment = assessAppRisk(input.app);
  const externalApp = await db.externalApp.upsert({
    create: {
      category: input.app.category,
      connectorAccountId: input.connectorAccountId,
      externalId: input.app.externalId,
      homepageUrl: input.app.homepageUrl ?? null,
      name: input.app.name,
      organizationId: input.organizationId,
      rawMetadata: json({
        ...input.app.rawMetadata,
        aiDetected: input.app.aiDetected,
        aiDetectionSignals: input.app.aiDetectionSignals,
        domain: input.app.domain,
        sourceSystem: input.app.sourceSystem,
      }),
      riskScore: assessment.score,
      vendor: input.app.vendor,
    },
    update: {
      category: input.app.category,
      homepageUrl: input.app.homepageUrl ?? null,
      lastSeenAt: new Date(),
      name: input.app.name,
      rawMetadata: json({
        ...input.app.rawMetadata,
        aiDetected: input.app.aiDetected,
        aiDetectionSignals: input.app.aiDetectionSignals,
        domain: input.app.domain,
        sourceSystem: input.app.sourceSystem,
      }),
      riskScore: assessment.score,
      vendor: input.app.vendor,
    },
    where: {
      organizationId_connectorAccountId_externalId: {
        connectorAccountId: input.connectorAccountId,
        externalId: input.app.externalId,
        organizationId: input.organizationId,
      },
    },
  });

  await db.appUserGrant.deleteMany({
    where: {
      externalAppId: externalApp.id,
      organizationId: input.organizationId,
    },
  });

  const permissionIds = new Map<string, string>();

  for (const permission of input.app.permissions) {
    const savedPermission = await db.appPermission.upsert({
      create: {
        category: permission.category,
        description: permission.description ?? null,
        displayName: permission.displayName,
        externalAppId: externalApp.id,
        key: permission.key,
        organizationId: input.organizationId,
        rawMetadata: json({
          ...permission.rawMetadata,
          access: permission.access,
          scopes: permission.scopes,
        }),
        scanId: input.scanId,
        sensitivity: permission.sensitivity,
      },
      update: {
        category: permission.category,
        description: permission.description ?? null,
        displayName: permission.displayName,
        rawMetadata: json({
          ...permission.rawMetadata,
          access: permission.access,
          scopes: permission.scopes,
        }),
        scanId: input.scanId,
        sensitivity: permission.sensitivity,
      },
      where: {
        externalAppId_key: {
          externalAppId: externalApp.id,
          key: permission.key,
        },
      },
    });

    permissionIds.set(permission.key, savedPermission.id);
  }

  for (const grant of input.app.userGrants) {
    const linkedPermissionIds = grant.permissionKeys
      .map((permissionKey) => permissionIds.get(permissionKey))
      .filter((permissionId): permissionId is string => Boolean(permissionId));
    const grantPermissionIds = linkedPermissionIds.length > 0 ? linkedPermissionIds : [null];

    for (const appPermissionId of grantPermissionIds) {
      await db.appUserGrant.create({
        data: {
          appPermissionId,
          externalAppId: externalApp.id,
          externalUserId: grant.externalUserId,
          grantType: grant.grantType,
          organizationId: input.organizationId,
          rawMetadata: json({
            ...grant.rawMetadata,
            scopes: grant.scopes,
          }),
          scanId: input.scanId,
          userDisplayName: grant.userDisplayName ?? null,
          userEmail: grant.userEmail ?? null,
        },
      });
    }
  }

  for (const finding of assessment.findings) {
    await db.riskFinding.create({
      data: {
        description: finding.explanation,
        evidence: json(finding.evidence),
        externalAppId: externalApp.id,
        organizationId: input.organizationId,
        remediation: findingRawMetadata(finding),
        scanId: input.scanId,
        severity: riskSeverityMap[finding.severity],
        title: finding.title,
      },
    });
  }

  return {
    findingCount: assessment.findings.length,
    riskScore: assessment.score,
  };
}

async function fetchGoogleWorkspaceInventory(
  connectorAccount: ConnectorAccountRecord,
): Promise<ConnectorInventoryResult> {
  let accessToken: string;

  try {
    accessToken = await googleAccessToken(connectorAccount);
  } catch (error) {
    await prisma.connectorAccount.update({
      data: {
        status: ConnectorAccountStatus.REAUTH_REQUIRED,
      },
      where: { id: connectorAccount.id },
    });

    throw error;
  }

  let connector = new GoogleWorkspaceConnector({ accessToken });
  let result = await connector.fetchInventory({
    connectorAccountId: connectorAccount.id,
    organizationId: connectorAccount.organizationId,
  });

  if (!result.ok && result.error.code === "GOOGLE_AUTH_EXPIRED") {
    accessToken = await refreshGoogleAccessToken(connectorAccount);
    connector = new GoogleWorkspaceConnector({ accessToken });
    result = await connector.fetchInventory({
      connectorAccountId: connectorAccount.id,
      organizationId: connectorAccount.organizationId,
    });
  }

  if (result.ok && connectorAccount.status !== ConnectorAccountStatus.CONNECTED) {
    await prisma.connectorAccount.update({
      data: {
        status: ConnectorAccountStatus.CONNECTED,
      },
      where: { id: connectorAccount.id },
    });
  }

  return result;
}

async function fetchConnectorInventory(
  connectorAccount: ConnectorAccountRecord,
): Promise<ConnectorInventoryResult> {
  if (connectorAccount.provider === ConnectorProvider.MOCK) {
    return new MockConnector().fetchInventory({
      connectorAccountId: connectorAccount.id,
      organizationId: connectorAccount.organizationId,
    });
  }

  if (connectorAccount.provider === ConnectorProvider.GOOGLE_WORKSPACE) {
    return fetchGoogleWorkspaceInventory(connectorAccount);
  }

  throw new Error(`Unsupported connector provider: ${connectorAccount.provider}.`);
}

async function updateConnectorStatusForFailure(
  connectorAccount: ConnectorAccountRecord,
  result: ConnectorInventoryResult,
) {
  if (result.ok) {
    return;
  }

  const status =
    result.error.code === "GOOGLE_AUTH_EXPIRED"
      ? ConnectorAccountStatus.REAUTH_REQUIRED
      : ConnectorAccountStatus.ERROR;

  await prisma.connectorAccount.update({
    data: {
      status,
    },
    where: {
      id: connectorAccount.id,
    },
  });
}

export async function processScanJob(job: Job<ScanJobData>) {
  const connectorAccount = await prisma.connectorAccount.findFirst({
    where: {
      id: job.data.connectorAccountId,
      organizationId: job.data.organizationId,
    },
  });

  if (!connectorAccount) {
    throw new Error("Connector account was not found for this organization.");
  }

  const scan = await prepareScan(job.data);

  try {
    const result = await fetchConnectorInventory(connectorAccount);

    if (!result.ok) {
      await updateConnectorStatusForFailure(connectorAccount, result);
      throw new Error(result.error.message);
    }

    const summary = await prisma.$transaction(async (tx) => {
      await tx.riskFinding.deleteMany({
        where: {
          organizationId: connectorAccount.organizationId,
          scanId: scan.id,
        },
      });

      const appSummaries = [];

      for (const app of result.data.apps) {
        appSummaries.push(
          await saveAppInventory(tx, {
            app,
            connectorAccountId: connectorAccount.id,
            organizationId: connectorAccount.organizationId,
            scanId: scan.id,
          }),
        );
      }

      const findingCount = appSummaries.reduce(
        (count, appSummary) => count + appSummary.findingCount,
        0,
      );
      const maxRiskScore = appSummaries.reduce(
        (score, appSummary) => Math.max(score, appSummary.riskScore),
        0,
      );

      await tx.scan.update({
        data: {
          completedAt: new Date(),
          rawMetadata: json({
            appCount: result.data.apps.length,
            connector: result.rawMetadata,
            eventCount: result.events.length,
            findingCount,
            maxRiskScore,
            sourceSystem: result.sourceSystem,
          }),
          status: ScanStatus.COMPLETED,
        },
        where: { id: scan.id },
      });

      await createAuditEvent(tx, {
        action: "scan.completed",
        entityId: scan.id,
        entityType: "Scan",
        metadata: json({
          appCount: result.data.apps.length,
          connectorAccountId: connectorAccount.id,
          findingCount,
          maxRiskScore,
        }),
        organizationId: connectorAccount.organizationId,
        ...(job.data.enqueuedByUserId ? { userId: job.data.enqueuedByUserId } : {}),
      });

      return {
        appCount: result.data.apps.length,
        findingCount,
        maxRiskScore,
      };
    });

    return {
      scanId: scan.id,
      ...summary,
    };
  } catch (error) {
    await prisma.scan.update({
      data: {
        completedAt: new Date(),
        errorMessage: errorMessage(error),
        status: ScanStatus.FAILED,
      },
      where: { id: scan.id },
    });

    await createAuditEvent(prisma, {
      action: "scan.failed",
      entityId: scan.id,
      entityType: "Scan",
      metadata: {
        connectorAccountId: connectorAccount.id,
        errorMessage: errorMessage(error),
      },
      organizationId: connectorAccount.organizationId,
      ...(job.data.enqueuedByUserId ? { userId: job.data.enqueuedByUserId } : {}),
    });

    throw error;
  }
}
