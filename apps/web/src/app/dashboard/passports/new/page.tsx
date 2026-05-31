import { prisma } from "@ai-passport/db";
import Link from "next/link";
import { PassportForm } from "../../../../components/dashboard/passport-form";
import { requireActiveOrganizationId } from "../../../../lib/organizations";
import { createPassportAction } from "../actions";

export const dynamic = "force-dynamic";

interface NewPassportPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

function firstSearchParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

export default async function NewPassportPage({ searchParams = {} }: NewPassportPageProps) {
  const organizationId = await requireActiveOrganizationId();
  const selectedExternalAppId = firstSearchParam(searchParams.externalAppId);
  const [apps, findings] = await Promise.all([
    prisma.externalApp.findMany({
      select: {
        id: true,
        name: true,
        vendor: true,
      },
      where: {
        organizationId,
        passport: null,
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

  return (
    <section className="dashboard-section" aria-labelledby="new-passport-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">New review record</p>
          <h1 id="new-passport-title">New Passport</h1>
        </div>
        <Link className="button-secondary" href="/dashboard/passports">
          Back
        </Link>
      </div>

      {apps.length === 0 ? (
        <div className="empty-state">
          <h2>No apps available</h2>
          <p>Every discovered app already has a passport, or no inventory has been collected.</p>
        </div>
      ) : (
        <PassportForm
          action={createPassportAction}
          apps={apps}
          findings={findings}
          selectedExternalAppId={selectedExternalAppId}
          submitLabel="Create Passport"
        />
      )}
    </section>
  );
}
