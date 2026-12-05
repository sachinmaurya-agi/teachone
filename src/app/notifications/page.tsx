import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { markAllNotificationsReadAction } from "@/lib/actions/account-actions";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser("/notifications");
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((n) => !n.readStatus).length;
  return (
    <Container className="max-w-3xl py-10">
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={unread ? <ActionForm action={markAllNotificationsReadAction} submitLabel="Mark all as read" submitVariant="outline" inline /> : null}
      />
      {items.length ? (
        <Card className="divide-y divide-line">
          {items.map((n) => (
            <div key={n.id} className={`flex gap-3 p-4 ${n.readStatus ? "" : "bg-brand-soft/50"}`}>
              {!n.readStatus ? <span className="mt-2 size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" /> : <span className="size-2 shrink-0" />}
              <div className="min-w-0">
                <p className="font-medium">{n.link ? <Link href={n.link} className="hover:text-brand">{n.title}</Link> : n.title}</p>
                <p className="text-sm text-muted">{n.description}</p>
                <p className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt, user.timezone)}</p>
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <EmptyState title="No notifications yet" />
      )}
    </Container>
  );
}
