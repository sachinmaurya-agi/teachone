import type { Role } from "@prisma/client";
import type { z } from "zod";
import { audit } from "../audit";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { assertActive, assertRole, type Actor } from "../permissions";
import { SETTING_DEFAULTS, type SettingKey } from "../settings";
import { safeTimezone } from "../time";
import { randomToken } from "../tokens";
import { slugify } from "../utils";
import type { accountSchema, campaignSchema, storySchema } from "../validation";

// ───────────────────────── Subjects (FR-002) ─────────────────────────

export async function createCategory(actor: Actor, name: string, description: string) {
  assertRole(actor, "ADMIN");
  if (name.trim().length < 2) throw new ValidationError("Category name is too short.");
  const exists = await db.subjectCategory.findUnique({ where: { name: name.trim() } });
  if (exists) throw new ConflictError("That category already exists.");
  const count = await db.subjectCategory.count();
  const c = await db.subjectCategory.create({ data: { name: name.trim(), description: description.trim(), sortOrder: count } });
  await audit(actor.id, "CATEGORY_CREATED", "SubjectCategory", c.id, { name: c.name });
  return c;
}

export async function createSubject(actor: Actor, categoryId: string, name: string, description: string) {
  assertRole(actor, "ADMIN");
  if (name.trim().length < 2) throw new ValidationError("Subject name is too short.");
  const category = await db.subjectCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new NotFoundError("Category not found.");
  let slug = slugify(name);
  if (await db.subject.findUnique({ where: { slug } })) slug = `${slug}-${slugify(category.name)}`;
  if (await db.subject.findFirst({ where: { categoryId, name: name.trim() } })) throw new ConflictError("That subject already exists in this category.");
  const s = await db.subject.create({ data: { name: name.trim(), slug, categoryId, description: description.trim() } });
  await audit(actor.id, "SUBJECT_CREATED", "Subject", s.id, { name: s.name });
  return s;
}

export async function setSubjectActive(actor: Actor, subjectId: string, active: boolean) {
  assertRole(actor, "ADMIN");
  await db.subject.update({ where: { id: subjectId }, data: { activeStatus: active } });
  await audit(actor.id, active ? "SUBJECT_ACTIVATED" : "SUBJECT_DEACTIVATED", "Subject", subjectId);
}

export async function listSubjectCatalog(includeInactive = false) {
  return db.subjectCategory.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      subjects: {
        where: includeInactive ? undefined : { activeStatus: true },
        orderBy: { name: "asc" },
      },
    },
  });
}

// ───────────────────────── Campaigns (FR-028) ─────────────────────────

export async function createCampaign(actor: Actor, input: z.infer<typeof campaignSchema>) {
  assertRole(actor, "ADMIN");
  const start = new Date(`${input.startDate}T00:00:00Z`);
  const end = new Date(`${input.endDate}T23:59:59Z`);
  if (end <= start) throw new ValidationError("The end date must be after the start date.");
  const c = await db.campaign.create({
    data: {
      title: input.title,
      description: input.description,
      subjectId: input.subjectId || null,
      targetSessions: input.targetSessions,
      startDate: start,
      endDate: end,
      createdById: actor.id,
    },
  });
  await audit(actor.id, "CAMPAIGN_CREATED", "Campaign", c.id, { title: c.title });
  return c;
}

export async function setCampaignStatus(actor: Actor, id: string, status: "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED") {
  assertRole(actor, "ADMIN");
  await db.campaign.update({ where: { id }, data: { status } });
  await audit(actor.id, `CAMPAIGN_${status}`, "Campaign", id);
}

export async function joinCampaign(actor: Actor, campaignId: string) {
  assertRole(actor, "TUTOR");
  const tutor = await db.tutorProfile.findUnique({ where: { userId: actor.id } });
  if (!tutor || tutor.verificationStatus !== "APPROVED") throw new ForbiddenError("Only approved tutors can join campaigns.");
  const campaign = await db.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign || campaign.status !== "ACTIVE") throw new NotFoundError("This campaign is not open.");
  await db.campaignRegistration.upsert({
    where: { campaignId_tutorId: { campaignId, tutorId: tutor.id } },
    create: { campaignId, tutorId: tutor.id },
    update: {},
  });
}

// ───────────────────────── Stories (FR-027) ─────────────────────────

export async function createStory(actor: Actor, input: z.infer<typeof storySchema>) {
  assertRole(actor, "ADMIN");
  if (input.kind === "VERIFIED_TESTIMONIAL" && !input.consentRecorded) {
    throw new ValidationError("Verified testimonials require recorded participant consent.");
  }
  const s = await db.story.create({ data: { ...input, createdById: actor.id } });
  await audit(actor.id, "STORY_CREATED", "Story", s.id, { kind: s.kind, published: s.published });
  return s;
}

export async function setStoryPublished(actor: Actor, id: string, published: boolean) {
  assertRole(actor, "ADMIN");
  const story = await db.story.findUnique({ where: { id } });
  if (!story) throw new NotFoundError();
  if (published && story.kind === "VERIFIED_TESTIMONIAL" && !story.consentRecorded) {
    throw new ValidationError("Record consent before publishing a testimonial.");
  }
  await db.story.update({ where: { id }, data: { published } });
  await audit(actor.id, published ? "STORY_PUBLISHED" : "STORY_UNPUBLISHED", "Story", id);
}

// ───────────────────────── Settings & badges ─────────────────────────

export async function updateSettings(actor: Actor, values: Partial<Record<SettingKey, string>>) {
  assertRole(actor, "ADMIN");
  for (const [key, value] of Object.entries(values)) {
    if (!(key in SETTING_DEFAULTS) || value === undefined) continue;
    if (key === "minimumIndependentAge" && !/^(1[3-9]|2[01])$/.test(value)) {
      throw new ValidationError("Minimum age must be between 13 and 21.");
    }
    if (key === "supportEmail" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      throw new ValidationError("Support email must be a valid email address.");
    }
    if (value.length > 200) throw new ValidationError("Setting values must be under 200 characters.");
    await db.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  await audit(actor.id, "SETTINGS_UPDATED", "PlatformSetting", "global", values);
}

export async function updateBadge(actor: Actor, id: string, thresholdValue: number, minAverageRating: number | null) {
  assertRole(actor, "ADMIN");
  if (!Number.isInteger(thresholdValue) || thresholdValue < 1) throw new ValidationError("Threshold must be a positive whole number.");
  if (minAverageRating !== null && (minAverageRating < 1 || minAverageRating > 5)) throw new ValidationError("Rating must be 1–5.");
  await db.badge.update({ where: { id }, data: { thresholdValue, minAverageRating } });
  await audit(actor.id, "BADGE_UPDATED", "Badge", id, { thresholdValue, minAverageRating });
}

// ───────────────────────── Users ─────────────────────────

export async function listUsers(actor: Actor, q: string | undefined, role: Role | undefined, page = 1) {
  assertRole(actor, "ADMIN", "MODERATOR");
  const where = {
    ...(role ? { role } : {}),
    ...(q
      ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] }
      : {}),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 25,
      take: 25,
      select: { id: true, name: true, email: true, role: true, accountStatus: true, createdAt: true, emailVerified: true },
    }),
  ]);
  return { total, users, pageCount: Math.max(1, Math.ceil(total / 25)) };
}

export async function changeUserRole(actor: Actor, userId: string, role: Role) {
  assertRole(actor, "ADMIN");
  if (userId === actor.id) throw new ValidationError("You cannot change your own role.");
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { role } });
    await tx.authSession.deleteMany({ where: { userId } });
    await audit(actor.id, "ROLE_CHANGED", "User", userId, { from: user.role, to: role }, tx);
  });
}

// ───────────────────────── Own account (privacy) ─────────────────────────

export async function updateAccount(actor: Actor, input: z.infer<typeof accountSchema>) {
  assertActive(actor);
  await db.user.update({
    where: { id: actor.id },
    data: { ...input, timezone: safeTimezone(input.timezone) },
  });
}

/**
 * Deactivation removes personal data but keeps anonymised session and
 * volunteer-hour history so records stay consistent (§9 item 13).
 */
export async function deactivateAccount(actor: Actor) {
  assertActive(actor);
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, include: { tutorProfile: true } });
    await tx.user.update({
      where: { id: actor.id },
      data: {
        name: "Deleted user",
        email: `deleted-${actor.id}@deleted.invalid`,
        passwordHash: randomToken(),
        accountStatus: "DEACTIVATED",
        emailNotifications: false,
      },
    });
    await tx.authSession.deleteMany({ where: { userId: actor.id } });
    await tx.notification.deleteMany({ where: { userId: actor.id } });
    if (user.tutorProfile) {
      await tx.tutorProfile.update({
        where: { id: user.tutorProfile.id },
        data: {
          displayName: "Former volunteer",
          biography: "",
          photoUrl: null,
          profileLinks: null,
          qualifications: null,
          verificationStatus: "SUSPENDED",
        },
      });
      await tx.sessionRequest.updateMany({
        where: { tutorId: user.tutorProfile.id, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
        data: { status: "CANCELLED" },
      });
    }
    // Minor profiles managed only by this guardian are anonymised.
    const managed = await tx.guardianRelationship.findMany({ where: { guardianId: actor.id }, select: { learnerProfileId: true } });
    const ids = managed.map((m) => m.learnerProfileId);
    await tx.learnerProfile.updateMany({
      where: { OR: [{ id: { in: ids } }, { userId: actor.id }] },
      data: { displayName: "Removed learner", learningGoalsText: null, difficultTopics: null, introduction: null },
    });
    await tx.sessionRequest.updateMany({
      where: { learnerProfileId: { in: ids }, status: { in: ["PENDING", "RESCHEDULING_REQUESTED"] } },
      data: { status: "CANCELLED" },
    });
    await tx.learningSession.updateMany({
      where: {
        OR: [{ learnerProfileId: { in: ids } }, { learnerProfile: { userId: actor.id } }, ...(user.tutorProfile ? [{ tutorId: user.tutorProfile.id }] : [])],
        status: "SCHEDULED",
        scheduledStart: { gt: new Date() },
      },
      data: { status: "CANCELLED" },
    });
    await audit(actor.id, "ACCOUNT_DEACTIVATED_BY_USER", "User", actor.id, undefined, tx);
  });
}

export async function listAuditLogs(actor: Actor, page = 1) {
  assertRole(actor, "ADMIN");
  const [total, logs] = await Promise.all([
    db.auditLog.count(),
    db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 50,
      take: 50,
      include: { actor: { select: { name: true, role: true } } },
    }),
  ]);
  return { logs, pageCount: Math.max(1, Math.ceil(total / 50)) };
}
