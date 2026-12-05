import Link from "next/link";
import { Bell, Menu } from "lucide-react";
import { dashboardPathFor, getCurrentUser } from "@/lib/auth";
import { logoutAction } from "@/lib/actions/auth-actions";
import { db } from "@/lib/db";
import { Container, buttonVariants } from "./ui";
import { cn } from "@/lib/utils";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-ink" aria-label="TeachOne home">
      <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-lg bg-brand text-sm font-black text-white">
        1
      </span>
      <span className="text-lg">
        Teach<span className="text-brand">One</span>
      </span>
    </Link>
  );
}

const PUBLIC_LINKS = [
  { href: "/tutors", label: "Find a tutor" },
  { href: "/subjects", label: "Subjects" },
  { href: "/impact", label: "Impact" },
  { href: "/become-a-tutor", label: "Volunteer" },
];

export async function SiteHeader() {
  const user = await getCurrentUser();
  const unread = user ? await db.notification.count({ where: { userId: user.id, readStatus: false } }) : 0;
  const dashboard = user ? dashboardPathFor(user.role) : null;
  const learningLink = user && (user.role === "LEARNER" || user.role === "GUARDIAN") ? { href: "/learning", label: "My learning" } : null;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {PUBLIC_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-slate-100 hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/notifications"
                className="relative inline-flex size-10 items-center justify-center rounded-xl hover:bg-slate-100"
                aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
              >
                <Bell className="size-5" />
                {unread > 0 ? (
                  <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-ink">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </Link>
              <Link href={dashboard!} className={cn(buttonVariants({ size: "sm" }), "hidden sm:inline-flex")}>
                Dashboard
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
                Log in
              </Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>
                Join free
              </Link>
            </>
          )}
          <details className="group relative">
            <summary className="inline-flex size-10 items-center justify-center rounded-xl hover:bg-slate-100" aria-label="Open menu">
              <Menu className="size-5" />
            </summary>
            <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-line bg-white p-2 shadow-lg">
              {user ? (
                <p className="truncate px-3 py-2 text-xs text-muted">
                  Signed in as <span className="font-medium text-ink">{user.name}</span>
                </p>
              ) : null}
              <ul className="flex flex-col">
                {[
                  ...(user ? [{ href: dashboard!, label: "Dashboard" }] : []),
                  ...(learningLink ? [learningLink] : []),
                  ...PUBLIC_LINKS,
                  ...(user ? [{ href: "/notifications", label: "Notifications" }, { href: "/settings", label: "Account settings" }, { href: "/report", label: "Report a concern" }] : [{ href: "/login", label: "Log in" }, { href: "/register", label: "Create an account" }]),
                ].map((l) => (
                  <li key={l.href + l.label}>
                    <Link href={l.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
              {user ? (
                <form action={logoutAction} className="mt-1 border-t border-line pt-1">
                  <button type="submit" className="w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft">
                    Log out
                  </button>
                </form>
              ) : null}
            </div>
          </details>
        </div>
      </Container>
    </header>
  );
}
