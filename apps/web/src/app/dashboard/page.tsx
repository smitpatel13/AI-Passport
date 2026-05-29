import { prisma, summarizeSeverityCounts } from "@ai-passport/db";
import { requireActiveOrganizationId } from "../../lib/organizations";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "Not yet";
}

function metadataNumber(value: unknown, key: string): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "number" ? candidate : null;
}

export default async function DashboardPage() {
  const organizationId = await requireActiveOrganizationId();
  const latestScan = await prisma.scan.findFirst({
    include: {
      connectorAccount: true,
    },
    orderBy: { createdAt: "desc" },
    where: { organizationId },
  });
  const [appCount, latestScanFindings, openFindingCount] = await Promise.all([
    prisma.externalApp.count({ where: { organizationId } }),
    latestScan
      ? prisma.riskFinding.findMany({
          select: { severity: true },
          where: {
            organizationId,
            scanId: latestScan.id,
          },
        })
      : [],
    prisma.riskFinding.count({ where: { organizationId, status: "OPEN" } }),
  ]);
  const severityCounts = summarizeSeverityCounts(latestScanFindings);
  const metadataAppCount = metadataNumber(latestScan?.rawMetadata, "appCount");
  const metadataFindingCount = metadataNumber(latestScan?.rawMetadata, "findingCount");
  const metadataMaxRiskScore = metadataNumber(latestScan?.rawMetadata, "maxRiskScore");

  return (
    <section className="dashboard-section" aria-labelledby="dashboard-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Scan summary</p>
          <h1 id="dashboard-title">Dashboard</h1>
        </div>
      </div>

      <dl className="status-grid">
        <div>
          <dt>Apps inventoried</dt>
          <dd>{metadataAppCount ?? appCount}</dd>
        </div>
        <div>
          <dt>Findings in last scan</dt>
          <dd>{metadataFindingCount ?? latestScanFindings.length}</dd>
        </div>
        <div>
          <dt>Open findings</dt>
          <dd>{openFindingCount}</dd>
        </div>
        <div>
          <dt>Highest app risk</dt>
          <dd>{metadataMaxRiskScore ?? "No score"}</dd>
        </div>
      </dl>

      <div className="scan-result-panel">
        <div>
          <p className="eyebrow">Last scan result</p>
          <h2>{latestScan?.status ?? "No scan has run"}</h2>
          <p>
            {latestScan
              ? `${latestScan.connectorAccount.displayName} created ${formatDate(latestScan.createdAt)}.`
              : "No local inventory has been collected yet."}
          </p>
        </div>
        <dl className="scan-details">
          <div>
            <dt>Started</dt>
            <dd>{formatDate(latestScan?.startedAt ?? null)}</dd>
          </div>
          <div>
            <dt>Completed</dt>
            <dd>{formatDate(latestScan?.completedAt ?? null)}</dd>
          </div>
          <div>
            <dt>Critical</dt>
            <dd>{severityCounts.CRITICAL}</dd>
          </div>
          <div>
            <dt>High</dt>
            <dd>{severityCounts.HIGH}</dd>
          </div>
          <div>
            <dt>Medium</dt>
            <dd>{severityCounts.MEDIUM}</dd>
          </div>
          <div>
            <dt>Low</dt>
            <dd>{severityCounts.LOW}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
