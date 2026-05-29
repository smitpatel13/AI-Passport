import { createRiskSignal, uniqueSignals } from "./signals.js";
import type { RiskEvaluatedApp, RiskSignal } from "./types.js";

export interface AiToolDetectionRule {
  domainPatterns: readonly string[];
  id: string;
  namePatterns: readonly string[];
  vendorPatterns: readonly string[];
}

export const AI_TOOL_DETECTION_LIST: readonly AiToolDetectionRule[] = [
  {
    domainPatterns: ["chatgpt.com", "openai.com"],
    id: "openai_chatgpt",
    namePatterns: ["chatgpt", "openai"],
    vendorPatterns: ["openai"],
  },
  {
    domainPatterns: ["claude.ai", "anthropic.com"],
    id: "anthropic_claude",
    namePatterns: ["claude", "anthropic"],
    vendorPatterns: ["anthropic"],
  },
  {
    domainPatterns: ["zapier.com"],
    id: "zapier_ai",
    namePatterns: ["zapier ai", "ai workflow"],
    vendorPatterns: ["zapier"],
  },
  {
    domainPatterns: ["github.com"],
    id: "github_copilot",
    namePatterns: ["github copilot", "copilot"],
    vendorPatterns: ["github"],
  },
  {
    domainPatterns: ["microsoft.com", "office.com"],
    id: "microsoft_copilot",
    namePatterns: ["microsoft 365 copilot", "copilot"],
    vendorPatterns: ["microsoft"],
  },
  {
    domainPatterns: ["gemini.google.com", "bard.google.com"],
    id: "google_gemini",
    namePatterns: ["gemini", "bard"],
    vendorPatterns: ["google"],
  },
  {
    domainPatterns: ["perplexity.ai"],
    id: "perplexity",
    namePatterns: ["perplexity"],
    vendorPatterns: ["perplexity"],
  },
  {
    domainPatterns: ["jasper.ai"],
    id: "jasper",
    namePatterns: ["jasper"],
    vendorPatterns: ["jasper"],
  },
  {
    domainPatterns: ["notion.so"],
    id: "notion_ai",
    namePatterns: ["notion ai"],
    vendorPatterns: ["notion"],
  },
];

const genericAiNameTerms = ["copilot", "assistant", "summarizer"];

function normalize(value = ""): string {
  return value.trim().toLowerCase();
}

function matchesDomain(domain: string, pattern: string): boolean {
  return domain === pattern || domain.endsWith(`.${pattern}`);
}

function includesPattern(value: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => value.includes(normalize(pattern)));
}

export function detectAiTool(app: RiskEvaluatedApp): RiskSignal[] {
  const signals: RiskSignal[] = [];
  const domain = normalize(app.domain);
  const name = normalize(app.name);
  const vendor = normalize(app.vendor);
  const category = normalize(app.category);

  if (app.aiDetected) {
    signals.push(createRiskSignal("ai.flag", "Connector marked this app as AI", true));
  }

  for (const sourceSignal of app.aiDetectionSignals ?? []) {
    signals.push(
      createRiskSignal("ai.connector_signal", "Connector AI detection signal", sourceSignal),
    );
  }

  for (const rule of AI_TOOL_DETECTION_LIST) {
    const matchedDomain = rule.domainPatterns.some((pattern) =>
      matchesDomain(domain, normalize(pattern)),
    );
    const matchedName = includesPattern(name, rule.namePatterns);
    const matchedVendor = includesPattern(vendor, rule.vendorPatterns);

    if (matchedDomain || matchedName || matchedVendor) {
      signals.push(createRiskSignal("ai.known_tool", "Known AI tool match", rule.id));
    }
  }

  if (
    /\bai\b/.test(category) ||
    /\bai\b/.test(name) ||
    genericAiNameTerms.some((term) => name.includes(term))
  ) {
    signals.push(createRiskSignal("ai.generic_keyword", "AI keyword match", app.name));
  }

  return uniqueSignals(signals);
}
