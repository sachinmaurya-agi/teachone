import Link from "next/link";
import { Container } from "./ui";
import { Logo } from "./site-header";

export function SiteFooter() {
  const groups = [
    {
      title: "Platform",
      links: [
        { href: "/tutors", label: "Find a volunteer tutor" },
        { href: "/become-a-tutor", label: "Become a volunteer tutor" },
        { href: "/subjects", label: "Explore subjects" },
        { href: "/impact", label: "Community impact" },
      ],
    },
    {
      title: "Learn more",
      links: [
        { href: "/#how-it-works", label: "How TeachOne works" },
        { href: "/#faq", label: "Frequently asked questions" },
        { href: "/#stories", label: "Learning stories" },
      ],
    },
    {
      title: "Trust & support",
      links: [
        { href: "/safeguarding", label: "Safeguarding policy" },
        { href: "/privacy", label: "Privacy" },
        { href: "/report", label: "Report a concern" },
      ],
    },
  ];
  return (
    <footer className="mt-20 border-t border-line bg-white">
      <Container className="grid gap-10 py-12 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted">One Hour. One Learner. One Better Future. Free, community-powered learning — no fees, subscriptions or commissions.</p>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="text-sm font-semibold">{g.title}</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-muted hover:text-brand">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <Container className="border-t border-line py-6 text-xs text-muted">
        TeachOne certificates record volunteering activity; they are not accredited teaching qualifications.
      </Container>
    </footer>
  );
}
