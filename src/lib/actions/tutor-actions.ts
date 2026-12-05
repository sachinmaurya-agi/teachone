"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ValidationError } from "../errors";
import { joinCampaign } from "../services/admin-service";
import { generateCertificate } from "../services/recognition-service";
import {
  addBlockedDate,
  removeBlockedDate,
  saveTutorApplication,
  setAvailability,
  updateMeetingLink,
} from "../services/tutor-service";
import { availabilitySchema, blockedDateSchema, formToObject, tutorApplicationSchema } from "../validation";
import { currentActor, run } from "./util";

export async function saveTutorApplicationAction(fd: FormData) {
  const submit = fd.get("intent") === "submit";
  return run(async () => {
    const input = tutorApplicationSchema.parse(formToObject(fd, ["subjectIds", "teachingLevels", "languages"]));
    await saveTutorApplication(await currentActor(), input, submit);
    revalidatePath("/become-a-tutor");
    revalidatePath("/tutor/dashboard");
    return submit ? "Application submitted. Our team will review it and notify you." : "Saved.";
  });
}

export async function saveAvailabilityAction(fd: FormData) {
  return run(async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(fd.get("windows") ?? "[]"));
    } catch {
      throw new ValidationError("Could not read availability.");
    }
    const windows = availabilitySchema.parse(parsed);
    await setAvailability(await currentActor(), windows, String(fd.get("timezone") ?? "UTC"));
    revalidatePath("/tutor/availability");
    return "Availability saved.";
  });
}

export async function addBlockedDateAction(fd: FormData) {
  return run(async () => {
    const input = blockedDateSchema.parse(Object.fromEntries(fd));
    await addBlockedDate(await currentActor(), input.date, input.reason);
    revalidatePath("/tutor/availability");
    return "Date blocked.";
  });
}

export async function removeBlockedDateAction(id: string) {
  return run(async () => {
    await removeBlockedDate(await currentActor(), id);
    revalidatePath("/tutor/availability");
  });
}

export async function updateMeetingLinkAction(sessionId: string, fd: FormData) {
  return run(async () => {
    await updateMeetingLink(await currentActor(), sessionId, String(fd.get("url") ?? "").trim());
    revalidatePath(`/sessions/${sessionId}`);
    return "Meeting link updated.";
  });
}

export async function generateCertificateAction() {
  let code = "";
  const res = await run(async () => {
    code = (await generateCertificate(await currentActor())).code;
  });
  if (res.error) return res;
  redirect(`/tutor/certificate?code=${code}`);
}

export async function joinCampaignAction(campaignId: string) {
  return run(async () => {
    await joinCampaign(await currentActor(), campaignId);
    revalidatePath("/tutor/dashboard");
    revalidatePath("/impact");
    return "You joined the campaign.";
  });
}
