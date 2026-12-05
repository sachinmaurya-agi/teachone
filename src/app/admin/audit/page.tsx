import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { listAuditLogs } from "@/lib/services/admin-service";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const actor = await requireRole(["ADMIN"]);
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { logs, pageCount } = await listAuditLogs(actor, page);
  return (
    <>
      <PageHeader title="Audit log" description="Sensitive administrative actions, newest first." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-muted">
            <tr><th className="p-3">When</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Entity</th><th className="p-3">Details</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap p-3 text-muted">{formatDateTime(l.createdAt, actor.timezone)}</td>
                <td className="p-3">{l.actor ? `${l.actor.name} (${l.actor.role.toLowerCase()})` : "System"}</td>
                <td className="p-3 font-mono text-xs">{l.action}</td>
                <td className="p-3 text-xs">{l.entityType} <span className="font-mono text-muted">{l.entityId.slice(-8)}</span></td>
                <td className="max-w-xs truncate p-3 font-mono text-xs text-muted">{l.metadata ? JSON.stringify(l.metadata) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Pagination">
        {page > 1 ? <ButtonLink href={`/admin/audit?page=${page - 1}`} variant="outline" size="sm">Newer</ButtonLink> : null}
        <span className="text-sm text-muted">Page {page} of {pageCount}</span>
        {page < pageCount ? <ButtonLink href={`/admin/audit?page=${page + 1}`} variant="outline" size="sm">Older</ButtonLink> : null}
      </nav>
    </>
  );
}
