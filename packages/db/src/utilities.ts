import {
  AgentPassportStatus,
  Prisma,
  type PrismaClient,
  RiskFindingStatus,
  RiskSeverity,
  ScanStatus,
} from "@prisma/client";

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface RiskFindingFilters {
  externalAppId?: string;
  organizationId: string;
  scanId?: string;
  severity?: RiskSeverity;
  status?: RiskFindingStatus;
}

export type SeverityCounts = Record<RiskSeverity, number>;

export interface AuditEventInput {
  action: string;
  entityId?: string;
  entityType: string;
  ipAddress?: string;
  metadata?: Prisma.InputJsonValue;
  organizationId: string;
  userAgent?: string;
  userId?: string;
}

export type OrganizationInventory = Prisma.ExternalAppGetPayload<{
  include: {
    passport: true;
    permissions: true;
    riskFindings: true;
    userGrants: true;
  };
}>;

const severityOrder: RiskSeverity[] = [
  RiskSeverity.LOW,
  RiskSeverity.MEDIUM,
  RiskSeverity.HIGH,
  RiskSeverity.CRITICAL,
];

export function buildRiskFindingWhere(filters: RiskFindingFilters): Prisma.RiskFindingWhereInput {
  return {
    organizationId: filters.organizationId,
    ...(filters.scanId ? { scanId: filters.scanId } : {}),
    ...(filters.externalAppId ? { externalAppId: filters.externalAppId } : {}),
    ...(filters.severity ? { severity: filters.severity } : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };
}

export function summarizeSeverityCounts(
  findings: Array<{ severity: RiskSeverity }>,
): SeverityCounts {
  return findings.reduce<SeverityCounts>(
    (counts, finding) => ({
      ...counts,
      [finding.severity]: counts[finding.severity] + 1,
    }),
    Object.fromEntries(severityOrder.map((severity) => [severity, 0])) as SeverityCounts,
  );
}

export async function getOrganizationInventory(
  db: DbClient,
  organizationId: string,
): Promise<OrganizationInventory[]> {
  return db.externalApp.findMany({
    where: { organizationId },
    include: {
      passport: true,
      permissions: true,
      riskFindings: true,
      userGrants: true,
    },
    orderBy: [{ riskScore: "desc" }, { name: "asc" }],
  });
}

export async function getLatestScanForOrganization(db: DbClient, organizationId: string) {
  return db.scan.findFirst({
    where: {
      organizationId,
      status: {
        in: [ScanStatus.COMPLETED, ScanStatus.FAILED, ScanStatus.RUNNING],
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listRiskFindings(db: DbClient, filters: RiskFindingFilters) {
  return db.riskFinding.findMany({
    where: buildRiskFindingWhere(filters),
    orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
  });
}

export async function upsertAgentPassport(
  db: DbClient,
  input: {
    businessPurpose?: string;
    dataAccessLevel?: string;
    externalAppId: string;
    organizationId: string;
    owner?: string;
    reviewNotes?: string;
    status?: AgentPassportStatus;
  },
) {
  const update: Prisma.AgentPassportUncheckedUpdateInput = {};

  if (input.businessPurpose !== undefined) {
    update.businessPurpose = input.businessPurpose;
  }

  if (input.dataAccessLevel !== undefined) {
    update.dataAccessLevel = input.dataAccessLevel;
  }

  if (input.owner !== undefined) {
    update.owner = input.owner;
  }

  if (input.reviewNotes !== undefined) {
    update.reviewNotes = input.reviewNotes;
  }

  if (input.status !== undefined) {
    update.status = input.status;
  }

  return db.agentPassport.upsert({
    where: { externalAppId: input.externalAppId },
    update,
    create: {
      businessPurpose: input.businessPurpose ?? null,
      dataAccessLevel: input.dataAccessLevel ?? null,
      externalAppId: input.externalAppId,
      organizationId: input.organizationId,
      owner: input.owner ?? null,
      reviewNotes: input.reviewNotes ?? null,
      status: input.status ?? AgentPassportStatus.NEEDS_REVIEW,
    },
  });
}

export async function createAuditEvent(db: DbClient, input: AuditEventInput) {
  return db.auditEvent.create({
    data: {
      action: input.action,
      entityId: input.entityId ?? null,
      entityType: input.entityType,
      ipAddress: input.ipAddress ?? null,
      metadata: input.metadata ?? {},
      organizationId: input.organizationId,
      userAgent: input.userAgent ?? null,
      userId: input.userId ?? null,
    },
  });
}
