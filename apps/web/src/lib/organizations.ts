import { prisma, requireOrganizationMembership } from "@ai-passport/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireInternalUser } from "./auth";

export const activeOrganizationCookie = "ai-passport.active-organization-id";

export async function getOrganizationShellContext() {
  const user = await requireInternalUser();
  const memberships = await prisma.organizationMember.findMany({
    where: {
      userId: user.id,
    },
    include: {
      organization: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
  const requestedOrganizationId = cookies().get(activeOrganizationCookie)?.value;
  const activeMembership =
    memberships.find((membership) => membership.organizationId === requestedOrganizationId) ??
    memberships.at(0) ??
    null;

  return {
    activeOrganization: activeMembership?.organization ?? null,
    memberships,
    user,
  };
}

export async function requireActiveOrganizationId(): Promise<string> {
  const { activeOrganization } = await getOrganizationShellContext();

  if (!activeOrganization) {
    redirect("/dashboard/settings");
  }

  return activeOrganization.id;
}

export async function validateOrganizationAccess(userId: string, organizationId: string) {
  return requireOrganizationMembership(prisma, {
    organizationId,
    userId,
  });
}
