"use server";

import type { GoalStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createGoal,
  createMinorProfile,
  deleteGoal,
  saveAdultLearnerProfile,
  updateGoalStatus,
  updateMinorProfile,
  withdrawConsent,
} from "../services/learner-service";
import { adultLearnerSchema, formToObject, goalSchema, minorProfileSchema } from "../validation";
import { currentActor, run } from "./util";

export async function saveLearnerProfileAction(fd: FormData) {
  const res = await run(async () => {
    const input = adultLearnerSchema.parse(formToObject(fd, ["subjectIds", "preferredTimeSlots"]));
    await saveAdultLearnerProfile(await currentActor(), input);
  });
  if (res.error) return res;
  revalidatePath("/dashboard");
  redirect("/dashboard?welcome=1");
}

export async function createMinorProfileAction(fd: FormData) {
  let id = "";
  const res = await run(async () => {
    const input = minorProfileSchema.parse(formToObject(fd, ["subjectIds"]));
    id = (await createMinorProfile(await currentActor(), input)).id;
  });
  if (res.error) return res;
  redirect(`/guardian/dashboard?learner=${id}`);
}

export async function updateMinorProfileAction(profileId: string, fd: FormData) {
  return run(async () => {
    const input = minorProfileSchema
      .pick({ displayName: true, educationLevel: true, preferredLanguage: true, subjectIds: true })
      .parse(formToObject(fd, ["subjectIds"]));
    await updateMinorProfile(await currentActor(), profileId, input);
    revalidatePath("/guardian/dashboard");
    return "Learner profile updated.";
  });
}

export async function withdrawConsentAction(profileId: string) {
  const res = await run(async () => withdrawConsent(await currentActor(), profileId));
  if (res.error) return res;
  redirect("/guardian/dashboard?withdrawn=1");
}

export async function createGoalAction(profileId: string, fd: FormData) {
  return run(async () => {
    await createGoal(await currentActor(), profileId, goalSchema.parse(Object.fromEntries(fd)));
    revalidatePath("/learning");
    return "Goal added.";
  });
}

export async function updateGoalStatusAction(goalId: string, status: GoalStatus) {
  return run(async () => {
    await updateGoalStatus(await currentActor(), goalId, status);
    revalidatePath("/learning");
  });
}

export async function deleteGoalAction(goalId: string) {
  return run(async () => {
    await deleteGoal(await currentActor(), goalId);
    revalidatePath("/learning");
  });
}
