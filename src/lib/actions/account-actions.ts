"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { destroyLoginSession } from "../auth";
import { db } from "../db";
import { ValidationError } from "../errors";
import { deactivateAccount, updateAccount } from "../services/admin-service";
import { accountSchema } from "../validation";
import { currentActor, run } from "./util";

export async function updateAccountAction(fd: FormData) {
  return run(async () => {
    await updateAccount(await currentActor(), accountSchema.parse(Object.fromEntries(fd)));
    revalidatePath("/settings");
    return "Account settings saved.";
  });
}

export async function deactivateAccountAction(fd: FormData) {
  const res = await run(async () => {
    if (fd.get("confirm") !== "DELETE") throw new ValidationError('Type DELETE to confirm.');
    await deactivateAccount(await currentActor());
    await destroyLoginSession();
  });
  if (res.error) return res;
  redirect("/?deleted=1");
}

export async function markAllNotificationsReadAction() {
  return run(async () => {
    const actor = await currentActor();
    await db.notification.updateMany({ where: { userId: actor.id, readStatus: false }, data: { readStatus: true } });
    revalidatePath("/notifications");
  });
}
