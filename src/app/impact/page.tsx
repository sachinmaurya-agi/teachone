import { Clock, Globe2, GraduationCap, HandHeart, Layers, Target, UserCheck, Users } from "lucide-react";
import { HoursByMonthChart, HoursBySubjectChart } from "@/components/impact-charts";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Container, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { db } from "@/lib/db";
import { getCampaignsWithProgress, getImpactStats } from "@/lib/services/impact-service";
import { formatDate } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Community impact" };

export default async function ImpactPage() {
  const [stats, campaigns, stories] = await Promise.all([
    getImpactStats(),
    getCampaignsWithProgress(true),
    db.story.findMany({ where: { published: true }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);

  return (
    <Container className="py-12">
      <PageHeader
        title="Community impact"
        description="Every number below is calculated live from database records of confirmed, completed sessions — nothing is hardcoded."
      />

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Activity</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Confirmed teaching hours" value={formatHours(stats.totalMinutes)} icon={<Clock />} />
        <StatCard label="Completed learning sessions" value={stats.completedSessions} icon={<GraduationCap />} />
        <StatCard label="Subjects offered" value={stats.subjectsOffered} icon={<Layers />} />
        <StatCard label="Average session length" value={`${stats.averageSessionMinutes} min`} icon={<Clock />} />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-muted">Participation</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered volunteer tutors" value={stats.approvedTutors} icon={<HandHeart />} hint="Approved after review" />
        <StatCard label="Active volunteers" value={stats.activeVolunteers} icon={<UserCheck />} hint="Confirmed session in the last 90 days" />
        <StatCard label="Learners supported" value={stats.learnersSupported} icon={<Users />} hint={`${stats.returningLearners} returned for 2+ sessions`} />
        <StatCard label="Countries & regions served" value={stats.countriesServed} icon={<Globe2 />} hint="Where available" />
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-muted">Self-reported progress</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Learning goals completed" value={stats.goalsCompleted} icon={<Target />} hint={`${stats.goalCompletionRate}% of goals due or completed`} />
        <StatCard label="Tutor participation rate" value={`${stats.tutorParticipationRate}%`} icon={<UserCheck />} hint="Approved tutors active in last 90 days" />
        <StatCard label="Consistent volunteers" value={stats.consistentTutors} icon={<HandHeart />} hint="Volunteered in 3+ different months" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Confirmed hours per month</CardTitle>
            <CardDescription>Last 12 months</CardDescription>
          </CardHeader>
          <CardContent>
            <HoursByMonthChart data={stats.hoursByMonth} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Subject distribution</CardTitle>
            <CardDescription>Confirmed hours by subject (top 10)</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.hoursBySubject.length ? <HoursBySubjectChart data={stats.hoursBySubject} /> : <EmptyState title="No confirmed sessions yet" />}
          </CardContent>
        </Card>
      </div>

      <section className="mt-10" aria-labelledby="campaigns">
        <h2 id="campaigns" className="text-2xl font-bold tracking-tight">Community campaigns</h2>
        {campaigns.length ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((c) => (
              <Card key={c.id} className="flex flex-col gap-2 p-5">
                <p className="font-semibold">{c.title}</p>
                {c.subject ? <Badge tone="brand" className="self-start">{c.subject.name}</Badge> : null}
                <p className="text-sm text-muted">{c.description}</p>
                <div className="mt-auto h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={c.progress} aria-valuemin={0} aria-valuemax={c.targetSessions} aria-label={`${c.title} progress`}>
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, (c.progress / c.targetSessions) * 100)}%` }} />
                </div>
                <p className="text-xs text-muted">{c.progress} of {c.targetSessions} confirmed sessions · {c.volunteers} volunteers · ends {formatDate(c.endDate, "UTC")}</p>
              </Card>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-muted">No active campaigns right now.</p>
        )}
      </section>

      <section className="mt-10" aria-labelledby="stories">
        <h2 id="stories" className="text-2xl font-bold tracking-tight">Small Hours. Big Stories.</h2>
        {stories.length ? (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {stories.map((s) => (
              <Card key={s.id} className="p-5">
                <Badge tone={s.kind === "VERIFIED_TESTIMONIAL" ? "success" : "neutral"}>{s.kind === "VERIFIED_TESTIMONIAL" ? "Verified testimonial" : "Illustrative story"}</Badge>
                <p className="mt-2 font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-muted">{s.body}</p>
                <p className="mt-3 text-xs font-medium">— {s.attribution}</p>
              </Card>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-muted">No stories published yet.</p>
        )}
      </section>

      <Card className="mt-10">
        <CardHeader><CardTitle>How we calculate impact</CardTitle></CardHeader>
        <CardContent className="grid gap-4 text-sm md:grid-cols-2">
          <p><strong>Total teaching hours</strong> — sum of confirmed minutes from sessions that the tutor completed and the learner or guardian confirmed. Cancelled, disputed or unconfirmed sessions never count.</p>
          <p><strong>Learners supported</strong> — unique learner profiles with at least one confirmed completed session.</p>
          <p><strong>Tutor participation rate</strong> — approved tutors with at least one confirmed session in the last 90 days, divided by all approved tutors.</p>
          <p><strong>Learning goal completion rate</strong> — goals marked completed, divided by goals that are completed or past their target date. Goals are self-reported by learners.</p>
          <p className="md:col-span-2 text-muted">We separate activity metrics, participation metrics and self-reported progress. Recorded teaching hours do not by themselves prove measurable academic improvement, and TeachOne does not publish independently assessed outcomes unless such an assessment has been carried out.</p>
        </CardContent>
      </Card>
    </Container>
  );
}
