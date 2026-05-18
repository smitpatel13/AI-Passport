"use server";

import { createOrganizationWithOwner, prisma } from "@ai-passport/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { activeOrganizationCookie, validateOrganizationAccess } from "../../lib/organizations";
import { requireInternalUser } from "../../lib/auth";

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);

  return typeof value === "string" ? value.trim() : "";
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "organization";
}

async function uniqueOrganizationSlug(name: string): Promise<string> {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;

  while (await prisma.organization.findUnique({ where: { slug } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }

  return slug;
}

function setActiveOrganizationCookie(organizationId: string) {
  cookies().set(activeOrganizationCookie, organizationId, {
    httpOnly: true,
    path: "/dashboard",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function createOrganizationAction(formData: FormData) {
  const user = await requireInternalUser();
  const name = formString(formData, "name");

  if (name.length === 0) {
    redirect("/dashboard/settings");
  }

  const organization = await createOrganizationWithOwner(prisma, {
    name,
    slug: await uniqueOrganizationSlug(name),
    userId: user.id,
  });

  setActiveOrganizationCookie(organization.id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function selectOrganizationAction(formData: FormData) {
  const user = await requireInternalUser();
  const organizationId = formString(formData, "organizationId");

  await validateOrganizationAccess(user.id, organizationId);
  setActiveOrganizationCookie(organizationId);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}
