import Link from "next/link";
import type { EducationLevel } from "@prisma/client";
import { TutorCard } from "@/components/tutor-card";
import { Alert, Button, ButtonLink, Card, Container, EmptyState, Input, Label, PageHeader, Select } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { DAYS, EDUCATION_LEVELS, LANGUAGES } from "@/lib/constants";
import { listSubjectCatalog } from "@/lib/services/admin-service";
import { getMyLearnerProfiles } from "@/lib/services/learner-service";
import { matchFor } from "@/lib/services/matching-service";
import { listDirectoryTutors } from "@/lib/services/tutor-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Find a volunteer tutor" };

type SP = { q?: string; subject?: string; language?: string; level?: string; day?: string; exp?: string; page?: string; for?: string };

export default async function TutorsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const catalog = await listSubjectCatalog();
  const profiles = user ? (await getMyLearnerProfiles(user)).filter((p) => p.guardianLinks.every((g) => g.guardianId !== user.id || g.consentStatus === "GRANTED")) : [];
  const forProfile = profiles.find((p) => p.id === sp.for) ?? profiles[0];
  const level = EDUCATION_LEVELS.some((l) => l.value === sp.level) ? (sp.level as EducationLevel) : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const filters = {
    q: sp.q?.slice(0, 80) || undefined,
    subjectId: sp.subject || undefined,
    language: sp.language || undefined,
    level,
    day: sp.day !== undefined && sp.day !== "" && Number(sp.day) >= 0 && Number(sp.day) <= 6 ? Number(sp.day) : undefined,
    minExperience: Number(sp.exp) || undefined,
  };

  let results: { tutors: Awaited<ReturnType<typeof listDirectoryTutors>>["tutors"]; total: number; pageCount: number };
  let matches = new Map<string, Awaited<ReturnType<typeof matchFor>>[number]["match"]>();
  if (forProfile && user) {
    const all = await listDirectoryTutors({ ...filters, page: 1 }, 200);
    const ranked = await matchFor(user, forProfile.id, all.tutors, filters.subjectId);
    matches = new Map(ranked.map((r) => [r.tutor.id, r.match]));
    const pageSize = 12;
    results = {
      tutors: ranked.slice((page - 1) * pageSize, page * pageSize).map((r) => r.tutor),
      total: all.total,
      pageCount: Math.max(1, Math.ceil(ranked.length / pageSize)),
    };
  } else {
    results = await listDirectoryTutors({ ...filters, page });
  }

  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/tutors?${p.toString()}`;
  };

  return (
    <Container className="py-12">
      <PageHeader
        title="Find a volunteer tutor"
        description="Every tutor here is a reviewed volunteer. Sessions are free, online and 30 or 60 minutes."
      />
      <Card className="mb-8 p-4 sm:p-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search" aria-label="Filter tutors">
          {forProfile ? <input type="hidden" name="for" value={forProfile.id} /> : null}
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <Label htmlFor="q">Search</Label>
            <Input id="q" name="q" defaultValue={sp.q} placeholder="Name, topic or skill" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subject">Subject</Label>
            <Select id="subject" name="subject" defaultValue={sp.subject ?? ""}>
              <option value="">Any subject</option>
              {catalog.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="language">Language</Label>
            <Select id="language" name="language" defaultValue={sp.language ?? ""}>
              <option value="">Any language</option>
              {LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="level">Education level</Label>
            <Select id="level" name="level" defaultValue={sp.level ?? ""}>
              <option value="">Any level</option>
              {EDUCATION_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>{l.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="day">Available on</Label>
            <Select id="day" name="day" defaultValue={sp.day ?? ""}>
              <option value="">Any day</option>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>{d}</option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exp">Experience</Label>
            <Select id="exp" name="exp" defaultValue={sp.exp ?? ""}>
              <option value="">Any experience</option>
              <option value="1">1+ years</option>
              <option value="3">3+ years</option>
              <option value="5">5+ years</option>
            </Select>
          </div>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5 lg:justify-end">
            <Link href={forProfile ? `/tutors?for=${forProfile.id}` : "/tutors"} className="px-3 py-2 text-sm font-medium text-muted hover:text-ink">
              Clear
            </Link>
            <Button type="submit">Search tutors</Button>
          </div>
        </form>
      </Card>

      {forProfile ? (
        <Alert tone="info" className="mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Ranked for <strong>{forProfile.displayName}</strong> using subject, level, language, availability and experience.
            </span>
            {profiles.length > 1 ? (
              <span className="flex flex-wrap gap-1">
                Switch learner:
                {profiles.map((p) => (
                  <Link key={p.id} href={qs({ for: p.id, page: undefined })} className="font-semibold underline">
                    {p.displayName}
                  </Link>
                ))}
              </span>
            ) : null}
          </div>
        </Alert>
      ) : !user ? (
        <Alert tone="info" className="mb-6">
          <Link href="/register" className="font-semibold underline">Create a free profile</Link> to see personalised match scores and request sessions.
        </Alert>
      ) : null}

      <p className="mb-4 text-sm text-muted" aria-live="polite">
        {results.total} approved tutor{results.total === 1 ? "" : "s"} found
      </p>
      {results.tutors.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.tutors.map((t) => (
            <TutorCard key={t.id} tutor={t} match={matches.get(t.id)} />
          ))}
        </div>
      ) : (
        <EmptyState title="No tutors match these filters" action={<ButtonLink href="/tutors" variant="outline">Clear filters</ButtonLink>}>
          Try a different subject, language or day.
        </EmptyState>
      )}
      {results.pageCount > 1 ? (
        <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-2">
          {page > 1 ? <ButtonLink href={qs({ page: String(page - 1) })} variant="outline" size="sm">Previous</ButtonLink> : null}
          <span className="text-sm text-muted">Page {page} of {results.pageCount}</span>
          {page < results.pageCount ? <ButtonLink href={qs({ page: String(page + 1) })} variant="outline" size="sm">Next</ButtonLink> : null}
        </nav>
      ) : null}
    </Container>
  );
}
