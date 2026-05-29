import type { RiskFindingType, RiskSeverity } from "./types.js";

const findingSeverity: Record<RiskFindingType, RiskSeverity> = {
  ADMIN_WIDE_CONSENT: "CRITICAL",
  AI_TOOL_DETECTED: "MEDIUM",
  BROAD_READ_ACCESS: "HIGH",
  NO_OWNER: "MEDIUM",
  OFFLINE_ACCESS: "HIGH",
  SENSITIVE_SYSTEM_ACCESS: "CRITICAL",
  SERVICE_PRINCIPAL_ACCESS: "HIGH",
  STALE_REVIEW: "MEDIUM",
  UNKNOWN_VENDOR: "HIGH",
  WRITE_OR_SEND_ACCESS: "HIGH",
};

export function mapRiskScoreToSeverity(score: number): RiskSeverity {
  const boundedScore = Math.max(0, Math.min(100, Math.round(score)));

  if (boundedScore >= 75) {
    return "CRITICAL";
  }

  if (boundedScore >= 50) {
    return "HIGH";
  }

  if (boundedScore >= 25) {
    return "MEDIUM";
  }

  return "LOW";
}

export function mapFindingSeverity(type: RiskFindingType): RiskSeverity {
  return findingSeverity[type];
}
