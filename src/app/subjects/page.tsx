import Link from "next/link";
import { Card, Container, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { listSubjectCatalog } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore subjects" };

export default async function SubjectsPage() {
  const [catalog, counts] = await Promise.all([
    listSubjectCatalog(),
    db.tutorSubject.groupBy({
      by: ["subjectId"],
      where: { tutor: { verificationStatus: "APPROVED", user: { accountStatus: "ACTIVE" } } },
      _count: { _all: true },
    }),
  ]);
  const countMap = new Map(counts.map((c) => [c.subjectId, c._count._all]));
  return (
    <Container className="py-12">
      <PageHeader title="Explore subjects" description="Choose a subject to see approved volunteer tutors who teach it." />
      <div className="flex flex-col gap-10">
        {catalog.map((cat) => (
          <section key={cat.id} aria-labelledby={`cat-${cat.id}`}>
            <h2 id={`cat-${cat.id}`} className="text-xl font-semibold">{cat.name}</h2>
            {cat.description ? <p className="mt-1 text-sm text-muted">{cat.description}</p> : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cat.subjects.map((s) => {
                const n = countMap.get(s.id) ?? 0;
                return (
                  <Link key={s.id} href={`/tutors?subject=${s.id}`} className="group">
                    <Card className="h-full p-4 transition-colors group-hover:border-brand">
                      <p className="font-medium group-hover:text-brand">{s.name}</p>
                      {s.description ? <p className="mt-1 line-clamp-2 text-xs text-muted">{s.description}</p> : null}
                      <p className="mt-2 text-xs font-medium text-muted">{n === 0 ? "Volunteers wanted" : `${n} volunteer${n === 1 ? "" : "s"}`}</p>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Container>
  );
}
