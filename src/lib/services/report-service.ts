import type { AccountStatus, ReportStatus } from "@prisma/client";
import type { z } from "zod";
import { audit } from "../audit";
import { db } from "../db";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { learnerSideUserIds, notify, staffIds } from "../notify";
import { assertActive, assertRole, canViewSession, isAdmin, type Actor } from "../permissions";
import { randomCode } from "../tokens";
import type { reportSchema } from "../validation";

/** FR-032: any signed-in user can report a concern; session reports must come from participants. */
export async function createSafetyReport(actor: Actor, input: z.infer<typeof reportSchema>) {
  assertActive(actor);
  let reportedUserId: string | null = null;
  if (input.sessionId) {
    const s = await db.learningSession.findUnique({
      where: { id: input.sessionId },
      include: { tutor: true, learnerProfile: { include: { guardianLinks: { select: { guardianId: true, consentStatus: true } } } } },
    });
    if (!s) throw new NotFoundError("Session not found.");
    const access = { tutorUserId: s.tutor.userId, learner: s.learnerProfile };
    if (!canViewSession(actor, access)) throw new ForbiddenError();
    reportedUserId = s.tutor.userId === actor.id ? (learnerSideUserIds(s.learnerProfile)[0] ?? null) : s.tutor.userId;
  }
  const report = await db.safetyReport.create({
    data: {
      reference: `SR-${randomCode(6)}`,
      reporterId: actor.id,
      reportedUserId,
      sessionId: input.sessionId || null,
      category: input.category,
      description: input.description,
    },
  });
  await notify([actor.id], {
    title: "We received your report",
    description: `Thank you. Your report ${report.reference} has been received and will be reviewed by our safety team. If anyone is in immediate danger, contact local emergency services.`,
    type: "SAFETY",
  }, { email: "essential" });
  await notify(await staffIds(), {
    title: "New safety report",
    description: `Report ${report.reference} needs review.`,
    type: "SAFETY",
    link: `/admin/reports/${report.id}`,
  }, { email: "essential" });
  return report;
}

export async function listReports(actor: Actor, status?: ReportStatus) {
  assertRole(actor, "ADMIN", "MODERATOR");
  return db.safetyReport.findMany({
    where: status ? { status } : undefined,
    orderBy: [{ createdAt: "desc" }],
    include: { assignedModerator: { select: { name: true } } },
    take: 100,
  });
}

export async function getReport(actor: Actor, id: string) {
  assertRole(actor, "ADMIN", "MODERATOR");
  const report = await db.safetyReport.findUnique({
    where: { id },
    include: {
      reporter: { select: { id: true, name: true, role: true } },
      reportedUser: { select: { id: true, name: true, role: true, accountStatus: true } },
      assignedModerator: { select: { name: true } },
      session: { select: { id: true, topic: true, scheduledStart: true, status: true } },
    },
  });
  if (!report) throw new NotFoundError();
  await audit(actor.id, "REPORT_VIEWED", "SafetyReport", id);
  return report;
}

/** FR-033: moderators update status, notes and resolution; escalations alert administrators. */
export async function updateReport(
  actor: Actor,
  id: string,
  input: { status: ReportStatus; moderatorNotes?: string; resolution?: string; assignToMe?: boolean },
) {
  assertRole(actor, "ADMIN", "MODERATOR");
  const report = await db.safetyReport.findUnique({ where: { id } });
  if (!report) throw new NotFoundError();
  if (input.status === "RESOLVED" && !(input.resolution ?? report.resolution)) {
    throw new ValidationError("Record a resolution before closing the report.");
  }
  await db.$transaction(async (tx) => {
    await tx.safetyReport.update({
      where: { id },
      data: {
        status: input.status,
        moderatorNotes: input.moderatorNotes ?? report.moderatorNotes,
        resolution: input.resolution ?? report.resolution,
        assignedModeratorId: input.assignToMe ? actor.id : report.assignedModeratorId,
        resolvedAt: input.status === "RESOLVED" ? new Date() : null,
      },
    });
    await audit(actor.id, "REPORT_UPDATED", "SafetyReport", id, { from: report.status, to: input.status }, tx);
  });
  if (input.status === "ESCALATED" && report.status !== "ESCALATED") {
    await notify(await staffIds(["ADMIN"]), {
      title: "Safety report escalated",
      description: `Report ${report.reference} was escalated and needs administrator attention.`,
      type: "SAFETY",
      link: `/admin/reports/${id}`,
    }, { email: "essential" });
  }
  if (input.status === "RESOLVED" && report.status !== "RESOLVED") {
    await notify([report.reporterId], {
      title: "Your report was reviewed",
      description: `Report ${report.reference} has been reviewed and closed. Thank you for helping keep TeachOne safe.`,
      type: "SAFETY",
    });
  }
}

/** Suspend / reactivate accounts. Moderators cannot act on staff accounts. */
export async function setAccountStatus(actor: Actor, userId: string, status: AccountStatus, reason: string) {
  assertRole(actor, "ADMIN", "MODERATOR");
  if (userId === actor.id) throw new ValidationError("You cannot change your own account status.");
  if (!reason || reason.trim().length < 3) throw new ValidationError("A reason is required.");
  const target = await db.user.findUnique({ where: { id: userId }, include: { tutorProfile: true } });
  if (!target) throw new NotFoundError();
  if ((target.role === "ADMIN" || target.role === "MODERATOR") && !isAdmin(actor)) throw new ForbiddenError();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { accountStatus: status } });
    if (status !== "ACTIVE") {
      await tx.authSession.deleteMany({ where: { userId } });
      if (target.tutorProfile && target.tutorProfile.verificationStatus === "APPROVED") {
        await tx.tutorProfile.update({ where: { id: target.tutorProfile.id }, data: { verificationStatus: "SUSPENDED" } });
        await tx.sessionRequest.updateMany({
          where: { tutorId: target.tutorProfile.id, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
          data: { status: "CANCELLED" },
        });
      }
    }
    await audit(actor.id, `ACCOUNT_${status}`, "User", userId, { reason, from: target.accountStatus }, tx);
  });
  if (status === "SUSPENDED") {
    await notify([userId], { title: "Account suspended", description: "Your account has been suspended pending a safety review.", type: "SAFETY" }, { email: "essential" });
  }
}
