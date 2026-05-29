import type { PermissionRiskCategory, RiskPermission } from "./types.js";

const broadReadScopes = [
  "<all_urls>",
  "*",
  "files.read.all",
  "mail.read",
  "calendars.read",
  "user.read.all",
  "directory.read.all",
  "repo",
  "repo:read",
  "contents:read",
  "crm.contacts.read",
  "crm.companies.read",
];

const writeTerms = ["create", "delete", "manage", "modify", "send", "update", "write"];

const sensitiveCategories = [
  "browser",
  "code",
  "crm",
  "documents",
  "files",
  "microsoft 365",
  "oauth",
  "source code",
];

function normalize(value = ""): string {
  return value.trim().toLowerCase();
}

function hasAccess(permission: RiskPermission, expected: string): boolean {
  return (permission.access ?? []).some((access) => normalize(access) === normalize(expected));
}

function searchablePermissionText(permission: RiskPermission): string {
  return [
    permission.key,
    permission.displayName,
    permission.description,
    permission.category,
    ...(permission.scopes ?? []),
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase();
}

function hasBroadReadAccess(permission: RiskPermission): boolean {
  const scopes = permission.scopes ?? [];
  const normalizedScopes = scopes.map(normalize);
  const category = normalize(permission.category);
  const sensitivity = normalize(permission.sensitivity);

  return (
    normalizedScopes.some((scope) =>
      broadReadScopes.some((broadScope) => scope === broadScope || scope.includes(broadScope)),
    ) ||
    normalizedScopes.some((scope) => /\.read\.all$/i.test(scope)) ||
    (hasAccess(permission, "READ") &&
      ["critical", "high"].includes(sensitivity) &&
      scopes.length > 1) ||
    (hasAccess(permission, "READ") &&
      ["browser", "code", "crm", "documents", "files", "microsoft 365"].includes(category))
  );
}

function hasWriteOrSendAccess(permission: RiskPermission): boolean {
  const text = searchablePermissionText(permission);

  return hasAccess(permission, "WRITE") || writeTerms.some((term) => text.includes(term));
}

function hasOfflineAccess(permission: RiskPermission): boolean {
  const text = searchablePermissionText(permission);

  return hasAccess(permission, "OFFLINE") || text.includes("offline_access");
}

function hasAdminWideConsent(permission: RiskPermission): boolean {
  const text = searchablePermissionText(permission);
  const rawMetadata = permission.rawMetadata ?? {};

  return (
    hasAccess(permission, "ADMIN") ||
    text.includes("admin") ||
    rawMetadata.adminConsent === true ||
    rawMetadata.consentType === "AllPrincipals"
  );
}

function hasSensitiveSystemAccess(permission: RiskPermission): boolean {
  const category = normalize(permission.category);
  const sensitivity = normalize(permission.sensitivity);

  return (
    ["critical", "high"].includes(sensitivity) ||
    sensitiveCategories.some((sensitiveCategory) => category.includes(sensitiveCategory))
  );
}

export function mapPermissionCategories(permission: RiskPermission): PermissionRiskCategory[] {
  const categories: PermissionRiskCategory[] = [];

  if (hasBroadReadAccess(permission)) {
    categories.push("BROAD_READ_ACCESS");
  }

  if (hasWriteOrSendAccess(permission)) {
    categories.push("WRITE_OR_SEND_ACCESS");
  }

  if (hasOfflineAccess(permission)) {
    categories.push("OFFLINE_ACCESS");
  }

  if (hasAdminWideConsent(permission)) {
    categories.push("ADMIN_WIDE_CONSENT");
  }

  if (hasSensitiveSystemAccess(permission)) {
    categories.push("SENSITIVE_SYSTEM_ACCESS");
  }

  if (categories.length === 0 && hasAccess(permission, "READ")) {
    categories.push("LOW_RISK_READ");
  }

  return categories;
}

export function mapPermissionCategory(permission: RiskPermission): PermissionRiskCategory {
  const categories = mapPermissionCategories(permission);
  return categories[0] ?? "LOW_RISK_READ";
}
