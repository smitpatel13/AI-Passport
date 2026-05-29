export { generateRecommendedAction } from "./actions.js";
export { AI_TOOL_DETECTION_LIST, detectAiTool } from "./detection.js";
export { generateFindings } from "./findings.js";
export { mapPermissionCategories, mapPermissionCategory } from "./permissions.js";
export { assessAppRisk, calculateRiskScore, scoreAppRisk } from "./scoring.js";
export { createRiskSignal, uniqueSignals } from "./signals.js";
export { mapFindingSeverity, mapRiskScoreToSeverity } from "./severity.js";
export type {
  JsonPrimitive,
  JsonRecord,
  JsonValue,
  PermissionRiskCategory,
  RiskAssessment,
  RiskEvaluatedApp,
  RiskEvaluationContext,
  RiskFinding,
  RiskFindingType,
  RiskPermission,
  RiskSeverity,
  RiskSignal,
  RiskUserGrant,
} from "./types.js";
