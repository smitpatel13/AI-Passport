import type {
  Connector,
  ConnectorContext,
  ConnectorInventory,
  ConnectorInventoryResult,
  NormalizedConnectorEvent,
  NormalizedExternalApp,
  NormalizedPermission,
  NormalizedUserGrant,
  PermissionAccessType,
  PermissionSensitivity,
} from "./types.js";

const MOCK_SCANNED_AT = "2026-05-24T12:00:00.000Z";

interface PermissionInput {
  access: PermissionAccessType[];
  category: string;
  description: string;
  displayName: string;
  key: string;
  scopes: string[];
  sensitivity: PermissionSensitivity;
}

interface GrantInput {
  externalUserId: string;
  grantType: NormalizedUserGrant["grantType"];
  lastUsedAt: string;
  permissionKeys: string[];
  scopes: string[];
  userDisplayName: string;
  userEmail: string;
}

function permission(input: PermissionInput): NormalizedPermission {
  return {
    ...input,
    rawMetadata: {
      providerScopeNames: input.scopes,
      source: "mock_oauth_discovery",
    },
  };
}

function grant(input: GrantInput): NormalizedUserGrant {
  return {
    ...input,
    rawMetadata: {
      consentSource: input.grantType,
      discoveredBy: "mock_connector",
    },
  };
}

function appEvent(app: NormalizedExternalApp, occurredAt: string): NormalizedConnectorEvent {
  return {
    externalAppId: app.externalId,
    externalId: `evt_${app.externalId}`,
    message: `Discovered ${app.name} from ${app.sourceSystem}.`,
    occurredAt,
    rawMetadata: {
      aiDetected: app.aiDetected,
      permissionCount: app.permissions.length,
      userGrantCount: app.userGrants.length,
    },
    severity: app.aiDetected ? "MEDIUM" : "INFO",
    type: "APP_DISCOVERED",
  };
}

function createMockApps(): NormalizedExternalApp[] {
  return [
    {
      aiDetected: true,
      aiDetectionSignals: [
        "known_ai_vendor:openai",
        "domain:chatgpt.com",
        "oauth_app_name_contains:chatgpt",
      ],
      category: "AI Assistant",
      domain: "chatgpt.com",
      externalId: "mock_app_chatgpt_drive",
      homepageUrl: "https://chatgpt.com",
      name: "ChatGPT Team Connector",
      permissions: [
        permission({
          access: ["READ"],
          category: "Files",
          description: "Read Google Drive files selected by users.",
          displayName: "Google Drive read access",
          key: "google.drive.readonly",
          scopes: ["https://www.googleapis.com/auth/drive.readonly"],
          sensitivity: "HIGH",
        }),
        permission({
          access: ["OFFLINE"],
          category: "OAuth",
          description: "Maintain access when users are offline.",
          displayName: "Offline access",
          key: "oauth.offline_access",
          scopes: ["offline_access"],
          sensitivity: "HIGH",
        }),
      ],
      rawMetadata: {
        oauthClientId: "openai-chatgpt-drive-demo.apps.googleusercontent.com",
        provider: "google_workspace",
        publisherVerification: "verified",
        requestedScopes: [
          "https://www.googleapis.com/auth/drive.readonly",
          "offline_access",
          "openid",
          "email",
          "profile",
        ],
      },
      sourceSystem: "google_workspace_oauth",
      userGrants: [
        grant({
          externalUserId: "google_101",
          grantType: "OAUTH_CONSENT",
          lastUsedAt: "2026-05-21T18:14:00.000Z",
          permissionKeys: ["google.drive.readonly", "oauth.offline_access"],
          scopes: ["https://www.googleapis.com/auth/drive.readonly", "offline_access"],
          userDisplayName: "Avery Patel",
          userEmail: "avery@example.com",
        }),
        grant({
          externalUserId: "google_102",
          grantType: "OAUTH_CONSENT",
          lastUsedAt: "2026-05-20T16:40:00.000Z",
          permissionKeys: ["google.drive.readonly"],
          scopes: ["https://www.googleapis.com/auth/drive.readonly"],
          userDisplayName: "Nora Kim",
          userEmail: "nora@example.com",
        }),
      ],
      vendor: "OpenAI",
    },
    {
      aiDetected: true,
      aiDetectionSignals: [
        "known_ai_vendor:zapier",
        "app_name_contains:ai",
        "workflow_metadata:model_steps",
      ],
      category: "AI Workflow Automation",
      domain: "zapier.com",
      externalId: "mock_app_zapier_ai_crm",
      homepageUrl: "https://zapier.com",
      name: "Zapier AI CRM Enrichment",
      permissions: [
        permission({
          access: ["READ"],
          category: "CRM",
          description: "Read contacts, companies, notes, and pipeline records.",
          displayName: "CRM read access",
          key: "crm.records.read",
          scopes: ["crm.contacts.read", "crm.companies.read", "crm.notes.read"],
          sensitivity: "HIGH",
        }),
        permission({
          access: ["WRITE"],
          category: "CRM",
          description: "Create and update CRM contacts, notes, and tasks.",
          displayName: "CRM write access",
          key: "crm.records.write",
          scopes: ["crm.contacts.write", "crm.notes.write", "crm.tasks.write"],
          sensitivity: "CRITICAL",
        }),
      ],
      rawMetadata: {
        connectedCrm: "HubSpot",
        provider: "zapier",
        trigger: "new_lead",
        workflowSteps: ["classify_lead_with_ai", "update_contact", "create_task"],
      },
      sourceSystem: "hubspot_oauth",
      userGrants: [
        grant({
          externalUserId: "svc_zapier_revops",
          grantType: "SERVICE_ACCOUNT",
          lastUsedAt: "2026-05-23T09:30:00.000Z",
          permissionKeys: ["crm.records.read", "crm.records.write"],
          scopes: [
            "crm.contacts.read",
            "crm.companies.read",
            "crm.notes.read",
            "crm.contacts.write",
            "crm.notes.write",
            "crm.tasks.write",
          ],
          userDisplayName: "RevOps Automation",
          userEmail: "revops-automation@example.com",
        }),
      ],
      vendor: "Zapier",
    },
    {
      aiDetected: true,
      aiDetectionSignals: [
        "known_ai_vendor:anthropic",
        "domain:claude.ai",
        "oauth_app_name_contains:claude",
      ],
      category: "AI Assistant",
      domain: "claude.ai",
      externalId: "mock_app_claude_docs",
      homepageUrl: "https://claude.ai",
      name: "Claude Document Review",
      permissions: [
        permission({
          access: ["READ"],
          category: "Documents",
          description: "Read documents and comments shared with the app.",
          displayName: "Document read access",
          key: "documents.read",
          scopes: ["docs.documents.read", "docs.comments.read"],
          sensitivity: "HIGH",
        }),
      ],
      rawMetadata: {
        provider: "anthropic",
        workspaceInstall: true,
        workspacePolicy: "approved_for_research_team",
      },
      sourceSystem: "document_platform_oauth",
      userGrants: [
        grant({
          externalUserId: "docs_201",
          grantType: "GROUP",
          lastUsedAt: "2026-05-22T14:05:00.000Z",
          permissionKeys: ["documents.read"],
          scopes: ["docs.documents.read", "docs.comments.read"],
          userDisplayName: "Research Team",
          userEmail: "research@example.com",
        }),
      ],
      vendor: "Anthropic",
    },
    {
      aiDetected: true,
      aiDetectionSignals: [
        "manifest_description_contains:ai assistant",
        "browser_permission:all_urls",
        "unknown_publisher",
      ],
      category: "Browser Extension",
      domain: "unknown-ai-extension.example",
      externalId: "mock_app_unknown_ai_extension",
      homepageUrl: "https://unknown-ai-extension.example",
      name: "AI Page Summarizer Extension",
      permissions: [
        permission({
          access: ["READ"],
          category: "Browser",
          description: "Read content from every visited page.",
          displayName: "All website content",
          key: "browser.all_urls.read",
          scopes: ["<all_urls>", "activeTab"],
          sensitivity: "CRITICAL",
        }),
        permission({
          access: ["READ", "WRITE"],
          category: "Browser",
          description: "Read and write clipboard data from browser sessions.",
          displayName: "Clipboard access",
          key: "browser.clipboard",
          scopes: ["clipboardRead", "clipboardWrite"],
          sensitivity: "CRITICAL",
        }),
        permission({
          access: ["READ"],
          category: "Browser",
          description: "Read browsing history to generate summaries.",
          displayName: "Browser history read access",
          key: "browser.history.read",
          scopes: ["history", "tabs"],
          sensitivity: "HIGH",
        }),
      ],
      rawMetadata: {
        extensionId: "abcunknownai123",
        manifestVersion: 3,
        permissions: [
          "<all_urls>",
          "activeTab",
          "clipboardRead",
          "clipboardWrite",
          "history",
          "tabs",
          "storage",
        ],
        publisher: "Unverified publisher",
      },
      sourceSystem: "chrome_browser_extension",
      userGrants: [
        grant({
          externalUserId: "chrome_301",
          grantType: "DIRECT",
          lastUsedAt: "2026-05-24T06:22:00.000Z",
          permissionKeys: ["browser.all_urls.read", "browser.clipboard", "browser.history.read"],
          scopes: ["<all_urls>", "activeTab", "clipboardRead", "clipboardWrite", "history", "tabs"],
          userDisplayName: "Mina Chen",
          userEmail: "mina@example.com",
        }),
      ],
      vendor: "Unknown",
    },
    {
      aiDetected: true,
      aiDetectionSignals: [
        "known_ai_product:github_copilot",
        "vendor:github",
        "category:developer_ai",
      ],
      category: "Developer AI",
      domain: "github.com",
      externalId: "mock_app_github_copilot",
      homepageUrl: "https://github.com/features/copilot",
      name: "GitHub Copilot Business",
      permissions: [
        permission({
          access: ["READ"],
          category: "Code",
          description: "Read repository contents for code suggestions.",
          displayName: "Repository code read access",
          key: "github.repo.code.read",
          scopes: ["repo:read", "contents:read", "metadata:read"],
          sensitivity: "CRITICAL",
        }),
        permission({
          access: ["WRITE"],
          category: "Code",
          description: "Create pull request suggestions and review comments.",
          displayName: "Pull request write access",
          key: "github.pull_requests.write",
          scopes: ["pull_requests:write"],
          sensitivity: "HIGH",
        }),
      ],
      rawMetadata: {
        enterpriseSlug: "example-inc",
        provider: "github",
        seatManagement: "business",
      },
      sourceSystem: "github_enterprise",
      userGrants: [
        grant({
          externalUserId: "github_401",
          grantType: "GROUP",
          lastUsedAt: "2026-05-23T17:11:00.000Z",
          permissionKeys: ["github.repo.code.read", "github.pull_requests.write"],
          scopes: ["repo:read", "contents:read", "metadata:read", "pull_requests:write"],
          userDisplayName: "Engineering Team",
          userEmail: "engineering@example.com",
        }),
      ],
      vendor: "GitHub",
    },
    {
      aiDetected: true,
      aiDetectionSignals: [
        "known_ai_product:microsoft_copilot",
        "vendor:microsoft",
        "m365_service_principal",
      ],
      category: "Productivity AI",
      domain: "microsoft.com",
      externalId: "mock_app_microsoft_copilot",
      homepageUrl: "https://www.microsoft.com/microsoft-365/copilot",
      name: "Microsoft 365 Copilot",
      permissions: [
        permission({
          access: ["READ"],
          category: "Microsoft 365",
          description: "Read Microsoft 365 files, mail, calendar, and profile.",
          displayName: "Microsoft 365 read access",
          key: "m365.read",
          scopes: ["Files.Read.All", "Mail.Read", "Calendars.Read", "User.Read"],
          sensitivity: "CRITICAL",
        }),
        permission({
          access: ["OFFLINE"],
          category: "OAuth",
          description: "Retain delegated Microsoft Graph access.",
          displayName: "Offline Microsoft Graph access",
          key: "m365.offline_access",
          scopes: ["offline_access"],
          sensitivity: "HIGH",
        }),
      ],
      rawMetadata: {
        appId: "microsoft-365-copilot-demo",
        provider: "microsoft_entra",
        servicePrincipalType: "Application",
      },
      sourceSystem: "microsoft_entra_id",
      userGrants: [
        grant({
          externalUserId: "entra_501",
          grantType: "GROUP",
          lastUsedAt: "2026-05-22T20:46:00.000Z",
          permissionKeys: ["m365.read", "m365.offline_access"],
          scopes: ["Files.Read.All", "Mail.Read", "Calendars.Read", "User.Read", "offline_access"],
          userDisplayName: "All Knowledge Workers",
          userEmail: "knowledge-workers@example.com",
        }),
      ],
      vendor: "Microsoft",
    },
    {
      aiDetected: false,
      aiDetectionSignals: [],
      category: "Productivity",
      domain: "calendly.com",
      externalId: "mock_app_calendly_low_risk",
      homepageUrl: "https://calendly.com",
      name: "Calendly Scheduling",
      permissions: [
        permission({
          access: ["READ"],
          category: "Calendar",
          description: "Read free and busy windows for scheduling.",
          displayName: "Calendar availability read access",
          key: "calendar.freebusy.read",
          scopes: ["calendar.freebusy.read", "profile.read", "email.read"],
          sensitivity: "LOW",
        }),
      ],
      rawMetadata: {
        provider: "calendar_oauth",
        publisherVerification: "verified",
        riskTier: "low",
      },
      sourceSystem: "google_workspace_oauth",
      userGrants: [
        grant({
          externalUserId: "google_601",
          grantType: "OAUTH_CONSENT",
          lastUsedAt: "2026-05-18T12:12:00.000Z",
          permissionKeys: ["calendar.freebusy.read"],
          scopes: ["calendar.freebusy.read", "profile.read", "email.read"],
          userDisplayName: "Dana Lee",
          userEmail: "dana@example.com",
        }),
      ],
      vendor: "Calendly",
    },
  ];
}

export class MockConnector implements Connector {
  readonly capabilities = ["inventory", "permissions", "user_grants"] as const;

  readonly displayName = "Mock SaaS and AI App Inventory";

  readonly id = "mock";

  readonly sourceSystem = "mock_connector";

  async fetchInventory(context: ConnectorContext): Promise<ConnectorInventoryResult> {
    const apps = createMockApps();
    const events = [
      ...apps.map((app) => appEvent(app, MOCK_SCANNED_AT)),
      {
        externalId: "evt_mock_scan_completed",
        message: `Mock inventory scan completed for ${context.organizationId}.`,
        occurredAt: MOCK_SCANNED_AT,
        rawMetadata: {
          appCount: apps.length,
          connectorAccountId: context.connectorAccountId,
        },
        severity: "INFO",
        type: "SCAN_COMPLETED",
      } satisfies NormalizedConnectorEvent,
    ];
    const data: ConnectorInventory = {
      apps,
      rawMetadata: {
        generatedBy: this.id,
        scenario: "phase_4_mock_inventory",
      },
    };

    return {
      connectorId: this.id,
      data,
      events,
      ok: true,
      rawMetadata: {
        connectorAccountId: context.connectorAccountId,
        generatedAt: MOCK_SCANNED_AT,
        organizationId: context.organizationId,
      },
      scannedAt: MOCK_SCANNED_AT,
      sourceSystem: this.sourceSystem,
      warnings: [],
    };
  }
}
