import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, CheckCircle2, Clock, Layers } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Alert, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, Container, EmptyState, Field, Input, PageHeader, Select, StatCard, Textarea } from "@/components/ui";
import { createGoalAction, deleteGoalAction, updateGoalStatusAction } from "@/lib/actions/learner-actions";
import { requireRole } from "@/lib/auth";
import { GOAL_STATUS_LABEL } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getLearningProgress, getMyLearnerProfiles } from "@/lib/services/learner-service";
import { formatDate } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Learning progress" };

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ learner?: string }> }) {
  const user = await requireRole(["LEARNER", "GUARDIAN"], "/learning");
  const { learner } = await searchParams;
  const profiles = await getMyLearnerProfiles(user);
  if (!profiles.length) redirect(user.role === "GUARDIAN" ? "/guardian/learners/new" : "/onboarding/learner");
  const profile = profiles.find((p) => p.id === learner) ?? profiles[0]!;
  const [progress, catalog] = await Promise.all([getLearningProgress(user, profile.id), listSubjectCatalog()]);
  const tz = user.timezone;
  const { indicators } = progress;

  return (
    <Container className="py-10">
      <PageHeader
        title={user.role === "GUARDIAN" ? `${profile.displayName}'s learning` : "My learning"}
        description="Progress is based on recorded learning activity. It does not claim mastery of a subject."
      />
      {profiles.length > 1 ? (
        <nav aria-label="Learner" className="mb-6 flex flex-wrap gap-2">
          {profiles.map((p) => (
            <Link key={p.id} href={`/learning?learner=${p.id}`} aria-current={p.id === profile.id ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm font-medium ${p.id === profile.id ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
              {p.displayName}
            </Link>
          ))}
        </nav>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Learning sessions completed" value={indicators.sessionsCompleted} icon={<BookOpen />} />
        <StatCard label="Subjects explored" value={indicators.subjectsExplored} icon={<Layers />} />
        <StatCard label="Learning goals completed" value={indicators.goalsCompleted} icon={<CheckCircle2 />} />
        <StatCard label="Hours spent learning" value={formatHours(indicators.minutesLearning)} icon={<Clock />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Learning goals</CardTitle>
            <CardDescription>Self-reported goals — update them as you go.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {progress.goals.length ? (
              <ul className="flex flex-col gap-3">
                {progress.goals.map((g) => (
                  <li key={g.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{g.title}</p>
                        <p className="text-xs text-muted">{g.subject?.name ?? "General"}{g.targetDate ? ` · Target ${formatDate(g.targetDate, "UTC")}` : ""}</p>
                      </div>
                      <Badge tone={g.status === "COMPLETED" ? "success" : g.status === "IN_PROGRESS" ? "brand" : "neutral"}>{GOAL_STATUS_LABEL[g.status]}</Badge>
                    </div>
                    {g.description ? <p className="mt-2 text-sm text-muted">{g.description}</p> : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {g.status !== "IN_PROGRESS" && g.status !== "COMPLETED" ? <ActionForm action={updateGoalStatusAction.bind(null, g.id, "IN_PROGRESS")} submitLabel="Start" submitVariant="outline" inline /> : null}
                      {g.status !== "COMPLETED" ? <ActionForm action={updateGoalStatusAction.bind(null, g.id, "COMPLETED")} submitLabel="Mark completed" submitVariant="outline" inline /> : null}
                      {g.status === "COMPLETED" ? <ActionForm action={updateGoalStatusAction.bind(null, g.id, "IN_PROGRESS")} submitLabel="Reopen" submitVariant="ghost" inline /> : null}
                      <ActionForm action={deleteGoalAction.bind(null, g.id)} submitLabel="Delete" submitVariant="ghost" confirmMessage="Delete this goal?" inline />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No goals yet">Add one below — for example “Understand Newton&apos;s laws”.</EmptyState>
            )}
            <details className="rounded-xl border border-line p-4" open={!progress.goals.length}>
              <summary className="text-sm font-semibold">Add a learning goal</summary>
              <ActionForm action={createGoalAction.bind(null, profile.id)} submitLabel="Add goal" resetOnSuccess className="mt-4">
                <Field label="Goal title" htmlFor="title" required><Input id="title" name="title" required maxLength={120} placeholder="e.g. Learn fractions and decimals" /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Subject" htmlFor="subjectId">
                    <Select id="subjectId" name="subjectId" defaultValue="">
                      <option value="">General</option>
                      {catalog.map((c) => (
                        <optgroup key={c.id} label={c.name}>
                          {c.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </optgroup>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Target date" htmlFor="targetDate"><Input id="targetDate" name="targetDate" type="date" /></Field>
                </div>
                <Field label="Description" htmlFor="description"><Textarea id="description" name="description" maxLength={500} /></Field>
              </ActionForm>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Subject-wise activity</CardTitle></CardHeader>
          <CardContent>
            {progress.bySubject.length ? (
              <ul className="flex flex-col gap-3">
                {progress.bySubject.map((s) => {
                  const max = progress.bySubject[0]!.minutes || 1;
                  return (
                    <li key={s.name}>
                      <div className="flex justify-between text-sm"><span className="font-medium">{s.name}</span><span className="text-muted">{s.sessions} session{s.sessions === 1 ? "" : "s"} · {formatHours(s.minutes)} h</span></div>
                      <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${(s.minutes / max) * 100}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="No completed sessions yet" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Learning timeline</CardTitle>
          <CardDescription>Completed sessions with the tutor&apos;s summary and your feedback. Private to you{user.role === "GUARDIAN" ? " and the learner's guardians" : ""}.</CardDescription>
        </CardHeader>
        <CardContent>
          {progress.completed.length ? (
            <ol className="relative flex flex-col gap-6 border-l-2 border-brand-soft pl-6">
              {progress.completed.map((s) => {
                const fb = s.feedback.find((f) => f.submittedById === user.id);
                return (
                  <li key={s.id} className="relative">
                    <span className="absolute -left-[33px] top-1 size-4 rounded-full border-4 border-white bg-brand" aria-hidden />
                    <p className="text-xs text-muted">{formatDate(s.scheduledStart, tz)} · {s.actualDurationMinutes ?? 0} min · {s.tutor.displayName || s.tutor.user.name}</p>
                    <p className="font-semibold"><Link href={`/sessions/${s.id}`} className="hover:text-brand">{s.subject.name}: {s.topic}</Link></p>
                    {s.completion ? <p className="mt-1 text-sm text-muted">{s.completion.summary}</p> : null}
                    {s.completion ? <p className="mt-1 text-xs">Suggested next: <span className="font-medium">{s.completion.nextTopic}</span></p> : null}
                    {fb ? <p className="mt-1 text-xs text-muted">Your feedback: helpful {fb.rating}/5, clear {fb.clarityRating}/5{fb.comments ? ` — “${fb.comments}”` : ""}</p> : <Link href={`/sessions/${s.id}#feedback`} className="mt-1 inline-block text-xs font-semibold text-brand">Leave feedback</Link>}
                  </li>
                );
              })}
            </ol>
          ) : (
            <EmptyState title="Your learning timeline is empty">Completed sessions appear here after you confirm them.</EmptyState>
          )}
        </CardContent>
      </Card>
      <Alert tone="info" className="mt-6">Activity metrics show what happened on TeachOne. They are not an independent assessment of educational outcomes.</Alert>
    </Container>
  );
}
