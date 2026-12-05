/**
 * Creates a TeachOne administrator account. Run it once after the first
 * deployment (and again whenever you need another administrator):
 *
 *   npm run admin:create -- --email you@example.com --name "Your Name"
 *
 * The password is read from the ADMIN_PASSWORD environment variable. If it is
 * not set, a strong random password is generated and printed once — log in
 * and change it under Settings.
 *
 * To target a hosted database, set DATABASE_URL for this command, e.g.
 *   DATABASE_URL="postgresql://…" npm run admin:create -- --email … --name …
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { passwordSchema } from "../src/lib/validation";

async function main() {
  const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });
  const email = values.email?.trim().toLowerCase();
  const name = values.name?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || name.length < 2) {
    console.error('Usage: npm run admin:create -- --email you@example.com --name "Your Name"');
    process.exit(1);
  }

  const generated = !process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD || `${randomBytes(12).toString("base64url")}7a`;
  const check = passwordSchema.safeParse(password);
  if (!check.success) {
    console.error(`ADMIN_PASSWORD is too weak: ${check.error.issues[0]?.message}`);
    process.exit(1);
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.error(
      existing.role === "ADMIN"
        ? `${email} is already an administrator.`
        : `An account with ${email} already exists (role: ${existing.role.toLowerCase()}). Use another email for the administrator account.`,
    );
    process.exit(1);
  }

  const user = await db.user.create({
    data: { name, email, role: "ADMIN", passwordHash: await bcrypt.hash(password, 12), emailVerified: new Date() },
  });
  await db.auditLog.create({ data: { action: "ADMIN_CREATED_FROM_CLI", entityType: "User", entityId: user.id, metadata: { email } } });

  console.log(`Administrator account created for ${email}.`);
  if (generated) {
    console.log(`Temporary password (shown only once): ${password}`);
    console.log("Log in and change it under Settings → Change password.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
