import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "./ui";

export async function RecentActivity({ userId, timezone }: { userId: string; timezone: string }) {
  const items = await db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5 });
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Recent activity</CardTitle>
        <Link href="/notifications" className="text-sm font-semibold text-brand hover:underline">All notifications</Link>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <ul className="flex flex-col gap-3">
            {items.map((n) => (
              <li key={n.id} className="text-sm">
                <p className="font-medium">{n.link ? <Link href={n.link} className="hover:text-brand">{n.title}</Link> : n.title}</p>
                <p className="text-muted">{n.description}</p>
                <p className="text-xs text-muted">{formatDateTime(n.createdAt, timezone)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nothing yet" />
        )}
      </CardContent>
    </Card>
  );
}
