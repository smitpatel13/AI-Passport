import assert from "node:assert/strict";
import test from "node:test";
import { MockConnector } from "./mock.js";
import type { NormalizedExternalApp } from "./types.js";

async function loadApps(): Promise<NormalizedExternalApp[]> {
  const connector = new MockConnector();
  const result = await connector.fetchInventory({
    connectorAccountId: "conn_mock",
    organizationId: "org_demo",
  });

  assert.equal(result.ok, true);
  return result.data.apps;
}

function findApp(apps: NormalizedExternalApp[], externalId: string): NormalizedExternalApp {
  const app = apps.find((candidate) => candidate.externalId === externalId);
  assert.ok(app, `Expected mock app ${externalId} to exist`);
  return app;
}

test("MockConnector returns the Phase 4 inventory", async () => {
  const apps = await loadApps();

  assert.equal(apps.length, 7);
  assert.deepEqual(
    apps.map((app) => app.externalId),
    [
      "mock_app_chatgpt_drive",
      "mock_app_zapier_ai_crm",
      "mock_app_claude_docs",
      "mock_app_unknown_ai_extension",
      "mock_app_github_copilot",
      "mock_app_microsoft_copilot",
      "mock_app_calendly_low_risk",
    ],
  );
});

test("every mock app includes normalized required fields and raw metadata", async () => {
  const apps = await loadApps();

  for (const app of apps) {
    assert.ok(app.name);
    assert.ok(app.vendor);
    assert.ok(app.domain);
    assert.ok(app.sourceSystem);
    assert.equal(typeof app.aiDetected, "boolean");
    assert.ok(app.permissions.length > 0);
    assert.ok(app.userGrants.length > 0);
    assert.ok(Object.keys(app.rawMetadata).length > 0);

    for (const permission of app.permissions) {
      assert.ok(permission.key);
      assert.ok(permission.displayName);
      assert.ok(permission.scopes.length > 0);
      assert.ok(permission.access.length > 0);
      assert.ok(Object.keys(permission.rawMetadata).length > 0);
    }

    for (const grant of app.userGrants) {
      assert.ok(grant.externalUserId);
      assert.ok(grant.permissionKeys.length > 0);
      assert.ok(grant.scopes.length > 0);
      assert.ok(Object.keys(grant.rawMetadata).length > 0);
    }
  }
});

test("mock AI apps expose detection signals and low-risk comparison does not", async () => {
  const apps = await loadApps();
  const aiApps = apps.filter((app) => app.externalId !== "mock_app_calendly_low_risk");
  const calendly = findApp(apps, "mock_app_calendly_low_risk");

  assert.equal(aiApps.length, 6);
  assert.ok(aiApps.every((app) => app.aiDetected));
  assert.ok(aiApps.every((app) => app.aiDetectionSignals.length > 0));
  assert.equal(calendly.aiDetected, false);
  assert.deepEqual(calendly.aiDetectionSignals, []);
});

test("mock apps include the required representative permission patterns", async () => {
  const apps = await loadApps();
  const chatGpt = findApp(apps, "mock_app_chatgpt_drive");
  const zapier = findApp(apps, "mock_app_zapier_ai_crm");
  const extension = findApp(apps, "mock_app_unknown_ai_extension");
  const copilot = findApp(apps, "mock_app_github_copilot");
  const microsoftCopilot = findApp(apps, "mock_app_microsoft_copilot");

  assert.ok(
    chatGpt.permissions.some(
      (permission) =>
        permission.key === "google.drive.readonly" &&
        permission.scopes.includes("https://www.googleapis.com/auth/drive.readonly"),
    ),
  );
  assert.ok(chatGpt.permissions.some((permission) => permission.access.includes("OFFLINE")));
  assert.ok(
    zapier.permissions.some((permission) => permission.scopes.includes("crm.contacts.write")),
  );
  assert.ok(extension.permissions.some((permission) => permission.scopes.includes("<all_urls>")));
  assert.ok(copilot.permissions.some((permission) => permission.scopes.includes("contents:read")));
  assert.ok(
    microsoftCopilot.permissions.some((permission) => permission.scopes.includes("Files.Read.All")),
  );
});

test("MockConnector emits one discovery event per app plus scan completion", async () => {
  const connector = new MockConnector();
  const result = await connector.fetchInventory({
    connectorAccountId: "conn_mock",
    organizationId: "org_demo",
  });

  assert.equal(result.ok, true);
  assert.equal(result.events.length, result.data.apps.length + 1);
  assert.equal(
    result.events.filter((event) => event.type === "APP_DISCOVERED").length,
    result.data.apps.length,
  );
  assert.ok(result.events.some((event) => event.type === "SCAN_COMPLETED"));
});
