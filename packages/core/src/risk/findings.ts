import { generateRecommendedAction } from "./actions.js";
import { detectAiTool } from "./detection.js";
import { mapPermissionCategories } from "./permissions.js";
import { createRiskSignal, uniqueSignals } from "./signals.js";
import { mapFindingSeverity } from "./severity.js";
import type {
  JsonRecord,
  RiskEvaluatedApp,
  RiskEvaluationContext,
  RiskFinding,
  RiskFindingType,
  RiskPermission,
  RiskSignal,
  RiskUserGrant,
} from "./types.js";

const defaultReviewStaleAfterDays = 180;
const millisecondsPerDay = 24 * 60 * 60 * 1000;

interface FindingDefinition {
  explanation: string;
  title: string;
}

const findingDefinitions: Record<RiskFindingType, FindingDefinition> = {
  ADMIN_WIDE_CONSENT: {
    explanation:
      "The app appears to have tenant-wide or administrator consent, which can expose data beyond a single user.",
    title: "Admin-wide consent detected",
  },
  AI_TOOL_DETECTED: {
    explanation:
      "The app matches known AI vendor, product, domain, category, or connector detection signals.",
    title: "AI tool detected",
  },
  BROAD_READ_ACCESS: {
    explanation:
      "The app can read broad or sensitive data sets, increasing the impact of misuse or compromise.",
    title: "Broad read access",
  },
  NO_OWNER: {
    explanation:
      "No accountable owner is recorded, making review, renewal, and incident response harder.",
    title: "No owner assigned",
  },
  OFFLINE_ACCESS: {
    explanation:
      "The app can retain access when users are offline, commonly through refresh tokens or equivalent grants.",
    title: "Offline access",
  },
  SENSITIVE_SYSTEM_ACCESS: {
    explanation:
      "The app reaches sensitive systems such as code, documents, CRM, browser data, or Microsoft 365 data.",
    title: "Sensitive system access",
  },
  SERVICE_PRINCIPAL_ACCESS: {
    explanation:
      "The app is granted through a service account or service principal, which can persist outside an individual user's lifecycle.",
    title: "Service principal access",
  },
  STALE_REVIEW: {
    explanation: "The app has not been reviewed within the expected review window.",
    title: "Stale review",
  },
  UNKNOWN_VENDOR: {
    explanation:
      "The app vendor is unknown or unverified, reducing confidence in publisher trust and supportability.",
    title: "Unknown vendor",
  },
  WRITE_OR_SEND_ACCESS: {
    explanation:
      "The app can write, send, update, delete, or otherwise mutate data in connected systems.",
    title: "Write or send access",
  },
};

function getAppOwner(app: RiskEvaluatedApp, context: RiskEvaluationContext): string | null {
  if (context.owner && context.owner.trim().length > 0) {
    return context.owner;
  }

  const rawOwner = app.rawMetadata?.owner ?? app.rawMetadata?.businessOwner;
  return typeof rawOwner === "string" && rawOwner.trim().length > 0 ? rawOwner : null;
}

function getLastReviewedAt(app: RiskEvaluatedApp, context: RiskEvaluationContext): Date | null {
  const reviewValue =
    context.lastReviewedAt ?? app.rawMetadata?.lastReviewedAt ?? app.rawMetadata?.reviewedAt;

  if (reviewValue instanceof Date) {
    return Number.isNaN(reviewValue.getTime()) ? null : reviewValue;
  }

  if (typeof reviewValue === "string" && reviewValue.trim().length > 0) {
    const parsed = new Date(reviewValue);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

function getNow(context: RiskEvaluationContext): Date {
  if (context.now instanceof Date) {
    return context.now;
  }

  if (typeof context.now === "string") {
    const parsed = new Date(context.now);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return new Date();
}

function isReviewStale(app: RiskEvaluatedApp, context: RiskEvaluationContext): boolean {
  const lastReviewedAt = getLastReviewedAt(app, context);

  if (!lastReviewedAt) {
    return false;
  }

  const staleAfterDays = context.reviewStaleAfterDays ?? defaultReviewStaleAfterDays;
  const ageDays = (getNow(context).getTime() - lastReviewedAt.getTime()) / millisecondsPerDay;
  return ageDays > staleAfterDays;
}

function isUnknownVendor(app: RiskEvaluatedApp): boolean {
  const vendor = app.vendor?.trim().toLowerCase() ?? "";
  const publisher = app.rawMetadata?.publisher;
  const publisherVerification = app.rawMetadata?.publisherVerification;

  return (
    vendor.length === 0 ||
    vendor === "unknown" ||
    vendor === "unverified" ||
    publisher === "Unverified publisher" ||
    publisherVerification === "unverified"
  );
}

function hasAdminWideConsent(app: RiskEvaluatedApp, context: RiskEvaluationContext): boolean {
  if (context.adminWideConsent || app.rawMetadata?.adminConsent === true) {
    return true;
  }

  return (
    app.permissions?.some((permission) =>
      mapPermissionCategories(permission).includes("ADMIN_WIDE_CONSENT"),
    ) ?? false
  );
}

function findPermissionsByCategory(
  permissions: readonly RiskPermission[],
  category: ReturnType<typeof mapPermissionCategories>[number],
): RiskPermission[] {
  return permissions.filter((permission) => mapPermissionCategories(permission).includes(category));
}

function findServicePrincipalGrants(grants: readonly RiskUserGrant[]): RiskUserGrant[] {
  return grants.filter((grant) => {
    const grantType = grant.grantType?.toUpperCase() ?? "";
    const externalUserId = grant.externalUserId.toLowerCase();
    const displayName = grant.userDisplayName?.toLowerCase() ?? "";

    return (
      grantType === "SERVICE_ACCOUNT" ||
      grantType === "SERVICE_PRINCIPAL" ||
      externalUserId.startsWith("svc_") ||
      displayName.includes("service principal")
    );
  });
}

function permissionEvidence(permissions: readonly RiskPermission[]): JsonRecord {
  return {
    permissionKeys: permissions.map((permission) => permission.key),
    scopes: permissions.flatMap((permission) => [...(permission.scopes ?? [])]),
  };
}

function createFinding(
  type: RiskFindingType,
  app: RiskEvaluatedApp,
  evidence: JsonRecord,
  riskSignals: readonly RiskSignal[],
): RiskFinding {
  const definition = findingDefinitions[type];

  return {
    evidence,
    explanation: definition.explanation,
    recommendedAction: generateRecommendedAction(type, app),
    riskSignals: uniqueSignals(riskSignals),
    severity: mapFindingSeverity(type),
    title: definition.title,
    type,
  };
}

export function generateFindings(
  app: RiskEvaluatedApp,
  context: RiskEvaluationContext = {},
): RiskFinding[] {
  const findings: RiskFinding[] = [];
  const permissions = app.permissions ?? [];
  const grants = app.userGrants ?? [];
  const aiSignals = detectAiTool(app);

  if (aiSignals.length > 0) {
    findings.push(
      createFinding(
        "AI_TOOL_DETECTED",
        app,
        {
          detectionSignals: aiSignals.map((signal) => signal.value ?? signal.key),
          domain: app.domain ?? null,
          vendor: app.vendor ?? null,
        },
        aiSignals,
      ),
    );
  }

  const broadReadPermissions = findPermissionsByCategory(permissions, "BROAD_READ_ACCESS");
  if (broadReadPermissions.length > 0) {
    findings.push(
      createFinding("BROAD_READ_ACCESS", app, permissionEvidence(broadReadPermissions), [
        createRiskSignal(
          "permission.broad_read",
          "Broad read permissions",
          broadReadPermissions.map((permission) => permission.key),
        ),
      ]),
    );
  }

  const writePermissions = findPermissionsByCategory(permissions, "WRITE_OR_SEND_ACCESS");
  if (writePermissions.length > 0) {
    findings.push(
      createFinding("WRITE_OR_SEND_ACCESS", app, permissionEvidence(writePermissions), [
        createRiskSignal(
          "permission.write_or_send",
          "Write or send permissions",
          writePermissions.map((permission) => permission.key),
        ),
      ]),
    );
  }

  const offlinePermissions = findPermissionsByCategory(permissions, "OFFLINE_ACCESS");
  if (offlinePermissions.length > 0) {
    findings.push(
      createFinding("OFFLINE_ACCESS", app, permissionEvidence(offlinePermissions), [
        createRiskSignal(
          "permission.offline",
          "Offline access permissions",
          offlinePermissions.map((permission) => permission.key),
        ),
      ]),
    );
  }

  if (!getAppOwner(app, context)) {
    findings.push(
      createFinding(
        "NO_OWNER",
        app,
        {
          appName: app.name,
          owner: null,
        },
        [createRiskSignal("governance.no_owner", "No owner is assigned", true)],
      ),
    );
  }

  if (hasAdminWideConsent(app, context)) {
    findings.push(
      createFinding(
        "ADMIN_WIDE_CONSENT",
        app,
        {
          adminWideConsent: true,
          permissionKeys: findPermissionsByCategory(permissions, "ADMIN_WIDE_CONSENT").map(
            (permission) => permission.key,
          ),
        },
        [createRiskSignal("permission.admin_wide", "Admin-wide consent", true)],
      ),
    );
  }

  const sensitivePermissions = findPermissionsByCategory(permissions, "SENSITIVE_SYSTEM_ACCESS");
  if (sensitivePermissions.length > 0) {
    findings.push(
      createFinding("SENSITIVE_SYSTEM_ACCESS", app, permissionEvidence(sensitivePermissions), [
        createRiskSignal(
          "permission.sensitive_system",
          "Sensitive system permissions",
          sensitivePermissions.map((permission) => permission.key),
        ),
      ]),
    );
  }

  const servicePrincipalGrants = findServicePrincipalGrants(grants);
  if (servicePrincipalGrants.length > 0) {
    findings.push(
      createFinding(
        "SERVICE_PRINCIPAL_ACCESS",
        app,
        {
          externalUserIds: servicePrincipalGrants.map((grant) => grant.externalUserId),
          grantTypes: servicePrincipalGrants.map((grant) => grant.grantType ?? "UNKNOWN"),
        },
        [
          createRiskSignal(
            "grant.service_principal",
            "Service principal or service account grant",
            servicePrincipalGrants.map((grant) => grant.externalUserId),
          ),
        ],
      ),
    );
  }

  if (isReviewStale(app, context)) {
    const lastReviewedAt = getLastReviewedAt(app, context);
    findings.push(
      createFinding(
        "STALE_REVIEW",
        app,
        {
          lastReviewedAt: lastReviewedAt ? lastReviewedAt.toISOString() : null,
          reviewStaleAfterDays: context.reviewStaleAfterDays ?? defaultReviewStaleAfterDays,
        },
        [createRiskSignal("governance.stale_review", "Review is stale", true)],
      ),
    );
  }

  if (isUnknownVendor(app)) {
    findings.push(
      createFinding(
        "UNKNOWN_VENDOR",
        app,
        {
          publisher: app.rawMetadata?.publisher ?? null,
          publisherVerification: app.rawMetadata?.publisherVerification ?? null,
          vendor: app.vendor ?? null,
        },
        [createRiskSignal("vendor.unknown", "Unknown or unverified vendor", app.vendor ?? null)],
      ),
    );
  }

  return findings;
}
