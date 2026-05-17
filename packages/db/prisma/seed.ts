import {
  AgentPassportStatus,
  ConnectorAccountStatus,
  ConnectorProvider,
  OrganizationRole,
  PrismaClient,
  ReportStatus,
  RiskFindingStatus,
  RiskSeverity,
  ScanStatus,
} from "@prisma/client";
import { createPrismaClient } from "../src/prisma.js";

const prisma: PrismaClient = createPrismaClient();

const ids = {
  connector: "conn_demo_mock",
  findingCritical: "finding_demo_critical_public_export",
  findingHigh: "finding_demo_high_drive_scope",
  findingMedium: "finding_demo_medium_inactive_user",
  grantDrive: "grant_demo_drive_exporter_admin",
  grantNotion: "grant_demo_notion_member",
  grantSalesbot: "grant_demo_salesbot_inactive",
  member: "member_demo_owner",
  org: "org_demo",
  passportDrive: "passport_demo_drive_exporter",
  passportNotion: "passport_demo_notion",
  passportSalesbot: "passport_demo_salesbot",
  permissionDriveAdmin: "perm_demo_drive_admin",
  permissionDriveRead: "perm_demo_drive_read",
  permissionNotionRead: "perm_demo_notion_read",
  permissionSalesbotContacts: "perm_demo_salesbot_contacts",
  report: "report_demo_scan_summary",
  scan: "scan_demo_initial_inventory",
  user: "user_demo",
};

async function main() {
  const organization = await prisma.organization.upsert({
    where: { id: ids.org },
    update: {
      metadata: {
        plan: "demo",
        region: "us",
      },
      name: "Demo Organization",
      slug: "demo-org",
    },
    create: {
      id: ids.org,
      metadata: {
        plan: "demo",
        region: "us",
      },
      name: "Demo Organization",
      slug: "demo-org",
    },
  });

  const user = await prisma.user.upsert({
    where: { id: ids.user },
    update: {
      email: "demo.user@example.com",
      name: "Demo User",
    },
    create: {
      id: ids.user,
      email: "demo.user@example.com",
      name: "Demo User",
    },
  });

  await prisma.organizationMember.upsert({
    where: { id: ids.member },
    update: {
      role: OrganizationRole.OWNER,
    },
    create: {
      id: ids.member,
      organizationId: organization.id,
      role: OrganizationRole.OWNER,
      userId: user.id,
    },
  });

  const connectorAccount = await prisma.connectorAccount.upsert({
    where: { id: ids.connector },
    update: {
      displayName: "Mock SaaS Inventory",
      encryptedAccessToken: "enc_demo_access_token_ciphertext",
      encryptedRefreshToken: "enc_demo_refresh_token_ciphertext",
      encryptedTokenMetadata: {
        algorithm: "aes-256-gcm",
        version: 1,
      },
      rawMetadata: {
        source: "seed",
        tenantDomain: "demo.example.com",
      },
      status: ConnectorAccountStatus.CONNECTED,
      tokenAuthTag: "demo-auth-tag",
      tokenIv: "demo-iv",
      tokenKeyId: "local-dev-key",
    },
    create: {
      id: ids.connector,
      displayName: "Mock SaaS Inventory",
      encryptedAccessToken: "enc_demo_access_token_ciphertext",
      encryptedRefreshToken: "enc_demo_refresh_token_ciphertext",
      encryptedTokenMetadata: {
        algorithm: "aes-256-gcm",
        version: 1,
      },
      externalAccountId: "mock-demo-tenant",
      organizationId: organization.id,
      provider: ConnectorProvider.MOCK,
      rawMetadata: {
        source: "seed",
        tenantDomain: "demo.example.com",
      },
      status: ConnectorAccountStatus.CONNECTED,
      tokenAuthTag: "demo-auth-tag",
      tokenIv: "demo-iv",
      tokenKeyId: "local-dev-key",
    },
  });

  const scan = await prisma.scan.upsert({
    where: { id: ids.scan },
    update: {
      completedAt: new Date("2026-05-17T12:05:00.000Z"),
      rawMetadata: {
        appCount: 3,
        source: "seed",
      },
      startedAt: new Date("2026-05-17T12:00:00.000Z"),
      status: ScanStatus.COMPLETED,
    },
    create: {
      id: ids.scan,
      completedAt: new Date("2026-05-17T12:05:00.000Z"),
      connectorAccountId: connectorAccount.id,
      organizationId: organization.id,
      rawMetadata: {
        appCount: 3,
        source: "seed",
      },
      startedAt: new Date("2026-05-17T12:00:00.000Z"),
      status: ScanStatus.COMPLETED,
    },
  });

  const [notionApp, driveApp, salesbotApp] = await Promise.all([
    prisma.externalApp.upsert({
      where: { id: "app_demo_notion_ai" },
      update: {
        category: "productivity",
        name: "Notion AI",
        rawMetadata: { oauthClientId: "notion-ai-demo", scopes: ["read_content"] },
        riskScore: 34,
        vendor: "Notion",
      },
      create: {
        id: "app_demo_notion_ai",
        category: "productivity",
        connectorAccountId: connectorAccount.id,
        externalId: "notion-ai-demo",
        homepageUrl: "https://www.notion.so",
        name: "Notion AI",
        organizationId: organization.id,
        rawMetadata: { oauthClientId: "notion-ai-demo", scopes: ["read_content"] },
        riskScore: 34,
        vendor: "Notion",
      },
    }),
    prisma.externalApp.upsert({
      where: { id: "app_demo_drive_exporter" },
      update: {
        category: "automation",
        name: "Drive Exporter Bot",
        rawMetadata: {
          oauthClientId: "drive-exporter-demo",
          scopes: ["drive.readonly", "admin.directory.user.readonly"],
        },
        riskScore: 86,
        vendor: "Internal",
      },
      create: {
        id: "app_demo_drive_exporter",
        category: "automation",
        connectorAccountId: connectorAccount.id,
        externalId: "drive-exporter-demo",
        homepageUrl: "https://example.com/drive-exporter",
        name: "Drive Exporter Bot",
        organizationId: organization.id,
        rawMetadata: {
          oauthClientId: "drive-exporter-demo",
          scopes: ["drive.readonly", "admin.directory.user.readonly"],
        },
        riskScore: 86,
        vendor: "Internal",
      },
    }),
    prisma.externalApp.upsert({
      where: { id: "app_demo_salesbot" },
      update: {
        category: "sales",
        name: "Salesbot Assistant",
        rawMetadata: { oauthClientId: "salesbot-demo", scopes: ["contacts.read"] },
        riskScore: 58,
        vendor: "Example Labs",
      },
      create: {
        id: "app_demo_salesbot",
        category: "sales",
        connectorAccountId: connectorAccount.id,
        externalId: "salesbot-demo",
        homepageUrl: "https://example.com/salesbot",
        name: "Salesbot Assistant",
        organizationId: organization.id,
        rawMetadata: { oauthClientId: "salesbot-demo", scopes: ["contacts.read"] },
        riskScore: 58,
        vendor: "Example Labs",
      },
    }),
  ]);

  const [notionRead, driveRead, driveAdmin, salesbotContacts] = await Promise.all([
    prisma.appPermission.upsert({
      where: { id: ids.permissionNotionRead },
      update: {
        category: "content",
        displayName: "Read workspace content",
        rawMetadata: { scope: "read_content" },
        sensitivity: "medium",
      },
      create: {
        id: ids.permissionNotionRead,
        category: "content",
        displayName: "Read workspace content",
        externalAppId: notionApp.id,
        key: "read_content",
        organizationId: organization.id,
        rawMetadata: { scope: "read_content" },
        scanId: scan.id,
        sensitivity: "medium",
      },
    }),
    prisma.appPermission.upsert({
      where: { id: ids.permissionDriveRead },
      update: {
        category: "files",
        displayName: "Read Drive files",
        rawMetadata: { scope: "drive.readonly" },
        sensitivity: "high",
      },
      create: {
        id: ids.permissionDriveRead,
        category: "files",
        displayName: "Read Drive files",
        externalAppId: driveApp.id,
        key: "drive.readonly",
        organizationId: organization.id,
        rawMetadata: { scope: "drive.readonly" },
        scanId: scan.id,
        sensitivity: "high",
      },
    }),
    prisma.appPermission.upsert({
      where: { id: ids.permissionDriveAdmin },
      update: {
        category: "directory",
        displayName: "Read directory users",
        rawMetadata: { scope: "admin.directory.user.readonly" },
        sensitivity: "critical",
      },
      create: {
        id: ids.permissionDriveAdmin,
        category: "directory",
        displayName: "Read directory users",
        externalAppId: driveApp.id,
        key: "admin.directory.user.readonly",
        organizationId: organization.id,
        rawMetadata: { scope: "admin.directory.user.readonly" },
        scanId: scan.id,
        sensitivity: "critical",
      },
    }),
    prisma.appPermission.upsert({
      where: { id: ids.permissionSalesbotContacts },
      update: {
        category: "contacts",
        displayName: "Read CRM contacts",
        rawMetadata: { scope: "contacts.read" },
        sensitivity: "medium",
      },
      create: {
        id: ids.permissionSalesbotContacts,
        category: "contacts",
        displayName: "Read CRM contacts",
        externalAppId: salesbotApp.id,
        key: "contacts.read",
        organizationId: organization.id,
        rawMetadata: { scope: "contacts.read" },
        scanId: scan.id,
        sensitivity: "medium",
      },
    }),
  ]);

  await Promise.all([
    prisma.appUserGrant.upsert({
      where: { id: ids.grantNotion },
      update: {
        rawMetadata: { lastUsedAt: "2026-05-16T10:00:00.000Z" },
        userDisplayName: "Demo User",
        userEmail: user.email,
      },
      create: {
        id: ids.grantNotion,
        appPermissionId: notionRead.id,
        externalAppId: notionApp.id,
        externalUserId: "demo-user",
        grantType: "oauth_scope",
        organizationId: organization.id,
        rawMetadata: { lastUsedAt: "2026-05-16T10:00:00.000Z" },
        scanId: scan.id,
        userDisplayName: "Demo User",
        userEmail: user.email,
      },
    }),
    prisma.appUserGrant.upsert({
      where: { id: ids.grantDrive },
      update: {
        rawMetadata: { grantedBy: "admin@example.com", lastUsedAt: "2026-05-17T08:15:00.000Z" },
        userDisplayName: "Automation Owner",
        userEmail: "automation.owner@example.com",
      },
      create: {
        id: ids.grantDrive,
        appPermissionId: driveAdmin.id,
        externalAppId: driveApp.id,
        externalUserId: "automation-owner",
        grantType: "oauth_scope",
        organizationId: organization.id,
        rawMetadata: { grantedBy: "admin@example.com", lastUsedAt: "2026-05-17T08:15:00.000Z" },
        scanId: scan.id,
        userDisplayName: "Automation Owner",
        userEmail: "automation.owner@example.com",
      },
    }),
    prisma.appUserGrant.upsert({
      where: { id: ids.grantSalesbot },
      update: {
        rawMetadata: { lastUsedAt: "2025-09-01T12:00:00.000Z" },
        userDisplayName: "Former Seller",
        userEmail: "former.seller@example.com",
      },
      create: {
        id: ids.grantSalesbot,
        appPermissionId: salesbotContacts.id,
        externalAppId: salesbotApp.id,
        externalUserId: "former-seller",
        grantType: "oauth_scope",
        organizationId: organization.id,
        rawMetadata: { lastUsedAt: "2025-09-01T12:00:00.000Z" },
        scanId: scan.id,
        userDisplayName: "Former Seller",
        userEmail: "former.seller@example.com",
      },
    }),
  ]);

  await Promise.all([
    prisma.riskFinding.upsert({
      where: { id: ids.findingCritical },
      update: {
        description: "The app can read all Drive files and exports data to an unverified endpoint.",
        evidence: {
          destination: "https://example.com/drive-exporter",
          scopes: ["drive.readonly", "admin.directory.user.readonly"],
        },
        remediation: {
          action: "Block until owner confirms business need and export destination.",
        },
        severity: RiskSeverity.CRITICAL,
        status: RiskFindingStatus.OPEN,
        title: "High-scope file exporter needs review",
      },
      create: {
        id: ids.findingCritical,
        appPermissionId: driveRead.id,
        description: "The app can read all Drive files and exports data to an unverified endpoint.",
        evidence: {
          destination: "https://example.com/drive-exporter",
          scopes: ["drive.readonly", "admin.directory.user.readonly"],
        },
        externalAppId: driveApp.id,
        organizationId: organization.id,
        remediation: {
          action: "Block until owner confirms business need and export destination.",
        },
        scanId: scan.id,
        severity: RiskSeverity.CRITICAL,
        status: RiskFindingStatus.OPEN,
        title: "High-scope file exporter needs review",
      },
    }),
    prisma.riskFinding.upsert({
      where: { id: ids.findingHigh },
      update: {
        description: "The app has directory read access in addition to file access.",
        evidence: { scope: "admin.directory.user.readonly" },
        remediation: { action: "Split directory access into a narrower service account." },
        severity: RiskSeverity.HIGH,
        status: RiskFindingStatus.OPEN,
        title: "Directory read scope combined with file access",
      },
      create: {
        id: ids.findingHigh,
        appPermissionId: driveAdmin.id,
        description: "The app has directory read access in addition to file access.",
        evidence: { scope: "admin.directory.user.readonly" },
        externalAppId: driveApp.id,
        organizationId: organization.id,
        remediation: { action: "Split directory access into a narrower service account." },
        scanId: scan.id,
        severity: RiskSeverity.HIGH,
        status: RiskFindingStatus.OPEN,
        title: "Directory read scope combined with file access",
      },
    }),
    prisma.riskFinding.upsert({
      where: { id: ids.findingMedium },
      update: {
        description: "A grant remains assigned to an inactive external user.",
        evidence: { lastUsedAt: "2025-09-01T12:00:00.000Z" },
        remediation: { action: "Remove the grant or confirm the user is active." },
        severity: RiskSeverity.MEDIUM,
        status: RiskFindingStatus.ACKNOWLEDGED,
        title: "Inactive user retains app grant",
      },
      create: {
        id: ids.findingMedium,
        appPermissionId: salesbotContacts.id,
        appUserGrantId: ids.grantSalesbot,
        description: "A grant remains assigned to an inactive external user.",
        evidence: { lastUsedAt: "2025-09-01T12:00:00.000Z" },
        externalAppId: salesbotApp.id,
        organizationId: organization.id,
        remediation: { action: "Remove the grant or confirm the user is active." },
        scanId: scan.id,
        severity: RiskSeverity.MEDIUM,
        status: RiskFindingStatus.ACKNOWLEDGED,
        title: "Inactive user retains app grant",
      },
    }),
  ]);

  await Promise.all([
    prisma.agentPassport.upsert({
      where: { id: ids.passportNotion },
      update: {
        businessPurpose: "Knowledge management assistant for the demo workspace.",
        dataAccessLevel: "workspace_content",
        owner: user.email,
        status: AgentPassportStatus.APPROVED,
      },
      create: {
        id: ids.passportNotion,
        approvedAt: new Date("2026-05-17T12:10:00.000Z"),
        approvedByUserId: user.id,
        businessPurpose: "Knowledge management assistant for the demo workspace.",
        dataAccessLevel: "workspace_content",
        externalAppId: notionApp.id,
        organizationId: organization.id,
        owner: user.email,
        status: AgentPassportStatus.APPROVED,
      },
    }),
    prisma.agentPassport.upsert({
      where: { id: ids.passportDrive },
      update: {
        businessPurpose: "Exports Drive inventory for analytics.",
        dataAccessLevel: "all_drive_files_and_directory",
        owner: "automation.owner@example.com",
        reviewNotes: "Needs owner confirmation before approval.",
        status: AgentPassportStatus.NEEDS_REVIEW,
      },
      create: {
        id: ids.passportDrive,
        businessPurpose: "Exports Drive inventory for analytics.",
        dataAccessLevel: "all_drive_files_and_directory",
        externalAppId: driveApp.id,
        organizationId: organization.id,
        owner: "automation.owner@example.com",
        reviewNotes: "Needs owner confirmation before approval.",
        status: AgentPassportStatus.NEEDS_REVIEW,
      },
    }),
    prisma.agentPassport.upsert({
      where: { id: ids.passportSalesbot },
      update: {
        businessPurpose: "Sales contact assistant.",
        dataAccessLevel: "crm_contacts",
        owner: "sales-ops@example.com",
        reviewNotes: "Blocked pending inactive user cleanup.",
        status: AgentPassportStatus.BLOCKED,
      },
      create: {
        id: ids.passportSalesbot,
        businessPurpose: "Sales contact assistant.",
        dataAccessLevel: "crm_contacts",
        externalAppId: salesbotApp.id,
        organizationId: organization.id,
        owner: "sales-ops@example.com",
        reviewNotes: "Blocked pending inactive user cleanup.",
        status: AgentPassportStatus.BLOCKED,
      },
    }),
  ]);

  await prisma.report.upsert({
    where: { id: ids.report },
    update: {
      generatedAt: new Date("2026-05-17T12:15:00.000Z"),
      status: ReportStatus.GENERATED,
      summary: {
        apps: 3,
        findings: {
          critical: 1,
          high: 1,
          medium: 1,
        },
      },
      title: "Demo SaaS Inventory Report",
    },
    create: {
      id: ids.report,
      generatedAt: new Date("2026-05-17T12:15:00.000Z"),
      organizationId: organization.id,
      scanId: scan.id,
      status: ReportStatus.GENERATED,
      summary: {
        apps: 3,
        findings: {
          critical: 1,
          high: 1,
          medium: 1,
        },
      },
      title: "Demo SaaS Inventory Report",
    },
  });

  await Promise.all([
    prisma.auditEvent.upsert({
      where: { id: "audit_demo_connector_connected" },
      update: {
        metadata: { provider: ConnectorProvider.MOCK },
      },
      create: {
        id: "audit_demo_connector_connected",
        action: "connector.connected",
        entityId: connectorAccount.id,
        entityType: "ConnectorAccount",
        metadata: { provider: ConnectorProvider.MOCK },
        organizationId: organization.id,
        userId: user.id,
      },
    }),
    prisma.auditEvent.upsert({
      where: { id: "audit_demo_scan_completed" },
      update: {
        metadata: { appCount: 3, findingCount: 3 },
      },
      create: {
        id: "audit_demo_scan_completed",
        action: "scan.completed",
        entityId: scan.id,
        entityType: "Scan",
        metadata: { appCount: 3, findingCount: 3 },
        organizationId: organization.id,
        userId: user.id,
      },
    }),
  ]);

  console.log(`Seeded ${organization.name} with 3 external apps.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
