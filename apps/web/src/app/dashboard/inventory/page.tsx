import { AgentPassportStatus, prisma } from "@ai-passport/db";
import Link from "next/link";
import {
  appAiDetected,
  appConnectorSource,
  appDomain,
  appRiskSeverity,
  selectedInventoryFilters,
} from "../../../lib/dashboard-data";
import { requireActiveOrganizationId } from "../../../lib/organizations";

export const dynamic = "force-dynamic";

const severityOptions = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

interface InventoryPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

function matchesAiFilter(aiDetected: boolean, filter: string): boolean {
  return filter === "all" || String(aiDetected) === filter;
}

function statusForApp(app: {
  passport: { status: AgentPassportStatus; owner: string | null } | null;
}) {
  return app.passport?.status ?? "UNREVIEWED";
}

export default async function InventoryPage({ searchParams = {} }: InventoryPageProps) {
  const organizationId = await requireActiveOrganizationId();
  const filters = selectedInventoryFilters(searchParams);
  const apps = await prisma.externalApp.findMany({
    include: {
      connectorAccount: true,
      passport: true,
      permissions: true,
      userGrants: true,
    },
    orderBy: [{ riskScore: "desc" }, { name: "asc" }],
    where: { organizationId },
  });
  const connectorSources = [...new Set(apps.map(appConnectorSource))].sort();
  const filteredApps = apps.filter((app) => {
    const aiDetected = appAiDetected(app);
    const source = appConnectorSource(app);
    const severity = appRiskSeverity(app);
    const status = statusForApp(app);

    return (
      matchesAiFilter(aiDetected, filters.aiDetected) &&
      (filters.connectorSource === "all" || source === filters.connectorSource) &&
      (filters.severity === "all" || severity === filters.severity) &&
      (filters.status === "all" || status === filters.status)
    );
  });

  return (
    <section className="dashboard-section wide" aria-labelledby="inventory-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Application inventory</p>
          <h1 id="inventory-title">Inventory</h1>
        </div>
      </div>

      <form className="filter-bar" action="/dashboard/inventory">
        <label>
          Severity
          <select name="severity" defaultValue={filters.severity}>
            <option value="all">All</option>
            {severityOptions.map((severity) => (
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
            <option value="UNREVIEWED">UNREVIEWED</option>
            {Object.values(AgentPassportStatus).map((status) => (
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
          <Link className="button-secondary compact" href="/dashboard/inventory">
            Reset
          </Link>
        </div>
      </form>

      {apps.length === 0 ? (
        <div className="empty-state">
          <h2>No inventory yet</h2>
          <p>No applications have been collected for this organization.</p>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="empty-state">
          <h2>No matching apps</h2>
          <p>No inventory rows match the selected filters.</p>
        </div>
      ) : (
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>App name</th>
                <th>Vendor/domain</th>
                <th>Connector source</th>
                <th>AI detected</th>
                <th>Users/grants count</th>
                <th>Permissions count</th>
                <th>Risk score</th>
                <th>Severity</th>
                <th>Owner/passport status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredApps.map((app) => {
                const aiDetected = appAiDetected(app);
                const severity = appRiskSeverity(app);
                const uniqueUsers = new Set(app.userGrants.map((grant) => grant.externalUserId));
                const passportStatus = statusForApp(app);

                return (
                  <tr key={app.id}>
                    <td>
                      <strong>{app.name}</strong>
                    </td>
                    <td>
                      {app.vendor ?? "Unknown vendor"}
                      <span className="muted-line">{appDomain(app)}</span>
                    </td>
                    <td>{appConnectorSource(app)}</td>
                    <td>
                      <span className={aiDetected ? "badge badge-info" : "badge"}>
                        {aiDetected ? "Yes" : "No"}
                      </span>
                    </td>
                    <td>
                      {uniqueUsers.size}/{app.userGrants.length}
                    </td>
                    <td>{app.permissions.length}</td>
                    <td>{app.riskScore}</td>
                    <td>
                      <span className={`badge severity-${severity.toLowerCase()}`}>{severity}</span>
                    </td>
                    <td>
                      {app.passport?.owner ?? "Unassigned"}
                      <span className="muted-line">{passportStatus}</span>
                    </td>
                    <td>
                      <div className="table-actions">
                        {app.passport ? (
                          <Link
                            className="table-action-link"
                            href={`/dashboard/passports/${app.passport.id}`}
                          >
                            Passport
                          </Link>
                        ) : (
                          <Link
                            className="table-action-link"
                            href={`/dashboard/passports/new?externalAppId=${app.id}`}
                          >
                            Create passport
                          </Link>
                        )}
                        <Link
                          className="table-action-link"
                          href={`/dashboard/findings?appId=${app.id}`}
                        >
                          Findings
                        </Link>
                      </div>
                    </td>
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
