"use server";

import { redirect } from "next/navigation";
import { createLoginSession, dashboardPathFor, destroyLoginSession, getCurrentUser } from "../auth";
import { rateLimit } from "../rate-limit";
import {
  authenticate,
  changePassword,
  registerUser,
  requestPasswordReset,
  resetPassword,
  sendVerificationEmail,
} from "../services/auth-service";
import { ValidationError } from "../errors";
import { loginSchema, passwordSchema, registerSchema } from "../validation";
import { clientIp, currentActor, run, safeNext } from "./util";

export async function registerAction(fd: FormData) {
  let destination = "/dashboard";
  const res = await run(async () => {
    await rateLimit(`register:${await clientIp()}`, 10, 3600);
    const input = registerSchema.parse(Object.fromEntries(fd));
    const user = await registerUser(input);
    await createLoginSession(user.id);
    destination =
      user.role === "TUTOR" ? "/become-a-tutor" : user.role === "GUARDIAN" ? "/guardian/learners/new" : "/onboarding/learner";
  });
  if (res.error) return res;
  redirect(destination);
}

export async function loginAction(fd: FormData) {
  let destination = "/dashboard";
  const res = await run(async () => {
    const input = loginSchema.parse(Object.fromEntries(fd));
    await rateLimit(`login:${await clientIp()}:${input.email}`, 10, 900);
    const result = await authenticate(input.email, input.password);
    if (!result.ok) throw new ValidationError(result.error);
    await createLoginSession(result.user.id);
    destination = safeNext(fd.get("next")) ?? dashboardPathFor(result.user.role);
  });
  if (res.error) return res;
  redirect(destination);
}

export async function logoutAction() {
  await destroyLoginSession();
  redirect("/");
}

export async function forgotPasswordAction(fd: FormData) {
  return run(async () => {
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    if (!email.includes("@")) throw new ValidationError("Enter a valid email address.");
    await rateLimit(`reset:${await clientIp()}`, 5, 3600);
    await requestPasswordReset(email);
    return "If an account exists for that email, we've sent a reset link. It expires in 1 hour.";
  });
}

export async function resetPasswordAction(fd: FormData) {
  const res = await run(async () => {
    const password = passwordSchema.parse(fd.get("password"));
    if (password !== fd.get("confirm")) throw new ValidationError("The passwords do not match.");
    await resetPassword(String(fd.get("token") ?? ""), password);
  });
  if (res.error) return res;
  redirect("/login?reset=1");
}

export async function resendVerificationAction() {
  return run(async () => {
    const user = await currentActor();
    await rateLimit(`verify:${user.id}`, 3, 3600);
    await sendVerificationEmail(user.id);
    return "Verification email sent. Please check your inbox.";
  });
}

export async function changePasswordAction(fd: FormData) {
  return run(async () => {
    const user = await currentActor();
    const next = passwordSchema.parse(fd.get("newPassword"));
    if (next !== fd.get("confirm")) throw new ValidationError("The new passwords do not match.");
    await changePassword(user.id, String(fd.get("currentPassword") ?? ""), next);
    return "Password updated.";
  });
}

export async function redirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
}
