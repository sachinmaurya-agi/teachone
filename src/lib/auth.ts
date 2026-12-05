import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { randomToken, sha256 } from "./tokens";

const COOKIE = "teachone_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  emailVerified: true,
  accountStatus: true,
  preferredLanguage: true,
  timezone: true,
  country: true,
  emailNotifications: true,
} as const;

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function createLoginSession(userId: string) {
  const token = randomToken();
  await db.authSession.create({
    data: { tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + MAX_AGE_SECONDS * 1000) },
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await db.authSession.findUnique({
    where: { tokenHash: sha256(token) },
    select: { expiresAt: true, user: { select: SAFE_USER_SELECT } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  if (session.user.accountStatus !== "ACTIVE") return null;
  return session.user;
});

export async function destroyLoginSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.authSession.deleteMany({ where: { tokenHash: sha256(token) } });
  store.delete(COOKIE);
}

/** For pages: redirects to login when signed out. */
export async function requireUser(next?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

/** For pages: signed-in users with another role are sent to their own dashboard. */
export async function requireRole(roles: Role[], next?: string) {
  const user = await requireUser(next);
  if (!roles.includes(user.role)) redirect("/dashboard?denied=1");
  return user;
}

export function dashboardPathFor(role: Role) {
  switch (role) {
    case "TUTOR":
      return "/tutor/dashboard";
    case "GUARDIAN":
      return "/guardian/dashboard";
    case "ADMIN":
    case "MODERATOR":
      return "/admin";
    default:
      return "/dashboard";
  }
}
