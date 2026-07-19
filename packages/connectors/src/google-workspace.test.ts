import assert from "node:assert/strict";
import test from "node:test";
import { GoogleWorkspaceConnector } from "./google-workspace.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status,
  });
}

test("GoogleWorkspaceConnector normalizes OAuth authorization and revocation events", async () => {
  const fetchCalls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    fetchCalls.push(input.toString());

    return jsonResponse({
      items: [
        {
          actor: { email: "avery@example.com", profileId: "user_1" },
          events: [
            {
              name: "authorize",
              parameters: [
                { name: "app_name", value: "ChatGPT Drive Connector" },
                { name: "client_id", value: "chatgpt-client.apps.googleusercontent.com" },
                { name: "client_type", value: "WEB" },
                {
                  name: "scope",
                  value:
                    "https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/userinfo.email",
                },
                { name: "access_token", value: "must-not-survive" },
              ],
            },
          ],
          id: {
            applicationName: "token",
            time: "2026-06-01T12:00:00.000Z",
            uniqueQualifier: "1",
          },
        },
        {
          actor: { email: "nora@example.com", profileId: "user_2" },
          events: [
            {
              name: "revoke",
              parameters: [
                { name: "app_name", value: "Unknown AI Browser Helper" },
                { name: "client_id", value: "unknown-ai-client" },
                { name: "client_type", value: "NATIVE_CHROME_EXTENSION" },
                { name: "scope", value: "https://www.googleapis.com/auth/gmail.readonly" },
                { name: "refresh_token", value: "must-not-survive" },
              ],
            },
          ],
          id: {
            applicationName: "token",
            time: "2026-06-02T12:00:00.000Z",
            uniqueQualifier: "2",
          },
        },
      ],
    });
  };
  const connector = new GoogleWorkspaceConnector({
    accessToken: "test-access-token",
    fetchImpl,
    now: new Date("2026-06-03T00:00:00.000Z"),
  });

  const result = await connector.fetchInventory({
    connectorAccountId: "conn_google",
    organizationId: "org_demo",
  });

  assert.equal(result.ok, true);
  assert.equal(fetchCalls.length, 1);
  assert.ok(fetchCalls[0]?.includes("/activity/users/all/applications/token"));
  assert.equal(result.data.apps.length, 2);

  const chatGpt = result.data.apps.find(
    (app) => app.externalId === "chatgpt-client.apps.googleusercontent.com",
  );

  assert.ok(chatGpt);
  assert.equal(chatGpt.name, "ChatGPT Drive Connector");
  assert.equal(chatGpt.vendor, "OpenAI");
  assert.equal(chatGpt.domain, "chatgpt.com");
  assert.equal(chatGpt.aiDetected, true);
  assert.ok(chatGpt.aiDetectionSignals.includes("known_ai_vendor:openai"));
  assert.ok(
    chatGpt.permissions.some((permission) =>
      permission.scopes.includes("https://www.googleapis.com/auth/drive.readonly"),
    ),
  );
  assert.equal(chatGpt.userGrants[0]?.userEmail, "avery@example.com");
  assert.equal(chatGpt.userGrants[0]?.rawMetadata.eventName, "authorize");

  const unknown = result.data.apps.find((app) => app.externalId === "unknown-ai-client");

  assert.ok(unknown);
  assert.equal(unknown.vendor, "Unknown");
  assert.equal(unknown.aiDetected, true);
  assert.equal(unknown.userGrants[0]?.rawMetadata.revokedAt, "2026-06-02T12:00:00.000Z");
  assert.ok(result.events.some((event) => event.type === "AUTHORIZATION_GRANTED"));
  assert.ok(result.events.some((event) => event.type === "AUTHORIZATION_REVOKED"));
  assert.equal(JSON.stringify(result).includes("must-not-survive"), false);
});

test("GoogleWorkspaceConnector handles missing admin access as a typed failure", async () => {
  const connector = new GoogleWorkspaceConnector({
    accessToken: "test-access-token",
    fetchImpl: async () =>
      jsonResponse(
        {
          error: {
            code: 403,
            message: "Access denied",
            token: "must-not-survive",
          },
        },
        403,
      ),
  });

  const result = await connector.fetchInventory({
    connectorAccountId: "conn_google",
    organizationId: "org_demo",
  });

  assert.equal(result.ok, false);

  if (!result.ok) {
    assert.equal(result.error.code, "GOOGLE_ADMIN_PERMISSION_MISSING");
    assert.equal(result.error.retryable, false);
    assert.equal(JSON.stringify(result.error.rawMetadata).includes("must-not-survive"), false);
  }
});

test("GoogleWorkspaceConnector marks quota errors as retryable", async () => {
  const connector = new GoogleWorkspaceConnector({
    accessToken: "test-access-token",
    fetchImpl: async () => jsonResponse({ error: { code: 429, message: "Quota exceeded" } }, 429),
  });

  const result = await connector.fetchInventory({
    connectorAccountId: "conn_google",
    organizationId: "org_demo",
  });

  assert.equal(result.ok, false);

  if (!result.ok) {
    assert.equal(result.error.code, "GOOGLE_API_QUOTA");
    assert.equal(result.error.retryable, true);
  }
});
