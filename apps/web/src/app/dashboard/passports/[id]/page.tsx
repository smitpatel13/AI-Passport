import { prisma, RiskSeverity } from "@ai-passport/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PassportForm } from "../../../../components/dashboard/passport-form";
import { appRiskSeverity } from "../../../../lib/dashboard-data";
import { passportStringList } from "../../../../lib/passport-metadata";
import { requireActiveOrganizationId } from "../../../../lib/organizations";
import { updatePassportAction } from "../actions";

export const dynamic = "force-dynamic";

interface PassportDetailPageProps {
  params: {
    id: string;
  };
}

function severityCount(
  findings: Array<{ severity: RiskSeverity }>,
  severity: RiskSeverity,
): number {
  return findings.filter((finding) => finding.severity === severity).length;
}

export default async function PassportDetailPage({ params }: PassportDetailPageProps) {
  const organizationId = await requireActiveOrganizationId();
  const passport = await prisma.agentPassport.findFirst({
    include: {
      externalApp: {
        include: {
          permissions: true,
          riskFindings: true,
          userGrants: true,
        },
      },
    },
    where: {
      id: params.id,
      organizationId,
    },
  });

  if (!passport) {
    notFound();
  }

  const relatedFindingIds = passportStringList(passport.rawMetadata, "relatedFindingIds");
  const [apps, findings] = await Promise.all([
    prisma.externalApp.findMany({
      select: {
        id: true,
        name: true,
        vendor: true,
      },
      where: {
        organizationId,
        OR: [{ passport: null }, { id: passport.externalAppId }],
      },
      orderBy: [{ riskScore: "desc" }, { name: "asc" }],
    }),
    prisma.riskFinding.findMany({
      select: {
        externalAppId: true,
        id: true,
        severity: true,
        title: true,
      },
      where: { organizationId },
      orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
    }),
  ]);
  const linkedFindings =
    relatedFindingIds.length > 0
      ? findings.filter((finding) => relatedFindingIds.includes(finding.id))
      : passport.externalApp.riskFindings;
  const appSeverity = appRiskSeverity(passport.externalApp);
  const updateAction = updatePassportAction.bind(null, passport.id);
  const uniqueUsers = new Set(passport.externalApp.userGrants.map((grant) => grant.externalUserId));

  return (
    <section className="dashboard-section" aria-labelledby="passport-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Passport detail</p>
          <h1 id="passport-title">{passport.externalApp.name}</h1>
        </div>
        <Link className="button-secondary" href="/dashboard/passports">
          Back
        </Link>
      </div>

      <div className="scan-result-panel">
        <div>
          <p className="eyebrow">Risk summary</p>
          <h2>
            {passport.externalApp.riskScore}{" "}
            <span className={`badge severity-${appSeverity.toLowerCase()}`}>{appSeverity}</span>
          </h2>
          <p>
            {uniqueUsers.size} users, {passport.externalApp.permissions.length} permissions, and{" "}
            {linkedFindings.length} linked findings.
          </p>
        </div>
        <dl className="scan-details">
          <div>
            <dt>Critical</dt>
            <dd>{severityCount(linkedFindings, RiskSeverity.CRITICAL)}</dd>
          </div>
          <div>
            <dt>High</dt>
            <dd>{severityCount(linkedFindings, RiskSeverity.HIGH)}</dd>
          </div>
          <div>
            <dt>Medium</dt>
            <dd>{severityCount(linkedFindings, RiskSeverity.MEDIUM)}</dd>
          </div>
          <div>
            <dt>Low</dt>
            <dd>{severityCount(linkedFindings, RiskSeverity.LOW)}</dd>
          </div>
        </dl>
      </div>

      <PassportForm
        action={updateAction}
        apps={apps}
        findings={findings}
        passport={passport}
        submitLabel="Update Passport"
      />
    </section>
  );
}
