"use server";

import type { AccountStatus, ReportStatus, Role } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { ValidationError } from "../errors";
import {
  changeUserRole,
  createCampaign,
  createCategory,
  createStory,
  createSubject,
  setCampaignStatus,
  setStoryPublished,
  setSubjectActive,
  updateBadge,
  updateSettings,
} from "../services/admin-service";
import { setAccountStatus, updateReport } from "../services/report-service";
import { resolveSession, revokeContribution, setFeedbackModeration } from "../services/session-service";
import { reviewTutorApplication } from "../services/tutor-service";
import { campaignSchema, storySchema } from "../validation";
import { currentActor, run } from "./util";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function reviewTutorAction(tutorProfileId: string, fd: FormData) {
  return run(async () => {
    const status = str(fd, "status") as "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";
    if (!["UNDER_REVIEW", "APPROVED", "REJECTED", "SUSPENDED"].includes(status)) throw new ValidationError("Choose a decision.");
    await reviewTutorApplication(await currentActor(), tutorProfileId, {
      status,
      method: str(fd, "method") || undefined,
      notes: str(fd, "notes") || undefined,
    });
    revalidatePath("/admin/tutors");
    revalidatePath("/tutors");
    return "Decision recorded.";
  });
}

export async function setAccountStatusAction(userId: string, fd: FormData) {
  return run(async () => {
    const status = str(fd, "status") as AccountStatus;
    if (!["ACTIVE", "SUSPENDED"].includes(status)) throw new ValidationError("Invalid status.");
    await setAccountStatus(await currentActor(), userId, status, str(fd, "reason"));
    revalidatePath("/admin/users");
    return status === "SUSPENDED" ? "Account suspended." : "Account reactivated.";
  });
}

export async function changeRoleAction(userId: string, fd: FormData) {
  return run(async () => {
    const role = str(fd, "role") as Role;
    if (!["LEARNER", "GUARDIAN", "TUTOR", "MODERATOR", "ADMIN"].includes(role)) throw new ValidationError("Invalid role.");
    await changeUserRole(await currentActor(), userId, role);
    revalidatePath("/admin/users");
    return "Role updated.";
  });
}

export async function resolveSessionAction(sessionId: string, fd: FormData) {
  return run(async () => {
    const outcome = str(fd, "outcome") as "COMPLETED" | "NO_SHOW" | "CANCELLED";
    if (!["COMPLETED", "NO_SHOW", "CANCELLED"].includes(outcome)) throw new ValidationError("Choose an outcome.");
    await resolveSession(await currentActor(), sessionId, outcome, str(fd, "note"));
    revalidatePath("/admin/sessions");
    return "Session resolved.";
  });
}

export async function revokeContributionAction(sessionId: string, fd: FormData) {
  return run(async () => {
    await revokeContribution(await currentActor(), sessionId, str(fd, "reason"));
    revalidatePath("/admin/sessions");
    return "Contribution revoked and logged.";
  });
}

export async function feedbackModerationAction(feedbackId: string, status: "VISIBLE" | "HIDDEN") {
  return run(async () => {
    await setFeedbackModeration(await currentActor(), feedbackId, status);
    revalidatePath("/admin/reports");
  });
}

export async function updateReportAction(reportId: string, fd: FormData) {
  return run(async () => {
    await updateReport(await currentActor(), reportId, {
      status: str(fd, "status") as ReportStatus,
      moderatorNotes: str(fd, "moderatorNotes") || undefined,
      resolution: str(fd, "resolution") || undefined,
      assignToMe: fd.get("assignToMe") === "on",
    });
    revalidatePath(`/admin/reports/${reportId}`);
    revalidatePath("/admin/reports");
    return "Report updated.";
  });
}

export async function createCategoryAction(fd: FormData) {
  return run(async () => {
    await createCategory(await currentActor(), str(fd, "name"), str(fd, "description"));
    revalidatePath("/admin/subjects");
    return "Category created.";
  });
}

export async function createSubjectAction(fd: FormData) {
  return run(async () => {
    await createSubject(await currentActor(), str(fd, "categoryId"), str(fd, "name"), str(fd, "description"));
    revalidatePath("/admin/subjects");
    revalidatePath("/subjects");
    return "Subject created.";
  });
}

export async function toggleSubjectAction(subjectId: string, active: boolean) {
  return run(async () => {
    await setSubjectActive(await currentActor(), subjectId, active);
    revalidatePath("/admin/subjects");
    revalidatePath("/subjects");
  });
}

export async function createCampaignAction(fd: FormData) {
  return run(async () => {
    await createCampaign(await currentActor(), campaignSchema.parse(Object.fromEntries(fd)));
    revalidatePath("/admin/campaigns");
    revalidatePath("/impact");
    return "Campaign created.";
  });
}

export async function campaignStatusAction(id: string, status: "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED") {
  return run(async () => {
    await setCampaignStatus(await currentActor(), id, status);
    revalidatePath("/admin/campaigns");
    revalidatePath("/impact");
  });
}

export async function createStoryAction(fd: FormData) {
  return run(async () => {
    await createStory(await currentActor(), storySchema.parse(Object.fromEntries(fd)));
    revalidatePath("/admin/stories");
    revalidatePath("/");
    return "Story saved.";
  });
}

export async function storyPublishAction(id: string, published: boolean) {
  return run(async () => {
    await setStoryPublished(await currentActor(), id, published);
    revalidatePath("/admin/stories");
    revalidatePath("/");
  });
}

export async function updateSettingsAction(fd: FormData) {
  return run(async () => {
    await updateSettings(await currentActor(), {
      minimumIndependentAge: str(fd, "minimumIndependentAge"),
      supportEmail: str(fd, "supportEmail"),
      safeguardingContact: str(fd, "safeguardingContact"),
    });
    revalidatePath("/", "layout");
    return "Settings saved.";
  });
}

export async function updateBadgeAction(id: string, fd: FormData) {
  return run(async () => {
    const rating = str(fd, "minAverageRating");
    await updateBadge(await currentActor(), id, Number(str(fd, "thresholdValue")), rating ? Number(rating) : null);
    revalidatePath("/admin/settings");
    return "Badge updated.";
  });
}
