import { MockConnector, type NormalizedExternalApp } from "@ai-passport/connectors";
import {
  assessAppRisk,
  type RiskFinding as CoreRiskFinding,
  type RiskSeverity as CoreRiskSeverity,
  type ScanJobData,
} from "@ai-passport/core";
import {
  ConnectorProvider,
  createAuditEvent,
  Prisma,
  prisma,
  RiskSeverity,
  ScanStatus,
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

  if (connectorAccount.provider !== ConnectorProvider.MOCK) {
    throw new Error(`Unsupported connector provider: ${connectorAccount.provider}.`);
  }

  const scan = await prepareScan(job.data);

  try {
    const connector = new MockConnector();
    const result = await connector.fetchInventory({
      connectorAccountId: connectorAccount.id,
      organizationId: connectorAccount.organizationId,
    });

    if (!result.ok) {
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
