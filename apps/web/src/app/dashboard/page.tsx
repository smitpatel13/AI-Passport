import { prisma, summarizeSeverityCounts } from "@ai-passport/db";
import Link from "next/link";
import { appAiDetected, metadataNumber } from "../../lib/dashboard-data";
import { requireActiveOrganizationId } from "../../lib/organizations";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "Not yet";
}

export default async function DashboardPage() {
  const organizationId = await requireActiveOrganizationId();
  const [apps, findings, latestScan] = await Promise.all([
    prisma.externalApp.findMany({
      include: {
        passport: true,
      },
      where: { organizationId },
    }),
    prisma.riskFinding.findMany({
      select: { severity: true },
      where: { organizationId },
    }),
    prisma.scan.findFirst({
      include: {
        connectorAccount: true,
      },
      orderBy: { createdAt: "desc" },
      where: { organizationId },
    }),
  ]);
  const severityCounts = summarizeSeverityCounts(findings);
  const aiToolCount = apps.filter(appAiDetected).length;
  const unownedApps = apps.filter(
    (app) => !app.passport?.owner || app.passport.owner.trim().length === 0,
  ).length;
  const metadataAppCount = metadataNumber(latestScan?.rawMetadata, "appCount");
  const metadataFindingCount = metadataNumber(latestScan?.rawMetadata, "findingCount");

  return (
    <section className="dashboard-section" aria-labelledby="dashboard-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Tenant overview</p>
          <h1 id="dashboard-title">Dashboard</h1>
        </div>
      </div>

      <dl className="metric-grid">
        <div>
          <dt>Total AI tools found</dt>
          <dd>{aiToolCount}</dd>
        </div>
        <div>
          <dt>Total high-risk findings</dt>
          <dd>{severityCounts.HIGH}</dd>
        </div>
        <div>
          <dt>Total critical findings</dt>
          <dd>{severityCounts.CRITICAL}</dd>
        </div>
        <div>
          <dt>Unowned apps</dt>
          <dd>{unownedApps}</dd>
        </div>
        <div>
          <dt>Last scan status</dt>
          <dd>{latestScan?.status ?? "No scan"}</dd>
        </div>
        <div>
          <dt>Last scan completed</dt>
          <dd>{formatDate(latestScan?.completedAt ?? null)}</dd>
        </div>
      </dl>

      {latestScan ? (
        <div className="scan-result-panel">
          <div>
            <p className="eyebrow">Last scan result</p>
            <h2>{latestScan.connectorAccount.displayName}</h2>
            <p>
              {metadataAppCount ?? apps.length} apps and {metadataFindingCount ?? findings.length}{" "}
              findings from the latest local scan.
            </p>
          </div>
          <dl className="scan-details">
            <div>
              <dt>Started</dt>
              <dd>{formatDate(latestScan.startedAt)}</dd>
            </div>
            <div>
              <dt>Completed</dt>
              <dd>{formatDate(latestScan.completedAt)}</dd>
            </div>
            <div>
              <dt>Connector</dt>
              <dd>{latestScan.connectorAccount.provider}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{latestScan.status}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="empty-state">
          <h2>No scan results yet</h2>
          <p>No local inventory has been collected for this organization.</p>
          <Link className="button-secondary compact" href="/dashboard/connectors">
            Open connectors
          </Link>
        </div>
      )}
    </section>
  );
}
