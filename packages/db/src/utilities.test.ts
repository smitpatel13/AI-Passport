import assert from "node:assert/strict";
import test from "node:test";
import { RiskFindingStatus, RiskSeverity } from "@prisma/client";
import {
  assertOrganizationId,
  buildRiskFindingWhere,
  summarizeSeverityCounts,
} from "./utilities.js";

test("buildRiskFindingWhere keeps tenant scope and optional filters", () => {
  assert.deepEqual(
    buildRiskFindingWhere({
      externalAppId: "app_123",
      organizationId: "org_123",
      severity: RiskSeverity.HIGH,
      status: RiskFindingStatus.OPEN,
    }),
    {
      externalAppId: "app_123",
      organizationId: "org_123",
      severity: RiskSeverity.HIGH,
      status: RiskFindingStatus.OPEN,
    },
  );
});

test("summarizeSeverityCounts returns every severity with zero defaults", () => {
  assert.deepEqual(
    summarizeSeverityCounts([
      { severity: RiskSeverity.HIGH },
      { severity: RiskSeverity.HIGH },
      { severity: RiskSeverity.CRITICAL },
    ]),
    {
      [RiskSeverity.LOW]: 0,
      [RiskSeverity.MEDIUM]: 0,
      [RiskSeverity.HIGH]: 2,
      [RiskSeverity.CRITICAL]: 1,
    },
  );
});

test("assertOrganizationId rejects empty tenant scope", () => {
  assert.throws(() => assertOrganizationId("  "), /organizationId is required/);
});
