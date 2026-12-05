import Link from "next/link";
import type { Role } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { Badge, Button, ButtonLink, Card, Input, PageHeader, Select } from "@/components/ui";
import { changeRoleAction, setAccountStatusAction } from "@/lib/actions/admin-actions";
import { requireRole } from "@/lib/auth";
import { listUsers } from "@/lib/services/admin-service";
import { formatDate } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users" };

const ROLES: Role[] = ["LEARNER", "GUARDIAN", "TUTOR", "MODERATOR", "ADMIN"];

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; page?: string }> }) {
  const actor = await requireRole(["ADMIN", "MODERATOR"]);
  const sp = await searchParams;
  const role = ROLES.includes(sp.role as Role) ? (sp.role as Role) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const { users, pageCount, total } = await listUsers(actor, sp.q, role, page);

  return (
    <>
      <PageHeader title="Users" description={`${total} accounts. Suspensions sign the user out immediately and are audit-logged.`} />
      <form method="get" className="mb-6 flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={sp.q} placeholder="Search name or email" className="max-w-xs" aria-label="Search users" />
        <Select name="role" defaultValue={sp.role ?? ""} className="max-w-44" aria-label="Role">
          <option value="">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
        </Select>
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <Card className="divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{u.name}</p>
              <p className="truncate text-sm text-muted">{u.email} · joined {formatDate(u.createdAt, actor.timezone)} {u.emailVerified ? "· verified" : ""}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{u.role.toLowerCase()}</Badge>
              <Badge tone={u.accountStatus === "ACTIVE" ? "success" : "danger"}>{u.accountStatus.toLowerCase()}</Badge>
            </div>
            {u.id !== actor.id && u.accountStatus !== "DEACTIVATED" && (actor.role === "ADMIN" || (u.role !== "ADMIN" && u.role !== "MODERATOR")) ? (
              <details className="lg:w-80">
                <summary className="text-sm font-semibold text-brand">Manage</summary>
                <div className="mt-2 flex flex-col gap-3">
                  <ActionForm action={setAccountStatusAction.bind(null, u.id)} submitLabel={u.accountStatus === "ACTIVE" ? "Suspend account" : "Reactivate account"} submitVariant={u.accountStatus === "ACTIVE" ? "danger" : "success"}>
                    <input type="hidden" name="status" value={u.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                    <Input name="reason" required placeholder="Reason (audit log)" aria-label="Reason" />
                  </ActionForm>
                  {actor.role === "ADMIN" ? (
                    <ActionForm action={changeRoleAction.bind(null, u.id)} submitLabel="Change role" submitVariant="outline" inline>
                      <Select name="role" defaultValue={u.role} aria-label="New role" className="h-9 w-40">
                        {ROLES.map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
                      </Select>
                    </ActionForm>
                  ) : null}
                </div>
              </details>
            ) : null}
          </div>
        ))}
      </Card>
      {pageCount > 1 ? (
        <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Pagination">
          {page > 1 ? <ButtonLink variant="outline" size="sm" href={`/admin/users?${new URLSearchParams({ ...sp, page: String(page - 1) } as Record<string, string>)}`}>Previous</ButtonLink> : null}
          <span className="text-sm text-muted">Page {page} of {pageCount}</span>
          {page < pageCount ? <ButtonLink variant="outline" size="sm" href={`/admin/users?${new URLSearchParams({ ...sp, page: String(page + 1) } as Record<string, string>)}`}>Next</ButtonLink> : null}
        </nav>
      ) : null}
      <p className="mt-4 text-xs text-muted"><Link href="/admin/audit" className="underline">View audit log</Link></p>
    </>
  );
}
