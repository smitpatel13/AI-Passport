import { prisma } from "@ai-passport/db";
import { auth, currentUser } from "@clerk/nextjs/server";

function fallbackEmail(userId: string): string {
  return `${userId}@clerk.local`;
}

export async function requireInternalUser() {
  const authState = await auth();

  if (!authState.userId) {
    authState.redirectToSignIn();
    throw new Error("Authenticated Clerk user is required.");
  }

  const clerkUserId = authState.userId;
  const clerkUser = await currentUser();
  const email =
    clerkUser?.primaryEmailAddress?.emailAddress ??
    clerkUser?.emailAddresses.at(0)?.emailAddress ??
    fallbackEmail(clerkUserId);
  const name =
    clerkUser?.fullName ??
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ") ??
    null;

  return prisma.user.upsert({
    where: {
      id: clerkUserId,
    },
    update: {
      email,
      name: name || null,
    },
    create: {
      email,
      id: clerkUserId,
      name: name || null,
    },
  });
}
