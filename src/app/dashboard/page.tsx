import Link from "next/link";
import { redirect } from "next/navigation";
import { Target } from "lucide-react";
import { LearnerOverview } from "@/components/learner-overview";
import { RecentActivity } from "@/components/recent-activity";
import { VerifyEmailBanner } from "@/components/verify-banner";
import { Alert, Badge, ButtonLink, Card, CardContent, CardHeader, CardTitle, Container, EmptyState, PageHeader } from "@/components/ui";
import { dashboardPathFor, requireUser } from "@/lib/auth";
import { GOAL_STATUS_LABEL, educationLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { getMyLearnerProfiles } from "@/lib/services/learner-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ requested?: string; welcome?: string; denied?: string }> }) {
  const user = await requireUser("/dashboard");
  const sp = await searchParams;
  if (user.role !== "LEARNER") {
    redirect(`${dashboardPathFor(user.role)}${sp.denied ? "?denied=1" : ""}`);
  }
  const [profile] = await getMyLearnerProfiles(user);
  if (!profile) redirect("/onboarding/learner");
  const goals = await db.learningGoal.findMany({
    where: { learnerProfileId: profile.id, status: { not: "COMPLETED" } },
    include: { subject: true },
    orderBy: { createdAt: "desc" },
    take: 4,
  });

  return (
    <Container className="py-10">
      <PageHeader
        title={`Welcome, ${profile.displayName.split(" ")[0]} 👋`}
        description="Every question you ask is a step forward. Here's your learning at a glance."
        actions={
          <>
            <ButtonLink href="/tutors">Find a tutor</ButtonLink>
            <ButtonLink href="/onboarding/learner" variant="outline">Edit profile</ButtonLink>
          </>
        }
      />
      {sp.denied ? <Alert tone="warning" className="mb-6">That page isn't available for your account type.</Alert> : null}
      {sp.requested ? <Alert tone="success" title="Request sent" className="mb-6">The tutor has been notified. You'll get a notification when they respond.</Alert> : null}
      {sp.welcome ? <Alert tone="success" title="Profile saved" className="mb-6">Here are tutors who match what you want to learn.</Alert> : null}
      <VerifyEmailBanner verified={Boolean(user.emailVerified)} />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Current learning goals</CardTitle>
            <Link href="/learning" className="text-sm font-semibold text-brand hover:underline">Manage goals</Link>
          </CardHeader>
          <CardContent>
            {goals.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {goals.map((g) => (
                  <li key={g.id} className="flex gap-3 rounded-xl border border-line p-3">
                    <Target className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
                    <div>
                      <p className="font-medium">{g.title}</p>
                      <p className="text-xs text-muted">{g.subject?.name ?? "General"} · {GOAL_STATUS_LABEL[g.status]}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No goals yet" action={<ButtonLink href="/learning" size="sm" variant="outline">Add a learning goal</ButtonLink>} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Your subjects</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {profile.subjects.map((s) => <Badge key={s.subjectId} tone="brand">{s.subject.name}</Badge>)}
            </div>
            <p className="mt-3 text-sm text-muted">Level: {educationLabel(profile.educationLevel)} · Language: {profile.preferredLanguage}</p>
          </CardContent>
        </Card>
      </div>

      <LearnerOverview user={user} profileId={profile.id} displayName="you" />
      <div className="mt-6">
        <RecentActivity userId={user.id} timezone={user.timezone} />
      </div>
    </Container>
  );
}
