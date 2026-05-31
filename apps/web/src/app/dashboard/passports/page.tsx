import { prisma } from "@ai-passport/db";
import Link from "next/link";
import { appRiskSeverity } from "../../../lib/dashboard-data";
import { passportDateInput, passportStringList } from "../../../lib/passport-metadata";
import { requireActiveOrganizationId } from "../../../lib/organizations";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null): string {
  return value
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value)
    : "Not scheduled";
}

export default async function PassportsPage() {
  const organizationId = await requireActiveOrganizationId();
  const [passports, appCount] = await Promise.all([
    prisma.agentPassport.findMany({
      include: {
        externalApp: {
          include: {
            riskFindings: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      where: { organizationId },
    }),
    prisma.externalApp.count({ where: { organizationId } }),
  ]);

  return (
    <section className="dashboard-section wide" aria-labelledby="passports-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Agent governance</p>
          <h1 id="passports-title">Passports</h1>
        </div>
        <Link className="button-primary" href="/dashboard/passports/new">
          New Passport
        </Link>
      </div>

      {passports.length === 0 ? (
        <div className="empty-state">
          <h2>No passports yet</h2>
          <p>
            {appCount > 0
              ? "Create a passport to document ownership, allowed use, and review posture for an app."
              : "Run a scan before creating passports for discovered apps."}
          </p>
          {appCount > 0 ? (
            <Link className="button-secondary compact" href="/dashboard/passports/new">
              Create passport
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="table-surface">
          <table>
            <thead>
              <tr>
                <th>App</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Risk</th>
                <th>Linked findings</th>
                <th>Next review</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {passports.map((passport) => {
                const relatedFindingIds = passportStringList(
                  passport.rawMetadata,
                  "relatedFindingIds",
                );
                const severity = appRiskSeverity(passport.externalApp);
                const nextReviewDate = passportDateInput(passport.rawMetadata, "nextReviewDate");

                return (
                  <tr key={passport.id}>
                    <td>
                      <strong>{passport.externalApp.name}</strong>
                      <span className="muted-line">
                        {passport.externalApp.vendor ?? "Unknown vendor"}
                      </span>
                    </td>
                    <td>{passport.owner ?? "Unassigned"}</td>
                    <td>{passport.status}</td>
                    <td>
                      {passport.externalApp.riskScore}
                      <span className={`badge severity-${severity.toLowerCase()}`}>{severity}</span>
                    </td>
                    <td>{relatedFindingIds.length || passport.externalApp.riskFindings.length}</td>
                    <td>{nextReviewDate || "Not scheduled"}</td>
                    <td>{formatDate(passport.updatedAt)}</td>
                    <td>
                      <Link
                        className="table-action-link"
                        href={`/dashboard/passports/${passport.id}`}
                      >
                        Open
                      </Link>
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
