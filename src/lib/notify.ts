import type { NotificationType, Role } from "@prisma/client";
import { db } from "./db";
import { appUrl, sendEmail } from "./email";

export interface NotificationInput {
  title: string;
  description: string;
  type: NotificationType;
  link?: string;
}

/**
 * Creates in-app notifications and (optionally) emails. Essential emails are
 * always sent; optional ones respect the user's notification preference.
 * Failures are logged and swallowed so the triggering action still succeeds.
 */
export async function notify(
  userIds: (string | null | undefined)[],
  n: NotificationInput,
  opts: { email?: "essential" | "optional" } = {},
) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return;
  try {
    await db.notification.createMany({
      data: ids.map((userId) => ({
        userId,
        title: n.title,
        description: n.description,
        notificationType: n.type,
        link: n.link,
      })),
    });
    if (opts.email) {
      const users = await db.user.findMany({
        where: { id: { in: ids }, accountStatus: "ACTIVE" },
        select: { email: true, name: true, emailNotifications: true },
      });
      await Promise.all(
        users
          .filter((u) => opts.email === "essential" || u.emailNotifications)
          .map((u) =>
            sendEmail({
              to: u.email,
              subject: `TeachOne: ${n.title}`,
              text: `Hi ${u.name},\n\n${n.description}\n\n${n.link ? `Open: ${appUrl(n.link)}\n\n` : ""}— TeachOne\nManage notification preferences: ${appUrl("/settings")}`,
            }),
          ),
      );
    }
  } catch (err) {
    console.error("[notify] failed", err instanceof Error ? err.message : err);
  }
}

export async function staffIds(roles: Role[] = ["ADMIN", "MODERATOR"]) {
  const staff = await db.user.findMany({
    where: { role: { in: roles }, accountStatus: "ACTIVE" },
    select: { id: true },
  });
  return staff.map((s) => s.id);
}

/** Users who act for a learner profile: the adult learner, or consenting guardians of a minor. */
export function learnerSideUserIds(profile: {
  userId: string | null;
  profileType: string;
  guardianLinks: { guardianId: string; consentStatus: string }[];
}) {
  if (profile.profileType === "ADULT") return profile.userId ? [profile.userId] : [];
  return profile.guardianLinks.filter((g) => g.consentStatus !== "WITHDRAWN").map((g) => g.guardianId);
}
