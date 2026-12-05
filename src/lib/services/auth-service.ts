import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "../db";
import { appUrl, sendEmail } from "../email";
import { ConflictError, ValidationError } from "../errors";
import { getSetting } from "../settings";
import { safeTimezone } from "../time";
import { randomToken, sha256 } from "../tokens";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  role: Extract<Role, "LEARNER" | "GUARDIAN" | "TUTOR">;
  country: string;
  preferredLanguage: string;
  timezone: string;
  confirmAdult: boolean;
}) {
  if (!["LEARNER", "GUARDIAN", "TUTOR"].includes(input.role)) throw new ValidationError("Invalid role.");
  if (!input.confirmAdult) {
    const age = await getSetting("minimumIndependentAge");
    throw new ValidationError(
      input.role === "LEARNER"
        ? `Individual learner accounts are for people aged ${age}+. Learners under ${age} join through a parent or guardian account.`
        : `You must be ${age} or older to create this account.`,
    );
  }
  const email = input.email.toLowerCase();
  const exists = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) throw new ConflictError("An account with this email already exists. Try logging in.");

  const user = await db.user.create({
    data: {
      name: input.name,
      email,
      passwordHash: await hashPassword(input.password),
      role: input.role,
      country: input.country,
      preferredLanguage: input.preferredLanguage,
      timezone: safeTimezone(input.timezone),
    },
  });
  await sendVerificationEmail(user.id);
  await sendEmail({
    to: user.email,
    subject: "Welcome to TeachOne",
    text: `Hi ${user.name},\n\nWelcome to TeachOne — one hour can change a life.\n\n${
      user.role === "TUTOR"
        ? "Next step: complete your volunteer application so our team can review it."
        : "Next step: set up your learning profile and find a volunteer tutor."
    }\n\n${appUrl("/dashboard")}\n\n— TeachOne`,
  });
  return user;
}

export async function authenticate(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  // Always run bcrypt to keep timing similar for unknown emails.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!user || !ok) return { ok: false as const, error: "Incorrect email or password." };
  if (user.accountStatus === "SUSPENDED")
    return { ok: false as const, error: "This account is suspended. Please contact support." };
  if (user.accountStatus === "DEACTIVATED") return { ok: false as const, error: "This account has been deactivated." };
  return { ok: true as const, user };
}

async function createToken(userId: string, type: "EMAIL_VERIFY" | "PASSWORD_RESET", ttlMinutes: number) {
  const token = randomToken();
  await db.authToken.create({
    data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMinutes * 60000) },
  });
  return token;
}

export async function sendVerificationEmail(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.emailVerified) return null;
  const token = await createToken(user.id, "EMAIL_VERIFY", 60 * 24 * 3);
  await sendEmail({
    to: user.email,
    subject: "Verify your TeachOne email",
    text: `Hi ${user.name},\n\nPlease confirm your email address:\n${appUrl(`/verify-email?token=${token}`)}\n\nThis link expires in 3 days.\n\n— TeachOne`,
  });
  return token;
}

export async function verifyEmail(token: string) {
  const record = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== "EMAIL_VERIFY" || record.usedAt || record.expiresAt < new Date()) return false;
  await db.$transaction([
    db.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: record.userId }, data: { emailVerified: new Date() } }),
  ]);
  return true;
}

export async function requestPasswordReset(email: string) {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || user.accountStatus !== "ACTIVE") return null; // do not reveal whether the account exists
  const token = await createToken(user.id, "PASSWORD_RESET", 60);
  await sendEmail({
    to: user.email,
    subject: "Reset your TeachOne password",
    text: `Hi ${user.name},\n\nUse this link to choose a new password (valid for 1 hour):\n${appUrl(`/reset-password?token=${token}`)}\n\nIf you did not ask for this, you can ignore this email.\n\n— TeachOne`,
  });
  return token;
}

export async function resetPassword(token: string, newPassword: string) {
  const record = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!record || record.type !== "PASSWORD_RESET" || record.usedAt || record.expiresAt < new Date()) {
    throw new ValidationError("This reset link is invalid or has expired. Please request a new one.");
  }
  await db.$transaction([
    db.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: record.userId }, data: { passwordHash: await hashPassword(newPassword) } }),
    db.authSession.deleteMany({ where: { userId: record.userId } }),
  ]);
}

export async function changePassword(userId: string, current: string, next: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(current, user.passwordHash))) throw new ValidationError("Your current password is incorrect.");
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
}
