export type JsonPrimitive = boolean | null | number | string;

export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type JsonRecord = Record<string, JsonValue>;

export type ConnectorCapability = "inventory" | "permissions" | "user_grants";

export interface ConnectorContext {
  connectorAccountId: string;
  organizationId: string;
  requestedAt?: Date;
}

export interface ConnectorError {
  code: string;
  message: string;
  retryable: boolean;
  rawMetadata?: JsonRecord;
}

export interface ConnectorSuccess<TData> {
  connectorId: string;
  data: TData;
  events: NormalizedConnectorEvent[];
  ok: true;
  rawMetadata: JsonRecord;
  scannedAt: string;
  sourceSystem: string;
  warnings: string[];
}

export interface ConnectorFailure {
  connectorId: string;
  error: ConnectorError;
  events: NormalizedConnectorEvent[];
  ok: false;
  rawMetadata: JsonRecord;
  scannedAt: string;
  sourceSystem: string;
}

export type ConnectorResult<TData> = ConnectorFailure | ConnectorSuccess<TData>;

export type ConnectorInventoryResult = ConnectorResult<ConnectorInventory>;

export interface ConnectorInventory {
  apps: NormalizedExternalApp[];
  rawMetadata: JsonRecord;
}

export type PermissionAccessType = "ADMIN" | "EXECUTE" | "OFFLINE" | "READ" | "WRITE";

export type PermissionSensitivity = "CRITICAL" | "HIGH" | "LOW" | "MEDIUM";

export interface NormalizedPermission {
  access: PermissionAccessType[];
  category: string;
  description?: string;
  displayName: string;
  key: string;
  rawMetadata: JsonRecord;
  scopes: string[];
  sensitivity: PermissionSensitivity;
}

export type GrantType = "DIRECT" | "GROUP" | "OAUTH_CONSENT" | "SERVICE_ACCOUNT";

export interface NormalizedUserGrant {
  externalUserId: string;
  grantType: GrantType;
  lastUsedAt?: string;
  permissionKeys: string[];
  rawMetadata: JsonRecord;
  scopes: string[];
  userDisplayName?: string;
  userEmail?: string;
}

export interface NormalizedExternalApp {
  aiDetected: boolean;
  aiDetectionSignals: string[];
  category: string;
  domain: string;
  externalId: string;
  homepageUrl?: string;
  name: string;
  permissions: NormalizedPermission[];
  rawMetadata: JsonRecord;
  sourceSystem: string;
  userGrants: NormalizedUserGrant[];
  vendor: string;
}

export type ConnectorEventSeverity = "CRITICAL" | "HIGH" | "INFO" | "LOW" | "MEDIUM";

export type ConnectorEventType =
  | "APP_DISCOVERED"
  | "AUTHORIZATION_GRANTED"
  | "AUTHORIZATION_REVOKED"
  | "GRANT_DISCOVERED"
  | "PERMISSION_DISCOVERED"
  | "SCAN_COMPLETED";

export interface NormalizedConnectorEvent {
  externalAppId?: string;
  externalId: string;
  message: string;
  occurredAt: string;
  rawMetadata: JsonRecord;
  severity: ConnectorEventSeverity;
  type: ConnectorEventType;
}

export interface Connector {
  capabilities: readonly ConnectorCapability[];
  displayName: string;
  id: string;
  sourceSystem: string;
  fetchInventory(context: ConnectorContext): Promise<ConnectorInventoryResult>;
}
