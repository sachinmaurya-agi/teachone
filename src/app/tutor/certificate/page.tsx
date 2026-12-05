import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { Alert, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { generateCertificateAction } from "@/lib/actions/tutor-actions";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/email";
import { formatDate } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Volunteer certificate" };

export default async function CertificatePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await requireRole(["TUTOR"], "/tutor/certificate");
  const { code } = await searchParams;
  const certificates = await db.volunteerCertificate.findMany({ where: { userId: user.id }, orderBy: { issuedAt: "desc" } });
  const current = certificates.find((c) => c.code === code) ?? certificates[0];

  return (
    <Container className="max-w-3xl py-12">
      <div className="no-print">
        <PageHeader
          title="Volunteer contribution certificate"
          description="Generated only from sessions confirmed by learners or guardians. Each certificate has a public verification page."
          actions={<ActionForm action={generateCertificateAction} submitLabel="Generate up-to-date certificate" inline />}
        />
      </div>
      {current ? (
        <>
          <Card className="border-2 border-brand p-8 text-center sm:p-12">
            <p className="text-sm font-semibold uppercase tracking-widest text-brand">TeachOne · Certificate of Volunteer Contribution</p>
            <p className="mt-6 text-muted">This records that</p>
            <p className="mt-2 text-3xl font-bold">{current.volunteerName}</p>
            <p className="mx-auto mt-4 max-w-lg text-muted">
              volunteered <strong className="text-ink">{formatHours(current.totalMinutes)} confirmed hours</strong> across{" "}
              <strong className="text-ink">{current.sessionsCount} completed learning sessions</strong>, teaching {current.subjects.join(", ")}, between{" "}
              {formatDate(current.periodStart, user.timezone)} and {formatDate(current.periodEnd, user.timezone)}.
            </p>
            <p className="mt-8 text-sm">Verification ID: <span className="font-mono font-semibold">{current.code}</span></p>
            <p className="text-xs text-muted">Verify at {appUrl(`/certificates/${current.code}`)}</p>
            <p className="mt-6 text-xs text-muted">Issued {formatDate(current.issuedAt, user.timezone)}. This certificate records volunteering activity and is not an accredited teaching qualification or professional certification.</p>
          </Card>
          <div className="no-print mt-4 flex flex-wrap gap-3">
            <PrintButton />
            <Link href={`/certificates/${current.code}`} className="self-center text-sm font-semibold text-brand hover:underline">Open public verification page</Link>
          </div>
          {certificates.length > 1 ? (
            <Alert tone="info" className="no-print mt-6">
              Earlier certificates: {certificates.slice(1).map((c) => <Link key={c.code} href={`/tutor/certificate?code=${c.code}`} className="mr-2 font-mono underline">{c.code}</Link>)}
            </Alert>
          ) : null}
        </>
      ) : (
        <EmptyState title="No certificate yet">Complete and get at least one session confirmed, then generate your certificate here.</EmptyState>
      )}
    </Container>
  );
}
