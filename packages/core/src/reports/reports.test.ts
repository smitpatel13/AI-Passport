import assert from "node:assert/strict";
import test from "node:test";
import {
  generateExecutiveReport,
  generateTechnicalReport,
  reportDisclaimer,
  summarizeRawMetadata,
} from "./index.js";
import type { ReportGenerationInput } from "./index.js";
import type { JsonValue } from "../risk/types.js";

const reportInput: ReportGenerationInput = {
  apps: [
    {
      aiDetected: true,
      connectorSource: "google_workspace_oauth",
      domain: "chatgpt.com",
      id: "app_chatgpt",
      name: "ChatGPT Team Connector",
      owner: null,
      passportStatus: null,
      permissionCount: 2,
      permissions: [
        {
          access: ["READ"],
          category: "Files",
          displayName: "Drive read",
          key: "drive.read",
          rawMetadata: {
            accessToken: "secret-token",
            providerScopeNames: ["drive.read"],
          },
          scopes: ["drive.read"],
          sensitivity: "HIGH",
        },
      ],
      rawMetadata: {
        clientSecret: "shh",
        sourceSystem: "google_workspace_oauth",
      },
      riskScore: 85,
      severity: "CRITICAL",
      uniqueUserCount: 2,
      userGrantCount: 2,
      userGrants: [
        {
          externalUserId: "user_1",
          grantType: "OAUTH_CONSENT",
          rawMetadata: {
            refreshToken: "refresh",
          },
          scopes: ["drive.read"],
          userEmail: "avery@example.com",
        },
      ],
      vendor: "OpenAI",
    },
    {
      aiDetected: false,
      connectorSource: "google_workspace_oauth",
      domain: "calendly.com",
      id: "app_calendly",
      name: "Calendly Scheduling",
      owner: "Operations",
      passportStatus: "APPROVED",
      permissionCount: 1,
      permissions: [],
      rawMetadata: {},
      riskScore: 10,
      severity: "LOW",
      uniqueUserCount: 1,
      userGrantCount: 1,
      userGrants: [],
      vendor: "Calendly",
    },
  ],
  findings: [
    {
      affectedAppId: "app_chatgpt",
      affectedAppName: "ChatGPT Team Connector",
      createdAt: "2026-06-05T10:00:00.000Z",
      description: "The app has broad read access.",
      id: "finding_1",
      recommendedAction: "Reduce broad read scopes.",
      riskSignals: [{ key: "permission.broad_read" }],
      severity: "HIGH",
      status: "OPEN",
      title: "Broad read access",
    },
    {
      affectedAppId: "app_chatgpt",
      affectedAppName: "ChatGPT Team Connector",
      createdAt: "2026-06-05T11:00:00.000Z",
      description: "Unknown publisher.",
      id: "finding_2",
      recommendedAction: "Verify the publisher.",
      riskSignals: [{ key: "vendor.unknown" }],
      severity: "CRITICAL",
      status: "OPEN",
      title: "Unknown vendor",
    },
  ],
  generatedAt: "2026-06-05T12:00:00.000Z",
  organizationName: "Demo Org",
  scan: {
    completedAt: "2026-06-05T09:30:00.000Z",
    createdAt: "2026-06-05T09:00:00.000Z",
    id: "scan_1",
    startedAt: "2026-06-05T09:01:00.000Z",
    status: "COMPLETED",
  },
};

function assertJsonObject(
  value: JsonValue | undefined,
): asserts value is Record<string, JsonValue> {
  assert.ok(value);
  assert.equal(typeof value, "object");
  assert.equal(Array.isArray(value), false);
}

test("generateExecutiveReport includes required counts and prioritized actions", () => {
  const report = generateExecutiveReport(reportInput);

  assert.equal(report.reportType, "EXECUTIVE");
  assert.equal(report.disclaimer, reportDisclaimer);
  assert.deepEqual(report.summaryCounts, {
    criticalFindings: 1,
    highRiskFindings: 1,
    totalAiTools: 1,
    totalApps: 2,
    totalFindings: 2,
    unownedApps: 1,
  });
  assert.equal(report.topRisks[0]?.name, "ChatGPT Team Connector");
  assert.deepEqual(report.topRecommendedActions, [
    "Verify the publisher.",
    "Reduce broad read scopes.",
  ]);
  assert.ok(report.nextStepRemediationPlan.length >= 5);
});

test("generateTechnicalReport includes inventory, findings, risk signals, and redacted metadata", () => {
  const report = generateTechnicalReport(reportInput);
  const chatGpt = report.inventory[0];

  assert.equal(report.reportType, "TECHNICAL");
  assert.equal(report.disclaimer, reportDisclaimer);
  assert.equal(report.findings.length, 2);
  assert.equal(chatGpt?.connectorSource, "google_workspace_oauth");
  assert.equal(chatGpt?.findings.length, 2);
  assert.deepEqual(chatGpt?.rawMetadataSummary, {
    clientSecret: "[REDACTED]",
    sourceSystem: "google_workspace_oauth",
  });
  const permissionMetadata = chatGpt?.permissions[0]?.rawMetadataSummary;
  const grantMetadata = chatGpt?.userGrants[0]?.rawMetadataSummary;
  assertJsonObject(permissionMetadata);
  assertJsonObject(grantMetadata);
  assert.equal(permissionMetadata.accessToken, "[REDACTED]");
  assert.equal(grantMetadata.refreshToken, "[REDACTED]");
  assert.deepEqual(report.findings[0]?.riskSignals, [{ key: "vendor.unknown" }]);
});

test("summarizeRawMetadata redacts nested secret-like keys", () => {
  assert.deepEqual(
    summarizeRawMetadata({
      nested: {
        apiKey: "abc123",
        safe: "visible",
      },
      token: "secret",
    }),
    {
      nested: {
        apiKey: "[REDACTED]",
        safe: "visible",
      },
      token: "[REDACTED]",
    },
  );
});
