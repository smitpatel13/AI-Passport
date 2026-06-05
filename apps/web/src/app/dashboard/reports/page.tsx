import { prisma } from "@ai-passport/db";
import Link from "next/link";
import { requireActiveOrganizationId } from "../../../lib/organizations";
import { generateExecutiveReportAction, generateTechnicalReportAction } from "./actions";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "Not generated";
}

function reportType(summary: unknown): string {
  if (!summary || typeof summary !== "object" || Array.isArray(summary)) {
    return "UNKNOWN";
  }

  const candidate = (summary as Record<string, unknown>).reportType;
  return typeof candidate === "string" ? candidate : "UNKNOWN";
}

export default async function ReportsPage() {
  const organizationId = await requireActiveOrganizationId();
  const [reports, latestScan] = await Promise.all([
    prisma.report.findMany({
      include: {
        scan: true,
      },
      orderBy: { createdAt: "desc" },
      where: { organizationId },
    }),
    prisma.scan.findFirst({
      orderBy: { createdAt: "desc" },
      where: { organizationId },
    }),
  ]);

  return (
    <section className="dashboard-section wide" aria-labelledby="reports-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Generated outputs</p>
          <h1 id="reports-title">Reports</h1>
        </div>
        <div className="report-actions">
          <form action={generateExecutiveReportAction}>
            <button className="button-primary" type="submit" disabled={!latestScan}>
              Generate Executive Report
            </button>
          </form>
          <form action={generateTechnicalReportAction}>
            <button className="button-secondary" type="submit" disabled={!latestScan}>
              Generate Technical Report
            </button>
          </form>
        </div>
      </div>

      <dl className="metric-grid">
        <div>
          <dt>Saved reports</dt>
          <dd>{reports.length}</dd>
        </div>
        <div>
          <dt>Latest scan status</dt>
          <dd>{latestScan?.status ?? "No scan"}</dd>
        </div>
        <div>
          <dt>Latest scan completed</dt>
          <dd>{formatDate(latestScan?.completedAt ?? null)}</dd>
        </div>
      </dl>

      {!latestScan ? (
        <div className="empty-state">
          <h2>No scan available</h2>
          <p>Run a scan before generating executive or technical reports.</p>
          <Link className="button-secondary compact" href="/dashboard/connectors">
            Open connectors
          </Link>
        </div>
      ) : reports.length === 0 ? (
        <div className="empty-state">
          <h2>No reports yet</h2>
          <p>Generate an executive or technical report from the latest scan.</p>
        </div>
      ) : (
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Status</th>
                <th>Generated</th>
                <th>Scan</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id}>
                  <td>
                    <strong>{report.title}</strong>
                  </td>
                  <td>{reportType(report.summary)}</td>
                  <td>{report.status}</td>
                  <td>{formatDate(report.generatedAt)}</td>
                  <td>
                    {report.scan.status}
                    <span className="muted-line">{formatDate(report.scan.completedAt)}</span>
                  </td>
                  <td>
                    <Link className="table-action-link" href={`/dashboard/reports/${report.id}`}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
