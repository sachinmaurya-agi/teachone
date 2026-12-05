import Link from "next/link";
import { ArrowRight, BookOpen, CalendarCheck, HandHeart, Search, ShieldCheck, UserPlus } from "lucide-react";
import { HeroIllustration } from "@/components/hero-illustration";
import { TutorCard } from "@/components/tutor-card";
import { Badge, ButtonLink, Card, Container } from "@/components/ui";
import { db } from "@/lib/db";
import { getImpactStats } from "@/lib/services/impact-service";
import { APPROVED_TUTOR_WHERE, PUBLIC_TUTOR_INCLUDE, getTutorPublicStats, toPublicTutor } from "@/lib/services/tutor-service";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";

const FAQ = [
  {
    q: "Is TeachOne really free?",
    a: "Yes. TeachOne does not charge learners, guardians or volunteers. There are no subscriptions, commissions or paid sessions.",
  },
  {
    q: "Who can volunteer as a tutor?",
    a: "Adults who know a subject well — university students, professionals, retired teachers and enthusiasts. Every application is reviewed by our moderators before the tutor can be booked.",
  },
  {
    q: "How are learners under 18 protected?",
    a: "Learners under 18 can only join through a parent or guardian account. Guardians give consent, book every session, and must be present (or arrange approved institutional supervision). There is no private messaging, and minors' profiles are never public.",
  },
  {
    q: "How do sessions happen?",
    a: "Sessions are online, 30 or 60 minutes long. After a tutor accepts a request, a private meeting room is created and shown only to the session's participants. Sessions are not recorded.",
  },
  {
    q: "How are volunteer hours counted?",
    a: "Only after the tutor submits a completion record and the learner (or guardian) confirms the session took place. Cancelled or unconfirmed sessions never count.",
  },
  {
    q: "What if something feels wrong?",
    a: "Every session has a ‘Report a concern’ option. Reports go to a restricted safeguarding team, and you receive an acknowledgement with a reference number.",
  },
];

export default async function HomePage() {
  const [stats, tutors, categories, stories] = await Promise.all([
    getImpactStats(),
    db.tutorProfile.findMany({ where: APPROVED_TUTOR_WHERE, include: PUBLIC_TUTOR_INCLUDE, orderBy: { approvalDate: "asc" }, take: 3 }),
    db.subjectCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: { subjects: { where: { activeStatus: true }, orderBy: { name: "asc" }, take: 6 } },
    }),
    db.story.findMany({ where: { published: true }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  const tutorStats = await getTutorPublicStats(tutors.map((t) => t.id));

  return (
    <>
      {/* Hero */}
      <section className="bg-white">
        <Container className="grid items-center gap-10 py-16 md:grid-cols-2 md:py-24">
          <div>
            <Badge tone="accent" className="mb-4">Free · Volunteer-powered · Safe by design</Badge>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              One Hour Can <span className="text-brand">Change a Life.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted">
              Someone out there wants to learn something. Someone like you already knows it. TeachOne brings them together.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/tutors" size="lg">
                <Search /> I Want to Learn
              </ButtonLink>
              <ButtonLink href="/become-a-tutor" size="lg" variant="accent">
                <HandHeart /> I Want to Teach
              </ButtonLink>
            </div>
            <Link href="#how-it-works" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              Explore how it works <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="flex justify-center">
            <HeroIllustration />
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 py-16">
        <Container>
          <h2 className="text-center text-3xl font-bold tracking-tight">How TeachOne works</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted">Simple for learners, flexible for volunteers — as little as 30 minutes a week.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {[
              {
                title: "For learners & guardians",
                steps: [
                  { icon: <UserPlus />, t: "Create a free profile", d: "Tell us your subjects and level. Under 18? A guardian sets it up." },
                  { icon: <Search />, t: "Find a matched volunteer", d: "See explainable recommendations by subject, level, language and time." },
                  { icon: <CalendarCheck />, t: "Book a 30–60 min session", d: "Pick a real open slot. Learn online, then share feedback." },
                ],
              },
              {
                title: "For volunteer tutors",
                steps: [
                  { icon: <HandHeart />, t: "Apply to volunteer", d: "Share your subjects, background and weekly availability." },
                  { icon: <ShieldCheck />, t: "Get verified", d: "Moderators review every application before you appear in the directory." },
                  { icon: <BookOpen />, t: "Teach & track impact", d: "Accept requests, teach, and earn confirmed hours, badges and a certificate." },
                ],
              },
            ].map((col) => (
              <Card key={col.title} className="p-6">
                <h3 className="text-lg font-semibold">{col.title}</h3>
                <ol className="mt-4 flex flex-col gap-4">
                  {col.steps.map((s, i) => (
                    <li key={s.t} className="flex gap-4">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand [&_svg]:size-5" aria-hidden>
                        {s.icon}
                      </span>
                      <div>
                        <p className="font-medium">
                          <span className="sr-only">Step {i + 1}: </span>
                          {s.t}
                        </p>
                        <p className="text-sm text-muted">{s.d}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured subjects */}
      <section className="bg-white py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Featured subjects</h2>
              <p className="mt-2 text-muted">From school maths to Python to spoken English.</p>
            </div>
            <ButtonLink href="/subjects" variant="outline">All subjects</ButtonLink>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((c) => (
              <Card key={c.id} className="p-5">
                <h3 className="font-semibold">{c.name}</h3>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {c.subjects.map((s) => (
                    <li key={s.id}>
                      <Link href={`/tutors?subject=${s.id}`} className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium hover:bg-brand-soft hover:text-brand">
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured tutors */}
      <section className="py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight">Featured volunteer tutors</h2>
              <p className="mt-2 text-muted">Every tutor listed has been reviewed and approved.</p>
            </div>
            <ButtonLink href="/tutors" variant="outline">Find a Volunteer Tutor</ButtonLink>
          </div>
          {tutors.length ? (
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {tutors.map((t) => (
                <TutorCard key={t.id} tutor={toPublicTutor(t, tutorStats.get(t.id))} />
              ))}
            </div>
          ) : (
            <p className="mt-8 text-muted">Our first volunteers are being reviewed. Check back soon — or become one!</p>
          )}
        </Container>
      </section>

      {/* Impact */}
      <section className="bg-brand py-16 text-white">
        <Container>
          <h2 className="text-3xl font-bold tracking-tight">Community impact</h2>
          <p className="mt-2 text-indigo-200">Counted only from confirmed, completed sessions.</p>
          {stats.completedSessions === 0 ? (
            <p className="mt-8 max-w-2xl text-lg text-indigo-100">
              TeachOne is just getting started. These numbers appear as soon as the first sessions are completed and confirmed by learners. We never estimate or round them up.
            </p>
          ) : (
            <dl className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4">
              {[
                { label: "Confirmed teaching hours", value: formatHours(stats.totalMinutes) },
                { label: "Completed sessions", value: stats.completedSessions },
                { label: "Learners supported", value: stats.learnersSupported },
                { label: "Approved volunteers", value: stats.approvedTutors },
              ].map((s) => (
                <div key={s.label}>
                  <dt className="text-sm text-indigo-200">{s.label}</dt>
                  <dd className="mt-1 text-4xl font-extrabold">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <ButtonLink href="/impact" variant="accent" className="mt-8">See the full impact dashboard</ButtonLink>
        </Container>
      </section>

      {/* Stories — only shown once participants have consented to share real stories */}
      {stories.length ? (
        <section id="stories" className="scroll-mt-20 py-16">
          <Container>
            <h2 className="text-3xl font-bold tracking-tight">Small Hours. Big Stories.</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {stories.map((s) => (
                <Card key={s.id} className="flex flex-col p-6">
                  <Badge tone={s.kind === "VERIFIED_TESTIMONIAL" ? "success" : "neutral"} className="self-start">
                    {s.kind === "VERIFIED_TESTIMONIAL" ? "Verified testimonial" : "Illustrative story"}
                  </Badge>
                  <h3 className="mt-3 font-semibold">{s.title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted">{s.body}</p>
                  <p className="mt-4 text-xs font-medium">— {s.attribution}</p>
                </Card>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 bg-white py-16">
        <Container className="max-w-3xl">
          <h2 className="text-3xl font-bold tracking-tight">Frequently asked questions</h2>
          <div className="mt-8 divide-y divide-line rounded-2xl border border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="flex items-center justify-between gap-4 font-medium">
                  {f.q}
                  <span aria-hidden className="text-brand transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </Container>
      </section>

      {/* Closing CTA */}
      <section className="py-16">
        <Container>
          <Card className="flex flex-col items-center gap-4 p-10 text-center">
            <p className="max-w-2xl text-xl font-semibold">
              You don&apos;t need to change the whole world in one day. You can start by helping one person understand one thing.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/become-a-tutor" variant="accent">Become a Volunteer Tutor</ButtonLink>
              <ButtonLink href="/tutors" variant="outline">Find a Volunteer Tutor</ButtonLink>
            </div>
          </Card>
        </Container>
      </section>
    </>
  );
}
