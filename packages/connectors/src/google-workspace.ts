import type {
  Connector,
  ConnectorContext,
  ConnectorError,
  ConnectorInventory,
  ConnectorInventoryResult,
  JsonRecord,
  JsonValue,
  NormalizedConnectorEvent,
  NormalizedExternalApp,
  NormalizedPermission,
  NormalizedUserGrant,
  PermissionAccessType,
  PermissionSensitivity,
} from "./types.js";

export const googleWorkspaceReportsScope =
  "https://www.googleapis.com/auth/admin.reports.audit.readonly";

const reportsBaseUrl = "https://admin.googleapis.com/admin/reports/v1";
const sourceSystem = "google_workspace_oauth_token";
const secretNamePattern = /auth|authorization|credential|id_token|password|refresh|secret|token/i;
const millisecondsPerDay = 24 * 60 * 60 * 1000;

type FetchLike = typeof fetch;

interface GoogleWorkspaceConnectorOptions {
  accessToken: string;
  fetchImpl?: FetchLike;
  maxPages?: number;
  now?: Date;
}

interface GoogleParameterMessage {
  parameter?: GoogleActivityParameter[];
}

interface GoogleActivityParameter {
  boolValue?: boolean;
  intValue?: string;
  messageValue?: GoogleParameterMessage;
  multiIntValue?: string[];
  multiMessageValue?: GoogleParameterMessage[];
  multiValue?: string[];
  name?: string;
  value?: string;
}

interface GoogleActivityEvent {
  name?: string;
  parameters?: GoogleActivityParameter[];
  type?: string;
}

interface GoogleActivity {
  actor?: {
    email?: string;
    profileId?: string;
  };
  etag?: string;
  events?: GoogleActivityEvent[];
  id?: {
    applicationName?: string;
    customerId?: string;
    time?: string;
    uniqueQualifier?: string;
  };
  ipAddress?: string;
  kind?: string;
  ownerDomain?: string;
}

interface GoogleActivitiesResponse {
  items?: GoogleActivity[];
  nextPageToken?: string;
}

interface OAuthEventSnapshot {
  appName: string;
  clientId: string | null;
  clientType: string | null;
  eventId: string;
  eventName: string;
  rawMetadata: JsonRecord;
  scopes: string[];
  timestamp: string;
  userEmail: string | null;
}

interface AppAggregate {
  appName: string;
  category: string;
  clientId: string | null;
  clientTypes: Set<string>;
  domain: string;
  eventNames: Set<string>;
  events: OAuthEventSnapshot[];
  firstSeenAt: string;
  lastSeenAt: string;
  permissionScopes: Set<string>;
  vendor: string;
}

function nowIso(optionsNow?: Date): string {
  return (optionsNow ?? new Date()).toISOString();
}

function safeJsonValue(value: unknown): JsonValue | undefined {
  if (value === null || typeof value === "string" || typeof value === "number") {
    return value;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => safeJsonValue(item))
      .filter((item): item is JsonValue => item !== undefined);
  }

  if (typeof value === "object" && value) {
    const maybeNamedParameter = value as {
      boolValue?: unknown;
      intValue?: unknown;
      messageValue?: unknown;
      multiIntValue?: unknown;
      multiMessageValue?: unknown;
      multiValue?: unknown;
      name?: unknown;
      value?: unknown;
    };
    const hasParameterValue =
      "boolValue" in maybeNamedParameter ||
      "intValue" in maybeNamedParameter ||
      "messageValue" in maybeNamedParameter ||
      "multiIntValue" in maybeNamedParameter ||
      "multiMessageValue" in maybeNamedParameter ||
      "multiValue" in maybeNamedParameter ||
      "value" in maybeNamedParameter;

    if (
      hasParameterValue &&
      typeof maybeNamedParameter.name === "string" &&
      secretNamePattern.test(maybeNamedParameter.name)
    ) {
      return undefined;
    }

    return sanitizeRawMetadata(value as Record<string, unknown>);
  }

  return undefined;
}

export function sanitizeRawMetadata(input: Record<string, unknown>): JsonRecord {
  return Object.fromEntries(
    Object.entries(input)
      .filter(([key]) => !secretNamePattern.test(key))
      .map(([key, value]) => [key, safeJsonValue(value)])
      .filter((entry): entry is [string, JsonValue] => entry[1] !== undefined),
  );
}

function failure(
  error: ConnectorError,
  scannedAt: string,
  rawMetadata: JsonRecord = {},
): ConnectorInventoryResult {
  return {
    connectorId: "google_workspace",
    error,
    events: [],
    ok: false,
    rawMetadata,
    scannedAt,
    sourceSystem,
  };
}

function parameterValue(parameter: GoogleActivityParameter): JsonValue | undefined {
  if (parameter.value !== undefined) {
    return parameter.value;
  }

  if (parameter.multiValue !== undefined) {
    return parameter.multiValue;
  }

  if (parameter.intValue !== undefined) {
    return parameter.intValue;
  }

  if (parameter.multiIntValue !== undefined) {
    return parameter.multiIntValue;
  }

  if (parameter.boolValue !== undefined) {
    return parameter.boolValue;
  }

  if (parameter.messageValue !== undefined) {
    return sanitizeRawMetadata(parameter.messageValue as Record<string, unknown>);
  }

  if (parameter.multiMessageValue !== undefined) {
    return parameter.multiMessageValue.map((message) =>
      sanitizeRawMetadata(message as Record<string, unknown>),
    );
  }

  return undefined;
}

function parametersToRecord(parameters: GoogleActivityParameter[] = []): JsonRecord {
  const record: JsonRecord = {};

  for (const parameter of parameters) {
    if (!parameter.name || secretNamePattern.test(parameter.name)) {
      continue;
    }

    const value = parameterValue(parameter);

    if (value !== undefined) {
      record[parameter.name] = value;
    }
  }

  return record;
}

function getString(record: JsonRecord, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  return null;
}

function splitScopes(value: JsonValue | undefined): string[] {
  if (typeof value === "string") {
    return value
      .split(/[\s,]+/)
      .map((scope) => scope.trim())
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value
      .flatMap((item) => splitScopes(item))
      .map((scope) => scope.trim())
      .filter(Boolean);
  }

  return [];
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return slug || "unknown";
}

function inferVendor(appName: string): string {
  const normalized = appName.toLowerCase();
  const matches: Array<[string, string]> = [
    ["chatgpt", "OpenAI"],
    ["openai", "OpenAI"],
    ["claude", "Anthropic"],
    ["anthropic", "Anthropic"],
    ["zapier", "Zapier"],
    ["copilot", "GitHub"],
    ["github", "GitHub"],
    ["microsoft", "Microsoft"],
    ["gemini", "Google"],
    ["notion", "Notion"],
    ["perplexity", "Perplexity"],
  ];

  return matches.find(([term]) => normalized.includes(term))?.[1] ?? "Unknown";
}

function inferDomain(appName: string, vendor: string): string {
  const normalized = appName.toLowerCase();

  if (normalized.includes("chatgpt") || vendor === "OpenAI") {
    return "chatgpt.com";
  }

  if (normalized.includes("claude") || vendor === "Anthropic") {
    return "claude.ai";
  }

  if (vendor === "Zapier") {
    return "zapier.com";
  }

  if (vendor === "GitHub") {
    return "github.com";
  }

  if (vendor === "Microsoft") {
    return "microsoft.com";
  }

  if (vendor === "Google") {
    return "google.com";
  }

  return "unknown";
}

function inferCategory(appName: string, vendor: string): string {
  const normalized = appName.toLowerCase();

  if (
    normalized.includes("chatgpt") ||
    normalized.includes("claude") ||
    normalized.includes("gemini")
  ) {
    return "AI Assistant";
  }

  if (normalized.includes("copilot")) {
    return vendor === "GitHub" ? "Developer AI" : "Productivity AI";
  }

  if (normalized.includes("ai")) {
    return "AI Application";
  }

  return "Google Workspace OAuth App";
}

function isAiDetected(appName: string, vendor: string): boolean {
  const normalized = `${appName} ${vendor}`.toLowerCase();

  return ["ai", "anthropic", "chatgpt", "claude", "copilot", "gemini", "openai", "perplexity"].some(
    (term) => normalized.includes(term),
  );
}

function aiDetectionSignals(appName: string, vendor: string): string[] {
  if (!isAiDetected(appName, vendor)) {
    return [];
  }

  const normalized = `${appName} ${vendor}`.toLowerCase();
  const signals = ["google_oauth_token_activity"];

  if (normalized.includes("chatgpt") || normalized.includes("openai")) {
    signals.push("known_ai_vendor:openai");
  }

  if (normalized.includes("claude") || normalized.includes("anthropic")) {
    signals.push("known_ai_vendor:anthropic");
  }

  if (normalized.includes("copilot")) {
    signals.push("known_ai_product:copilot");
  }

  if (/\bai\b/.test(normalized)) {
    signals.push("app_name_contains:ai");
  }

  return [...new Set(signals)];
}

function inferPermissionAccess(scope: string): PermissionAccessType[] {
  const normalized = scope.toLowerCase();
  const access = new Set<PermissionAccessType>();

  if (normalized.includes("offline_access")) {
    access.add("OFFLINE");
  }

  if (
    normalized.includes("admin") ||
    normalized.includes("directory") ||
    normalized.includes("cloud-platform")
  ) {
    access.add("ADMIN");
  }

  if (/write|modify|create|delete|send|manage|full|all\b/.test(normalized)) {
    access.add("WRITE");
  }

  if (
    normalized.includes("read") ||
    normalized.includes("readonly") ||
    normalized.includes("metadata") ||
    normalized.includes("profile") ||
    normalized.includes("email")
  ) {
    access.add("READ");
  }

  if (access.size === 0) {
    access.add("READ");
  }

  return [...access];
}

function inferPermissionCategory(scope: string): string {
  const normalized = scope.toLowerCase();

  if (normalized.includes("drive") || normalized.includes("file")) {
    return "Files";
  }

  if (normalized.includes("gmail") || normalized.includes("mail")) {
    return "Email";
  }

  if (normalized.includes("calendar")) {
    return "Calendar";
  }

  if (normalized.includes("docs") || normalized.includes("document")) {
    return "Documents";
  }

  if (normalized.includes("admin") || normalized.includes("directory")) {
    return "Admin";
  }

  if (normalized.includes("profile") || normalized.includes("email")) {
    return "Identity";
  }

  return "OAuth";
}

function inferPermissionSensitivity(
  scope: string,
  access: PermissionAccessType[],
): PermissionSensitivity {
  const normalized = scope.toLowerCase();

  if (
    access.includes("ADMIN") ||
    normalized.includes("mail") ||
    normalized.includes("gmail") ||
    normalized.includes("drive") ||
    normalized.includes("file") ||
    normalized.includes("cloud-platform")
  ) {
    return "CRITICAL";
  }

  if (access.includes("WRITE") || normalized.includes("calendar") || normalized.includes("docs")) {
    return "HIGH";
  }

  if (access.includes("OFFLINE")) {
    return "HIGH";
  }

  return "LOW";
}

function displayScope(scope: string): string {
  if (scope.startsWith("https://www.googleapis.com/auth/")) {
    return scope.replace("https://www.googleapis.com/auth/", "Google ");
  }

  return scope;
}

function permissionFromScope(scope: string, eventNames: Set<string>): NormalizedPermission {
  const access = inferPermissionAccess(scope);

  return {
    access,
    category: inferPermissionCategory(scope),
    description: `OAuth scope observed in Google Workspace token activity: ${scope}`,
    displayName: displayScope(scope),
    key: `google.oauth.${slugify(scope)}`,
    rawMetadata: {
      eventNames: [...eventNames].sort(),
      source: "google_admin_reports_token_activity",
    },
    scopes: [scope],
    sensitivity: inferPermissionSensitivity(scope, access),
  };
}

function eventExternalId(
  activity: GoogleActivity,
  event: GoogleActivityEvent,
  index: number,
): string {
  return [
    activity.id?.applicationName ?? "token",
    activity.id?.time ?? "unknown_time",
    activity.id?.uniqueQualifier ?? index.toString(),
    event.name ?? "event",
  ]
    .map(slugify)
    .join("_");
}

function eventTimestamp(activity: GoogleActivity): string {
  const timestamp = activity.id?.time;

  return timestamp && !Number.isNaN(new Date(timestamp).getTime())
    ? new Date(timestamp).toISOString()
    : new Date(0).toISOString();
}

function normalizeActivityEvents(activity: GoogleActivity): OAuthEventSnapshot[] {
  return (activity.events ?? []).map((event, index) => {
    const parameterRecord = parametersToRecord(event.parameters);
    const appName =
      getString(parameterRecord, ["app_name", "app name", "appName", "application_name"]) ??
      "Unknown Google OAuth app";
    const clientId = getString(parameterRecord, ["client_id", "client id", "clientId"]);
    const clientType = getString(parameterRecord, ["client_type", "client type", "clientType"]);
    const userEmail =
      activity.actor?.email ??
      getString(parameterRecord, ["requester_email", "requester email", "user_email"]);
    const timestamp = eventTimestamp(activity);
    const scopes = [
      ...new Set([
        ...splitScopes(parameterRecord.scope),
        ...splitScopes(parameterRecord.scope_data),
        ...splitScopes(parameterRecord["scope data"]),
      ]),
    ];

    return {
      appName,
      clientId,
      clientType,
      eventId: eventExternalId(activity, event, index),
      eventName: event.name ?? "unknown",
      rawMetadata: sanitizeRawMetadata({
        activityId: activity.id,
        event,
        parameters: parameterRecord,
      }),
      scopes,
      timestamp,
      userEmail: userEmail ?? null,
    };
  });
}

function aggregateEvents(events: OAuthEventSnapshot[]): AppAggregate[] {
  const aggregates = new Map<string, AppAggregate>();

  for (const event of events) {
    const key = event.clientId ?? slugify(event.appName);
    const existing = aggregates.get(key);

    if (existing) {
      existing.events.push(event);
      existing.eventNames.add(event.eventName);
      event.scopes.forEach((scope) => existing.permissionScopes.add(scope));

      if (event.clientType) {
        existing.clientTypes.add(event.clientType);
      }

      if (event.timestamp < existing.firstSeenAt) {
        existing.firstSeenAt = event.timestamp;
      }

      if (event.timestamp > existing.lastSeenAt) {
        existing.lastSeenAt = event.timestamp;
      }

      continue;
    }

    const vendor = inferVendor(event.appName);

    aggregates.set(key, {
      appName: event.appName,
      category: inferCategory(event.appName, vendor),
      clientId: event.clientId,
      clientTypes: new Set(event.clientType ? [event.clientType] : []),
      domain: inferDomain(event.appName, vendor),
      eventNames: new Set([event.eventName]),
      events: [event],
      firstSeenAt: event.timestamp,
      lastSeenAt: event.timestamp,
      permissionScopes: new Set(event.scopes),
      vendor,
    });
  }

  return [...aggregates.values()];
}

function grantFromEvent(event: OAuthEventSnapshot): NormalizedUserGrant {
  return {
    externalUserId: event.userEmail ?? `google_oauth_event_${event.eventId}`,
    grantType: "OAUTH_CONSENT",
    lastUsedAt: event.timestamp,
    permissionKeys: event.scopes.map((scope) => `google.oauth.${slugify(scope)}`),
    rawMetadata: {
      clientId: event.clientId ?? null,
      eventName: event.eventName,
      googleReportEvent: event.rawMetadata,
      revokedAt: event.eventName === "revoke" ? event.timestamp : null,
      source: "google_admin_reports_token_activity",
    },
    scopes: event.scopes,
    ...(event.userEmail ? { userEmail: event.userEmail } : {}),
  };
}

function appFromAggregate(aggregate: AppAggregate): NormalizedExternalApp {
  const aiDetected = isAiDetected(aggregate.appName, aggregate.vendor);
  const scopes = [...aggregate.permissionScopes].sort();
  const permissions =
    scopes.length > 0
      ? scopes.map((scope) => permissionFromScope(scope, aggregate.eventNames))
      : [
          permissionFromScope(
            "google.oauth.scope_unavailable",
            new Set([...aggregate.eventNames, "scope_unavailable"]),
          ),
        ];

  return {
    aiDetected,
    aiDetectionSignals: aiDetectionSignals(aggregate.appName, aggregate.vendor),
    category: aggregate.category,
    domain: aggregate.domain,
    externalId: aggregate.clientId ?? `google_oauth_${slugify(aggregate.appName)}`,
    name: aggregate.appName,
    permissions,
    rawMetadata: {
      clientId: aggregate.clientId ?? null,
      clientTypes: [...aggregate.clientTypes].sort(),
      eventCount: aggregate.events.length,
      eventNames: [...aggregate.eventNames].sort(),
      firstSeenAt: aggregate.firstSeenAt,
      lastSeenAt: aggregate.lastSeenAt,
      sourceSystem,
    },
    sourceSystem,
    userGrants: aggregate.events.map(grantFromEvent),
    vendor: aggregate.vendor,
  };
}

function connectorEventFromSnapshot(event: OAuthEventSnapshot): NormalizedConnectorEvent {
  const authorizationEvent =
    event.eventName === "authorize"
      ? "AUTHORIZATION_GRANTED"
      : event.eventName === "revoke"
        ? "AUTHORIZATION_REVOKED"
        : "GRANT_DISCOVERED";

  return {
    externalAppId: event.clientId ?? `google_oauth_${slugify(event.appName)}`,
    externalId: event.eventId,
    message: `${event.userEmail ?? "A Google Workspace user"} ${event.eventName} ${event.appName}.`,
    occurredAt: event.timestamp,
    rawMetadata: {
      appName: event.appName,
      clientId: event.clientId ?? null,
      eventName: event.eventName,
      scopes: event.scopes,
    },
    severity: event.eventName === "authorize" ? "LOW" : "INFO",
    type: authorizationEvent,
  };
}

async function parseErrorResponse(response: Response): Promise<JsonRecord> {
  try {
    const parsed = (await response.json()) as unknown;

    if (parsed && typeof parsed === "object") {
      return sanitizeRawMetadata(parsed as Record<string, unknown>);
    }
  } catch (_error) {
    return {};
  }

  return {};
}

function statusError(status: number, rawMetadata: JsonRecord): ConnectorError {
  if (status === 401) {
    return {
      code: "GOOGLE_AUTH_EXPIRED",
      message: "Google Workspace authorization expired or was revoked. Reconnect the connector.",
      rawMetadata,
      retryable: false,
    };
  }

  if (status === 403) {
    return {
      code: "GOOGLE_ADMIN_PERMISSION_MISSING",
      message:
        "Google Workspace Reports API access was denied. Confirm the authorizing account has admin access to audit reports.",
      rawMetadata,
      retryable: false,
    };
  }

  if (status === 429) {
    return {
      code: "GOOGLE_API_QUOTA",
      message: "Google Workspace Reports API quota was exceeded. Retry the scan later.",
      rawMetadata,
      retryable: true,
    };
  }

  return {
    code: status >= 500 ? "GOOGLE_API_UNAVAILABLE" : "GOOGLE_API_ERROR",
    message: `Google Workspace Reports API returned HTTP ${status}.`,
    rawMetadata,
    retryable: status >= 500,
  };
}

export class GoogleWorkspaceConnector implements Connector {
  readonly capabilities = ["inventory", "permissions", "user_grants"] as const;

  readonly displayName = "Google Workspace OAuth Token Audit";

  readonly id = "google_workspace";

  readonly sourceSystem = sourceSystem;

  private readonly accessToken: string;

  private readonly fetchImpl: FetchLike;

  private readonly maxPages: number;

  private readonly now: Date | undefined;

  constructor(options: GoogleWorkspaceConnectorOptions) {
    this.accessToken = options.accessToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.maxPages = options.maxPages ?? 10;
    this.now = options.now;
  }

  async fetchInventory(context: ConnectorContext): Promise<ConnectorInventoryResult> {
    const scannedAt = nowIso(this.now);
    const startTime = new Date(new Date(scannedAt).getTime() - 180 * millisecondsPerDay);
    const allActivities: GoogleActivity[] = [];
    let nextPageToken: string | undefined;

    for (let page = 0; page < this.maxPages; page += 1) {
      const url = new URL(`${reportsBaseUrl}/activity/users/all/applications/token`);
      url.searchParams.set("maxResults", "1000");
      url.searchParams.set("startTime", startTime.toISOString());

      if (nextPageToken) {
        url.searchParams.set("pageToken", nextPageToken);
      }

      const response = await this.fetchImpl(url, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        const rawMetadata = await parseErrorResponse(response);

        return failure(statusError(response.status, rawMetadata), scannedAt, rawMetadata);
      }

      const parsed = (await response.json()) as GoogleActivitiesResponse;
      allActivities.push(...(parsed.items ?? []));
      nextPageToken = parsed.nextPageToken;

      if (!nextPageToken) {
        break;
      }
    }

    const oauthEvents = allActivities.flatMap(normalizeActivityEvents);
    const apps = aggregateEvents(oauthEvents).map(appFromAggregate);
    const events = [
      ...oauthEvents.map(connectorEventFromSnapshot),
      {
        externalId: `google_workspace_scan_${slugify(scannedAt)}`,
        message: `Google Workspace token activity scan completed for ${context.organizationId}.`,
        occurredAt: scannedAt,
        rawMetadata: {
          activityCount: allActivities.length,
          appCount: apps.length,
          connectorAccountId: context.connectorAccountId,
          eventCount: oauthEvents.length,
        },
        severity: "INFO",
        type: "SCAN_COMPLETED",
      } satisfies NormalizedConnectorEvent,
    ];
    const data: ConnectorInventory = {
      apps,
      rawMetadata: {
        activityCount: allActivities.length,
        applicationName: "token",
        eventCount: oauthEvents.length,
        maxLookbackDays: 180,
      },
    };

    return {
      connectorId: this.id,
      data,
      events,
      ok: true,
      rawMetadata: {
        activityCount: allActivities.length,
        connectorAccountId: context.connectorAccountId,
        organizationId: context.organizationId,
      },
      scannedAt,
      sourceSystem: this.sourceSystem,
      warnings:
        apps.length === 0
          ? ["Google Workspace returned no OAuth token activity for the selected window."]
          : [],
    };
  }
}
