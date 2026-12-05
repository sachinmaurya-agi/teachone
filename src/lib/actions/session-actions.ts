"use server";

import { revalidatePath } from "next/cache";
import { rateLimit } from "../rate-limit";
import { createSafetyReport } from "../services/report-service";
import { confirmAttendance, markNoShow, submitCompletion, submitFeedback } from "../services/session-service";
import { completionSchema, feedbackSchema, reportSchema } from "../validation";
import { currentActor, run } from "./util";

export async function submitCompletionAction(sessionId: string, fd: FormData) {
  return run(async () => {
    await submitCompletion(await currentActor(), sessionId, completionSchema.parse(Object.fromEntries(fd)));
    revalidatePath(`/sessions/${sessionId}`);
    return "Completion record submitted. The learner or guardian will be asked to confirm.";
  });
}

export async function markNoShowAction(sessionId: string) {
  return run(async () => {
    await markNoShow(await currentActor(), sessionId);
    revalidatePath(`/sessions/${sessionId}`);
    return "Recorded as a no-show.";
  });
}

export async function confirmAttendanceAction(sessionId: string, fd: FormData) {
  return run(async () => {
    const attended = fd.get("attended") === "yes";
    const result = await confirmAttendance(await currentActor(), sessionId, attended, String(fd.get("note") ?? ""));
    revalidatePath(`/sessions/${sessionId}`);
    return result.status === "COMPLETED"
      ? "Thank you! The session is confirmed and the volunteer's hours were recorded."
      : "Thanks for letting us know. A moderator will review this session.";
  });
}

export async function submitFeedbackAction(sessionId: string, fd: FormData) {
  return run(async () => {
    const result = await submitFeedback(await currentActor(), sessionId, feedbackSchema.parse(Object.fromEntries(fd)));
    revalidatePath(`/sessions/${sessionId}`);
    return result.moderationStatus === "FLAGGED"
      ? "Thank you. Your comment will be checked by a moderator before the tutor sees it."
      : "Thank you for your feedback!";
  });
}

export async function reportConcernAction(fd: FormData) {
  return run(async () => {
    const actor = await currentActor();
    await rateLimit(`report:${actor.id}`, 10, 3600);
    const report = await createSafetyReport(actor, reportSchema.parse(Object.fromEntries(fd)));
    return `Report ${report.reference} received. Our safety team will review it. If anyone is in immediate danger, contact local emergency services.`;
  });
}
