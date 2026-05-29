import type { RiskEvaluatedApp, RiskFindingType } from "./types.js";

export function generateRecommendedAction(type: RiskFindingType, app?: RiskEvaluatedApp): string {
  const appName = app?.name ?? "this app";

  switch (type) {
    case "ADMIN_WIDE_CONSENT":
      return `Review tenant-wide consent for ${appName}, restrict consent to required groups, and require admin approval for future scope changes.`;
    case "AI_TOOL_DETECTED":
      return `Confirm the business purpose, data handling expectations, and approved owner for ${appName}.`;
    case "BROAD_READ_ACCESS":
      return `Reduce read scopes for ${appName} to the minimum resources needed and prefer user-selected or folder-scoped access.`;
    case "NO_OWNER":
      return `Assign an accountable business owner for ${appName} before approving continued use.`;
    case "OFFLINE_ACCESS":
      return `Validate that offline access is necessary for ${appName}; shorten token lifetime or remove refresh-token access where possible.`;
    case "SENSITIVE_SYSTEM_ACCESS":
      return `Require a security review for ${appName}, document accessed systems, and monitor use of sensitive data.`;
    case "SERVICE_PRINCIPAL_ACCESS":
      return `Rotate credentials for ${appName}, document the service principal owner, and limit automation scopes.`;
    case "STALE_REVIEW":
      return `Refresh the risk review for ${appName} and capture the current owner, purpose, and approved scopes.`;
    case "UNKNOWN_VENDOR":
      return `Verify the publisher for ${appName}; block or quarantine the app until ownership and trust are established.`;
    case "WRITE_OR_SEND_ACCESS":
      return `Confirm write/send permissions are required for ${appName}, then remove unused mutation scopes and add change monitoring.`;
  }
}
