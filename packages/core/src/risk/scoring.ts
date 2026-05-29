import { generateFindings } from "./findings.js";
import { createRiskSignal, uniqueSignals } from "./signals.js";
import { mapRiskScoreToSeverity } from "./severity.js";
import type {
  RiskAssessment,
  RiskEvaluatedApp,
  RiskEvaluationContext,
  RiskFinding,
  RiskFindingType,
  RiskSignal,
} from "./types.js";

const baseObservedAppScore = 5;

const findingWeights: Record<RiskFindingType, number> = {
  ADMIN_WIDE_CONSENT: 25,
  AI_TOOL_DETECTED: 15,
  BROAD_READ_ACCESS: 20,
  NO_OWNER: 10,
  OFFLINE_ACCESS: 15,
  SENSITIVE_SYSTEM_ACCESS: 20,
  SERVICE_PRINCIPAL_ACCESS: 15,
  STALE_REVIEW: 10,
  UNKNOWN_VENDOR: 15,
  WRITE_OR_SEND_ACCESS: 20,
};

function clampRiskScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function calculateRiskScore(findings: readonly RiskFinding[]): number {
  if (findings.length === 0) {
    return baseObservedAppScore;
  }

  const uniqueFindingTypes = new Set(findings.map((finding) => finding.type));
  const weightedScore = [...uniqueFindingTypes].reduce(
    (score, findingType) => score + findingWeights[findingType],
    0,
  );

  return clampRiskScore(weightedScore);
}

export function scoreAppRisk(app: RiskEvaluatedApp, context: RiskEvaluationContext = {}): number {
  return calculateRiskScore(generateFindings(app, context));
}

function scoreSignal(score: number): RiskSignal {
  return createRiskSignal("risk.score", "Deterministic risk score", score);
}

export function assessAppRisk(
  app: RiskEvaluatedApp,
  context: RiskEvaluationContext = {},
): RiskAssessment {
  const findings = generateFindings(app, context);
  const score = calculateRiskScore(findings);
  const riskSignals = uniqueSignals([
    scoreSignal(score),
    ...findings.flatMap((finding) => finding.riskSignals),
  ]);

  return {
    findings,
    riskSignals,
    score,
    severity: mapRiskScoreToSeverity(score),
  };
}
