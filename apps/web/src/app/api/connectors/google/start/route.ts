import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireInternalUser } from "../../../../../lib/auth";
import { requireActiveOrganizationId } from "../../../../../lib/organizations";
import {
  createGoogleAuthorizationUrl,
  getGoogleOAuthConfig,
  googleOAuthStateCookie,
} from "../../../../../lib/google-oauth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();
  const state = randomUUID();
  const config = getGoogleOAuthConfig();
  const cookieValue = JSON.stringify({
    organizationId,
    state,
    userId: user.id,
  });

  cookies().set(googleOAuthStateCookie, cookieValue, {
    httpOnly: true,
    maxAge: 10 * 60,
    path: "/api/connectors/google",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  return NextResponse.redirect(createGoogleAuthorizationUrl({ config, state }));
}
