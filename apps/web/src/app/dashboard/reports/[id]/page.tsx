import type {
  ExecutiveReport,
  GeneratedReport,
  JsonValue,
  TechnicalReport,
} from "@ai-passport/core";
import { reportDisclaimer } from "@ai-passport/core";
import { prisma } from "@ai-passport/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganizationId } from "../../../../lib/organizations";

export const dynamic = "force-dynamic";

interface ReportDetailPageProps {
  params: {
    id: string;
  };
}

function formatDate(value: Date | string | null | undefined): string {
  if (!value) {
    return "Not available";
  }

  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function parseReport(summary: unknown): GeneratedReport | null {
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
    return null;
  }

  const reportType = (summary as Record<string, unknown>).reportType;
  return reportType === "EXECUTIVE" || reportType === "TECHNICAL"
    ? (summary as unknown as GeneratedReport)
    : null;
}

function jsonSummary(value: JsonValue): string {
  if (typeof value === "string") {
    return value;
  }

  return JSON.stringify(value, null, 2);
}

function ExecutiveReportView({ report }: { report: ExecutiveReport }) {
  return (
    <div className="report-body">
      <section className="report-section">
        <h2>Summary Counts</h2>
        <dl className="metric-grid">
          <div>
            <dt>Total apps</dt>
            <dd>{report.summaryCounts.totalApps}</dd>
          </div>
          <div>
            <dt>AI tools found</dt>
            <dd>{report.summaryCounts.totalAiTools}</dd>
          </div>
          <div>
            <dt>High-risk findings</dt>
            <dd>{report.summaryCounts.highRiskFindings}</dd>
          </div>
          <div>
            <dt>Critical findings</dt>
            <dd>{report.summaryCounts.criticalFindings}</dd>
          </div>
          <div>
            <dt>Unowned apps</dt>
            <dd>{report.summaryCounts.unownedApps}</dd>
          </div>
        </dl>
      </section>

      <section className="report-section">
        <h2>Top Risks</h2>
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>App</th>
                <th>Risk score</th>
                <th>Severity</th>
                <th>Findings</th>
                <th>Owner</th>
              </tr>
            </thead>
            <tbody>
              {report.topRisks.map((risk) => (
                <tr key={`${risk.name}-${risk.riskScore}`}>
                  <td>{risk.name}</td>
                  <td>{risk.riskScore}</td>
                  <td>{risk.severity}</td>
                  <td>{risk.findingCount}</td>
                  <td>{risk.owner ?? "Unassigned"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="report-section">
        <h2>AI Tools Found</h2>
        {report.aiToolsFound.length === 0 ? (
          <p>No AI tools were detected in this report.</p>
        ) : (
          <ul>
            {report.aiToolsFound.map((tool) => (
              <li key={tool.name}>
                {tool.name} ({tool.vendor ?? "Unknown vendor"}) - {tool.severity}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="report-section">
        <h2>High and Critical Findings</h2>
        <ul>
          {report.highCriticalFindings.map((finding) => (
            <li key={`${finding.title}-${finding.affectedAppName}`}>
              <strong>{finding.severity}</strong> {finding.title}
              {finding.affectedAppName ? ` - ${finding.affectedAppName}` : ""}
            </li>
          ))}
        </ul>
      </section>

      <section className="report-section">
        <h2>Unowned Apps</h2>
        {report.unownedApps.length === 0 ? (
          <p>No unowned apps were found.</p>
        ) : (
          <ul>
            {report.unownedApps.map((app) => (
              <li key={app.name}>
                {app.name} - {app.severity} ({app.riskScore})
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="report-section">
        <h2>Top 10 Recommended Actions</h2>
        <ol>
          {report.topRecommendedActions.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ol>
      </section>

      <section className="report-section">
        <h2>Next-Step Remediation Plan</h2>
        <ol>
          {report.nextStepRemediationPlan.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function TechnicalReportView({ report }: { report: TechnicalReport }) {
  return (
    <div className="report-body">
      <section className="report-section">
        <h2>Connector Sources and Timestamps</h2>
        <dl className="scan-details">
          <div>
            <dt>Sources</dt>
            <dd>{report.connectorSources.join(", ") || "None"}</dd>
          </div>
          <div>
            <dt>Generated</dt>
            <dd>{formatDate(report.generatedAt)}</dd>
          </div>
          <div>
            <dt>Scan status</dt>
            <dd>{report.scan.status}</dd>
          </div>
          <div>
            <dt>Scan completed</dt>
            <dd>{formatDate(report.scan.completedAt)}</dd>
          </div>
        </dl>
      </section>

      <section className="report-section">
        <h2>Inventory</h2>
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>App</th>
                <th>Vendor/domain</th>
                <th>Connector source</th>
                <th>AI detected</th>
                <th>Risk score</th>
                <th>Severity</th>
                <th>Owner/status</th>
              </tr>
            </thead>
            <tbody>
              {report.inventory.map((app) => (
                <tr key={`${app.name}-${app.connectorSource}-summary`}>
                  <td>{app.name}</td>
                  <td>
                    {app.vendor ?? "Unknown"}
                    <span className="muted-line">{app.domain}</span>
                  </td>
                  <td>{app.connectorSource}</td>
                  <td>{app.aiDetected ? "Yes" : "No"}</td>
                  <td>{app.riskScore}</td>
                  <td>{app.severity}</td>
                  <td>
                    {app.owner ?? "Unassigned"}
                    <span className="muted-line">{app.passportStatus ?? "UNREVIEWED"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {report.inventory.map((app) => (
          <article className="technical-app" key={`${app.name}-${app.connectorSource}`}>
            <h3>
              {app.name}{" "}
              <span className={`badge severity-${app.severity.toLowerCase()}`}>{app.severity}</span>
            </h3>
            <dl className="scan-details">
              <div>
                <dt>Vendor/domain</dt>
                <dd>
                  {app.vendor ?? "Unknown"} / {app.domain}
                </dd>
              </div>
              <div>
                <dt>Connector source</dt>
                <dd>{app.connectorSource}</dd>
              </div>
              <div>
                <dt>Risk score</dt>
                <dd>{app.riskScore}</dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>{app.owner ?? "Unassigned"}</dd>
              </div>
            </dl>

            <h4>Permissions and Scopes</h4>
            {app.permissions.length === 0 ? (
              <p>No permissions captured.</p>
            ) : (
              <ul>
                {app.permissions.map((permission) => (
                  <li key={permission.key}>
                    <strong>{permission.displayName}</strong> ({permission.key}) - scopes:{" "}
                    {permission.scopes.join(", ") || "none"}; access:{" "}
                    {permission.access.join(", ") || "unknown"}
                  </li>
                ))}
              </ul>
            )}

            <h4>User Grants</h4>
            {app.userGrants.length === 0 ? (
              <p>No grants captured.</p>
            ) : (
              <ul>
                {app.userGrants.map((grant) => (
                  <li key={`${grant.externalUserId}-${grant.grantType}`}>
                    {grant.userEmail ?? grant.userDisplayName ?? grant.externalUserId} -{" "}
                    {grant.grantType}; scopes: {grant.scopes.join(", ") || "none"}
                  </li>
                ))}
              </ul>
            )}

            <h4>Findings and Risk Signals</h4>
            {app.findings.length === 0 ? (
              <p>No findings linked to this app.</p>
            ) : (
              <ul>
                {app.findings.map((finding) => (
                  <li key={finding.id}>
                    <strong>{finding.severity}</strong> {finding.title}: {finding.description}
                    <pre>{JSON.stringify(finding.riskSignals, null, 2)}</pre>
                  </li>
                ))}
              </ul>
            )}

            <h4>Raw Metadata Summary</h4>
            <pre>{jsonSummary(app.rawMetadataSummary)}</pre>
          </article>
        ))}
      </section>

      <section className="report-section">
        <h2>All Findings</h2>
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>Severity</th>
                <th>Title</th>
                <th>App</th>
                <th>Status</th>
                <th>Recommended action</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {report.findings.map((finding) => (
                <tr key={finding.id}>
                  <td>{finding.severity}</td>
                  <td>{finding.title}</td>
                  <td>{finding.affectedAppName ?? "Unknown app"}</td>
                  <td>{finding.status}</td>
                  <td className="wrap-cell">{finding.recommendedAction}</td>
                  <td>{formatDate(finding.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default async function ReportDetailPage({ params }: ReportDetailPageProps) {
  const organizationId = await requireActiveOrganizationId();
  const savedReport = await prisma.report.findFirst({
    include: {
      scan: true,
    },
    where: {
      id: params.id,
      organizationId,
    },
  });

  if (!savedReport) {
    notFound();
  }

  const report = parseReport(savedReport.summary);

  if (!report) {
    notFound();
  }

  return (
    <section className="dashboard-section wide print-report" aria-labelledby="report-title">
      <div className="section-heading print-hidden">
        <div>
          <p className="eyebrow">Saved report</p>
          <h1 id="report-title">{savedReport.title}</h1>
        </div>
        <Link className="button-secondary" href="/dashboard/reports">
          Back
        </Link>
      </div>

      <article className="report-document">
        <header className="report-header">
          <p className="eyebrow">{report.reportType} report</p>
          <h1>{report.title}</h1>
          <p>{report.organizationName}</p>
          <p>Generated {formatDate(savedReport.generatedAt ?? report.generatedAt)}</p>
          <p>Status: {savedReport.status}</p>
          <p className="report-disclaimer">{reportDisclaimer}</p>
        </header>

        {report.reportType === "EXECUTIVE" ? (
          <ExecutiveReportView report={report} />
        ) : (
          <TechnicalReportView report={report} />
        )}
      </article>
    </section>
  );
}
