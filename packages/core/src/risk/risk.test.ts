import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_TOOL_DETECTION_LIST,
  assessAppRisk,
  detectAiTool,
  generateFindings,
  generateRecommendedAction,
  mapPermissionCategories,
  mapPermissionCategory,
  mapRiskScoreToSeverity,
  scoreAppRisk,
} from "./index.js";
import type { RiskEvaluatedApp, RiskFinding } from "./index.js";

const recentReviewContext = {
  lastReviewedAt: "2026-05-01T00:00:00.000Z",
  now: "2026-05-24T00:00:00.000Z",
  owner: "Security Team",
};

function findingTypes(findings: readonly RiskFinding[]): string[] {
  return findings.map((finding) => finding.type).sort();
}

function assertFindingShape(finding: RiskFinding): void {
  assert.ok(finding.title);
  assert.ok(finding.severity);
  assert.ok(finding.explanation);
  assert.ok(finding.recommendedAction);
  assert.ok(Object.keys(finding.evidence).length > 0);
  assert.ok(finding.riskSignals.length > 0);
}

test("AI_TOOL_DETECTION_LIST includes the expected Phase 4 AI tools", () => {
  assert.ok(AI_TOOL_DETECTION_LIST.some((rule) => rule.id === "openai_chatgpt"));
  assert.ok(AI_TOOL_DETECTION_LIST.some((rule) => rule.id === "anthropic_claude"));
  assert.ok(AI_TOOL_DETECTION_LIST.some((rule) => rule.id === "github_copilot"));
  assert.ok(AI_TOOL_DETECTION_LIST.some((rule) => rule.id === "microsoft_copilot"));
});

test("detectAiTool finds known products by domain, vendor, and connector flags", () => {
  const signals = detectAiTool({
    aiDetected: true,
    aiDetectionSignals: ["known_ai_vendor:openai"],
    domain: "chatgpt.com",
    name: "ChatGPT Team Connector",
    vendor: "OpenAI",
  });

  assert.ok(signals.some((signal) => signal.key === "ai.flag"));
  assert.ok(signals.some((signal) => signal.value === "openai_chatgpt"));
  assert.ok(signals.some((signal) => signal.value === "known_ai_vendor:openai"));
});

test("permission category mapper classifies broad, write, offline, admin, and low-risk permissions", () => {
  assert.deepEqual(
    mapPermissionCategories({
      access: ["READ"],
      category: "Browser",
      key: "browser.all_urls.read",
      scopes: ["<all_urls>"],
      sensitivity: "CRITICAL",
    }),
    ["BROAD_READ_ACCESS", "SENSITIVE_SYSTEM_ACCESS"],
  );

  assert.ok(
    mapPermissionCategories({
      access: ["WRITE"],
      category: "CRM",
      key: "crm.records.write",
      scopes: ["crm.contacts.write"],
      sensitivity: "CRITICAL",
    }).includes("WRITE_OR_SEND_ACCESS"),
  );

  assert.equal(
    mapPermissionCategory({
      access: ["READ"],
      category: "Calendar",
      key: "calendar.freebusy.read",
      scopes: ["calendar.freebusy.read"],
      sensitivity: "LOW",
    }),
    "LOW_RISK_READ",
  );

  assert.ok(
    mapPermissionCategories({
      access: ["ADMIN"],
      category: "Directory",
      key: "directory.admin",
      rawMetadata: { adminConsent: true },
      scopes: ["Directory.Read.All"],
      sensitivity: "HIGH",
    }).includes("ADMIN_WIDE_CONSENT"),
  );

  assert.ok(
    mapPermissionCategories({
      access: ["OFFLINE"],
      category: "OAuth",
      key: "oauth.offline_access",
      scopes: ["offline_access"],
      sensitivity: "HIGH",
    }).includes("OFFLINE_ACCESS"),
  );
});

test("risk score severity mapper uses the required thresholds", () => {
  assert.equal(mapRiskScoreToSeverity(0), "LOW");
  assert.equal(mapRiskScoreToSeverity(24), "LOW");
  assert.equal(mapRiskScoreToSeverity(25), "MEDIUM");
  assert.equal(mapRiskScoreToSeverity(49), "MEDIUM");
  assert.equal(mapRiskScoreToSeverity(50), "HIGH");
  assert.equal(mapRiskScoreToSeverity(74), "HIGH");
  assert.equal(mapRiskScoreToSeverity(75), "CRITICAL");
  assert.equal(mapRiskScoreToSeverity(100), "CRITICAL");
});

test("low-risk comparison app stays low with an owner and recent review", () => {
  const app: RiskEvaluatedApp = {
    category: "Productivity",
    domain: "calendly.com",
    name: "Calendly Scheduling",
    permissions: [
      {
        access: ["READ"],
        category: "Calendar",
        key: "calendar.freebusy.read",
        scopes: ["calendar.freebusy.read"],
        sensitivity: "LOW",
      },
    ],
    vendor: "Calendly",
  };
  const assessment = assessAppRisk(app, recentReviewContext);

  assert.equal(assessment.score, 5);
  assert.equal(assessment.severity, "LOW");
  assert.deepEqual(assessment.findings, []);
});

test("AI app without an owner produces a medium risk assessment", () => {
  const app: RiskEvaluatedApp = {
    aiDetected: true,
    category: "AI Assistant",
    domain: "assistant.example",
    name: "Internal AI Assistant",
    permissions: [
      {
        access: ["READ"],
        category: "Profile",
        key: "profile.read",
        scopes: ["profile.read"],
        sensitivity: "LOW",
      },
    ],
    vendor: "Example AI",
  };
  const assessment = assessAppRisk(app, {
    lastReviewedAt: "2026-05-01T00:00:00.000Z",
    now: "2026-05-24T00:00:00.000Z",
  });

  assert.equal(assessment.score, 25);
  assert.equal(assessment.severity, "MEDIUM");
  assert.deepEqual(findingTypes(assessment.findings), ["AI_TOOL_DETECTED", "NO_OWNER"]);
});

test("AI app with broad read and offline access produces high risk", () => {
  const app: RiskEvaluatedApp = {
    aiDetected: true,
    category: "AI Assistant",
    domain: "chatgpt.com",
    name: "ChatGPT Team Connector",
    permissions: [
      {
        access: ["READ"],
        category: "Files",
        key: "google.drive.readonly",
        scopes: ["https://www.googleapis.com/auth/drive.readonly", "docs.read"],
        sensitivity: "HIGH",
      },
      {
        access: ["OFFLINE"],
        category: "OAuth",
        key: "oauth.offline_access",
        scopes: ["offline_access"],
        sensitivity: "HIGH",
      },
    ],
    vendor: "OpenAI",
  };
  const assessment = assessAppRisk(app, recentReviewContext);

  assert.equal(assessment.score, 70);
  assert.equal(assessment.severity, "HIGH");
  assert.deepEqual(findingTypes(assessment.findings), [
    "AI_TOOL_DETECTED",
    "BROAD_READ_ACCESS",
    "OFFLINE_ACCESS",
    "SENSITIVE_SYSTEM_ACCESS",
  ]);
});

test("unknown AI extension with broad mutation access produces critical risk", () => {
  const app: RiskEvaluatedApp = {
    aiDetected: true,
    aiDetectionSignals: ["browser_permission:all_urls", "unknown_publisher"],
    category: "Browser Extension",
    domain: "unknown-ai-extension.example",
    name: "AI Page Summarizer Extension",
    permissions: [
      {
        access: ["READ"],
        category: "Browser",
        key: "browser.all_urls.read",
        scopes: ["<all_urls>", "activeTab"],
        sensitivity: "CRITICAL",
      },
      {
        access: ["READ", "WRITE"],
        category: "Browser",
        key: "browser.clipboard",
        scopes: ["clipboardRead", "clipboardWrite"],
        sensitivity: "CRITICAL",
      },
    ],
    rawMetadata: {
      publisher: "Unverified publisher",
    },
    userGrants: [
      {
        externalUserId: "chrome_301",
        grantType: "DIRECT",
      },
    ],
    vendor: "Unknown",
  };
  const assessment = assessAppRisk(app, {
    lastReviewedAt: "2025-01-01T00:00:00.000Z",
    now: "2026-05-24T00:00:00.000Z",
  });

  assert.equal(assessment.score, 100);
  assert.equal(assessment.severity, "CRITICAL");
  assert.deepEqual(findingTypes(assessment.findings), [
    "AI_TOOL_DETECTED",
    "BROAD_READ_ACCESS",
    "NO_OWNER",
    "SENSITIVE_SYSTEM_ACCESS",
    "STALE_REVIEW",
    "UNKNOWN_VENDOR",
    "WRITE_OR_SEND_ACCESS",
  ]);
});

test("service principal and admin-wide consent findings are generated", () => {
  const app: RiskEvaluatedApp = {
    category: "AI Workflow Automation",
    domain: "zapier.com",
    name: "Zapier AI CRM Enrichment",
    permissions: [
      {
        access: ["ADMIN", "WRITE"],
        category: "CRM",
        key: "crm.admin.write",
        rawMetadata: { adminConsent: true },
        scopes: ["crm.contacts.write", "crm.companies.read"],
        sensitivity: "CRITICAL",
      },
    ],
    userGrants: [
      {
        externalUserId: "svc_zapier_revops",
        grantType: "SERVICE_ACCOUNT",
        userDisplayName: "RevOps Automation",
      },
    ],
    vendor: "Zapier",
  };
  const findings = generateFindings(app, recentReviewContext);

  assert.ok(findings.some((finding) => finding.type === "ADMIN_WIDE_CONSENT"));
  assert.ok(findings.some((finding) => finding.type === "SERVICE_PRINCIPAL_ACCESS"));
});

test("every generated finding includes required presentation and remediation fields", () => {
  const app: RiskEvaluatedApp = {
    aiDetected: true,
    category: "Code",
    domain: "github.com",
    name: "GitHub Copilot Business",
    permissions: [
      {
        access: ["READ", "WRITE"],
        category: "Code",
        key: "github.repo.code.write",
        scopes: ["contents:read", "pull_requests:write"],
        sensitivity: "CRITICAL",
      },
    ],
    vendor: "GitHub",
  };

  for (const finding of generateFindings(app)) {
    assertFindingShape(finding);
  }
});

test("recommended action generator returns finding-specific guidance", () => {
  assert.match(
    generateRecommendedAction("UNKNOWN_VENDOR", { name: "Mystery Extension" }),
    /Verify the publisher/,
  );
  assert.match(
    generateRecommendedAction("OFFLINE_ACCESS", { name: "ChatGPT Team Connector" }),
    /offline access/,
  );
});

test("scoreAppRisk mirrors assessment scoring", () => {
  const app: RiskEvaluatedApp = {
    aiDetected: true,
    name: "Claude Document Review",
    permissions: [],
    vendor: "Anthropic",
  };

  assert.equal(scoreAppRisk(app), assessAppRisk(app).score);
});
