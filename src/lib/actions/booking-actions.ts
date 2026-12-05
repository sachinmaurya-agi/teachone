"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { rateLimit } from "../rate-limit";
import {
  acceptSessionRequest,
  cancelSession,
  cancelSessionRequest,
  createSessionRequest,
  declineSessionRequest,
  proposeNewTime,
  respondToProposal,
} from "../services/booking-service";
import { proposeTimeSchema, sessionRequestSchema } from "../validation";
import { currentActor, run } from "./util";

export async function requestSessionAction(fd: FormData) {
  let destination = "/dashboard";
  const res = await run(async () => {
    const actor = await currentActor();
    await rateLimit(`request:${actor.id}`, 15, 3600);
    const input = sessionRequestSchema.parse(Object.fromEntries(fd));
    await createSessionRequest(actor, input);
    destination = actor.role === "GUARDIAN" ? `/guardian/dashboard?learner=${input.learnerProfileId}&requested=1` : "/dashboard?requested=1";
  });
  if (res.error) return res;
  redirect(destination);
}

function refreshDashboards() {
  revalidatePath("/tutor/dashboard");
  revalidatePath("/dashboard");
  revalidatePath("/guardian/dashboard");
}

export async function acceptRequestAction(requestId: string) {
  let sessionId = "";
  const res = await run(async () => {
    sessionId = (await acceptSessionRequest(await currentActor(), requestId)).id;
  });
  if (res.error) return res;
  refreshDashboards();
  redirect(`/sessions/${sessionId}?scheduled=1`);
}

export async function declineRequestAction(requestId: string, fd: FormData) {
  return run(async () => {
    await declineSessionRequest(await currentActor(), requestId, String(fd.get("message") ?? "").trim() || undefined);
    refreshDashboards();
    return "Request declined.";
  });
}

export async function proposeTimeAction(requestId: string, fd: FormData) {
  return run(async () => {
    const input = proposeTimeSchema.parse(Object.fromEntries(fd));
    await proposeNewTime(await currentActor(), requestId, input.start, input.message);
    refreshDashboards();
    return "New time suggested to the learner.";
  });
}

export async function respondProposalAction(requestId: string, accept: boolean) {
  let sessionId: string | null = null;
  const res = await run(async () => {
    sessionId = (await respondToProposal(await currentActor(), requestId, accept))?.id ?? null;
  });
  if (res.error) return res;
  refreshDashboards();
  if (sessionId) redirect(`/sessions/${sessionId}?scheduled=1`);
  return { ok: true, message: "Suggestion declined." };
}

export async function cancelRequestAction(requestId: string) {
  return run(async () => {
    await cancelSessionRequest(await currentActor(), requestId);
    refreshDashboards();
    return "Request cancelled.";
  });
}

export async function cancelSessionAction(sessionId: string, fd: FormData) {
  return run(async () => {
    await cancelSession(await currentActor(), sessionId, String(fd.get("reason") ?? "").trim() || undefined);
    refreshDashboards();
    revalidatePath(`/sessions/${sessionId}`);
    return "Session cancelled.";
  });
}
