import { headers } from "next/headers";
import { ZodError } from "zod";
import { getCurrentUser } from "../auth";
import { AppError, ForbiddenError } from "../errors";
import { firstIssue } from "../validation";

export type ActionResult = { ok?: boolean; error?: string; message?: string } | undefined | void;

/** Runs a mutation and converts known errors into user-friendly messages. */
export async function run(fn: () => Promise<string | void>): Promise<{ ok?: boolean; error?: string; message?: string }> {
  try {
    const message = await fn();
    return { ok: true, message: message || undefined };
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    if (e instanceof ZodError) return { error: firstIssue(e) };
    console.error("[action] unexpected error", e);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function currentActor() {
  const user = await getCurrentUser();
  if (!user) throw new ForbiddenError("Please log in to continue.");
  return user;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : null;
}
