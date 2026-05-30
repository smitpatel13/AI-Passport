import { prisma, RiskFindingStatus, RiskSeverity } from "@ai-passport/db";
import Link from "next/link";
import {
  appAiDetected,
  appConnectorSource,
  metadataString,
  selectedFindingFilters,
} from "../../../lib/dashboard-data";
import { requireActiveOrganizationId } from "../../../lib/organizations";

export const dynamic = "force-dynamic";

interface FindingsPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value);
}

function firstSearchParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function matchesAiFilter(aiDetected: boolean, filter: string): boolean {
  return filter === "all" || String(aiDetected) === filter;
}

function findingSource(finding: Awaited<ReturnType<typeof getFindings>>[number]): string {
  return finding.externalApp ? appConnectorSource(finding.externalApp) : "Unknown source";
}

async function getFindings(organizationId: string) {
  return prisma.riskFinding.findMany({
    include: {
      externalApp: {
        include: {
          connectorAccount: true,
        },
      },
    },
    orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
    where: { organizationId },
  });
}

export default async function FindingsPage({ searchParams = {} }: FindingsPageProps) {
  const organizationId = await requireActiveOrganizationId();
  const filters = selectedFindingFilters(searchParams);
  const appId = firstSearchParam(searchParams.appId);
  const findings = await getFindings(organizationId);
  const connectorSources = [...new Set(findings.map(findingSource))].sort();
  const filteredFindings = findings.filter((finding) => {
    const aiDetected = finding.externalApp ? appAiDetected(finding.externalApp) : false;
    const source = findingSource(finding);

    return (
      (!appId || finding.externalAppId === appId) &&
      matchesAiFilter(aiDetected, filters.aiDetected) &&
      (filters.connectorSource === "all" || source === filters.connectorSource) &&
      (filters.severity === "all" || finding.severity === filters.severity) &&
      (filters.status === "all" || finding.status === filters.status)
    );
  });

  return (
    <section className="dashboard-section wide" aria-labelledby="findings-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Risk findings</p>
          <h1 id="findings-title">Findings</h1>
        </div>
      </div>

      <form className="filter-bar" action="/dashboard/findings">
        {appId ? <input name="appId" type="hidden" value={appId} /> : null}
        <label>
          Severity
          <select name="severity" defaultValue={filters.severity}>
            <option value="all">All</option>
            {Object.values(RiskSeverity).map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
        </label>
        <label>
          AI detected
          <select name="aiDetected" defaultValue={filters.aiDetected}>
            <option value="all">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </label>
        <label>
          Connector source
          <select name="connectorSource" defaultValue={filters.connectorSource}>
            <option value="all">All</option>
            {connectorSources.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={filters.status}>
            <option value="all">All</option>
            {Object.values(RiskFindingStatus).map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <div className="filter-actions">
          <button className="button-primary compact" type="submit">
            Apply
          </button>
          <Link className="button-secondary compact" href="/dashboard/findings">
            Reset
          </Link>
        </div>
      </form>

      {findings.length === 0 ? (
        <div className="empty-state">
          <h2>No findings yet</h2>
          <p>No risk findings have been generated for this organization.</p>
        </div>
      ) : filteredFindings.length === 0 ? (
        <div className="empty-state">
          <h2>No matching findings</h2>
          <p>No finding rows match the selected filters.</p>
        </div>
      ) : (
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>Severity</th>
                <th>Title</th>
                <th>Affected app</th>
                <th>Explanation</th>
                <th>Recommended action</th>
                <th>Status</th>
                <th>Created date</th>
              </tr>
            </thead>
            <tbody>
              {filteredFindings.map((finding) => {
                const recommendedAction =
                  metadataString(finding.remediation, "recommendedAction") ??
                  "Review this finding.";

                return (
                  <tr key={finding.id}>
                    <td>
                      <span className={`badge severity-${finding.severity.toLowerCase()}`}>
                        {finding.severity}
                      </span>
                    </td>
                    <td>
                      <strong>{finding.title}</strong>
                    </td>
                    <td>{finding.externalApp?.name ?? "Unknown app"}</td>
                    <td className="wrap-cell">{finding.description}</td>
                    <td className="wrap-cell">{recommendedAction}</td>
                    <td>{finding.status}</td>
                    <td>{formatDate(finding.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
