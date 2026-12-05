import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/permissions";
import { registerUser } from "@/lib/services/auth-service";
import { getBookableSlots } from "@/lib/services/tutor-service";

export async function resetDb() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}

export const asActor = (u: { id: string; role: Role; name: string; emailVerified?: Date | null }): Actor => ({
  id: u.id,
  role: u.role,
  accountStatus: "ACTIVE",
  name: u.name,
  emailVerified: u.emailVerified ?? null,
});

let counter = 0;
export async function makeUser(role: "LEARNER" | "GUARDIAN" | "TUTOR", name = `${role.toLowerCase()} ${++counter}`) {
  const user = await registerUser({
    name,
    email: `${role.toLowerCase()}${++counter}-${Date.now()}@test.local`,
    password: "Passw0rd!",
    role,
    country: "India",
    preferredLanguage: "English",
    timezone: "Asia/Kolkata",
    confirmAdult: true,
  });
  return asActor(user);
}

export async function makeStaff(role: "ADMIN" | "MODERATOR") {
  const u = await db.user.create({
    data: { name: `${role} user`, email: `${role.toLowerCase()}-${++counter}@test.local`, passwordHash: "x", role, timezone: "Asia/Kolkata" },
  });
  return asActor(u);
}

export async function seedSubjects() {
  const cat = await db.subjectCategory.create({ data: { name: `Cat ${++counter}` } });
  const python = await db.subject.create({ data: { name: "Python", slug: `python-${counter}`, categoryId: cat.id } });
  const maths = await db.subject.create({ data: { name: "Mathematics", slug: `maths-${counter}`, categoryId: cat.id } });
  return { python, maths };
}

/** Every day, 08:00–22:00 tutor-local, so slots always exist in tests. */
export const ALL_WEEK = Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, startMinute: 8 * 60, endMinute: 22 * 60 }));

export async function firstSlots(tutorProfileId: string, n = 3, duration = 60) {
  return (await getBookableSlots(tutorProfileId)).filter((s) => s.maxDuration >= duration).slice(0, n).map((s) => s.start.toISOString());
}

/** Moves a session into the past so completion can be recorded (simulates time passing). */
export async function moveSessionToPast(sessionId: string) {
  const s = await db.learningSession.findUniqueOrThrow({ where: { id: sessionId } });
  const duration = s.scheduledEnd.getTime() - s.scheduledStart.getTime();
  const start = new Date(Date.now() - duration - 5 * 60000);
  await db.learningSession.update({ where: { id: sessionId }, data: { scheduledStart: start, scheduledEnd: new Date(start.getTime() + duration) } });
}
