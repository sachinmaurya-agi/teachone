import Link from "next/link";
import { Container } from "@/components/ui";
import { requireRole } from "@/lib/auth";

const NAV = [
  { href: "/admin", label: "Overview", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/tutors", label: "Tutor applications", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/reports", label: "Safeguarding", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/sessions", label: "Sessions", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/users", label: "Users", roles: ["ADMIN", "MODERATOR"] },
  { href: "/admin/subjects", label: "Subjects", roles: ["ADMIN"] },
  { href: "/admin/campaigns", label: "Campaigns", roles: ["ADMIN"] },
  { href: "/admin/stories", label: "Stories", roles: ["ADMIN"] },
  { href: "/admin/settings", label: "Settings & badges", roles: ["ADMIN"] },
  { href: "/admin/audit", label: "Audit log", roles: ["ADMIN"] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["ADMIN", "MODERATOR"], "/admin");
  return (
    <Container className="grid gap-8 py-10 lg:grid-cols-[220px_1fr]">
      <aside>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">{user.role === "ADMIN" ? "Administrator" : "Moderator"}</p>
        <nav aria-label="Administration" className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-white hover:text-ink">
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </Container>
  );
}
