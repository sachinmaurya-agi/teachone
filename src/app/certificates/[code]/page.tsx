import { BadgeCheck } from "lucide-react";
import { Alert, Card, Container } from "@/components/ui";
import { NotFoundError } from "@/lib/errors";
import { getCertificateByCode } from "@/lib/services/recognition-service";
import { formatDate } from "@/lib/time";
import { formatHours } from "@/lib/utils";

export const metadata = { title: "Certificate verification" };

export default async function CertificateVerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let cert;
  try {
    cert = await getCertificateByCode(code);
  } catch (e) {
    if (!(e instanceof NotFoundError)) throw e;
  }
  return (
    <Container className="max-w-xl py-14">
      <h1 className="text-2xl font-bold tracking-tight">Certificate verification</h1>
      {cert ? (
        <Card className="mt-6 p-6">
          <p className="flex items-center gap-2 font-semibold text-success"><BadgeCheck className="size-5" aria-hidden /> Valid TeachOne certificate</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div className="col-span-2"><dt className="text-muted">Volunteer</dt><dd className="text-lg font-semibold">{cert.volunteerName}</dd></div>
            <div><dt className="text-muted">Confirmed hours</dt><dd className="font-semibold">{formatHours(cert.totalMinutes)}</dd></div>
            <div><dt className="text-muted">Completed sessions</dt><dd className="font-semibold">{cert.sessionsCount}</dd></div>
            <div className="col-span-2"><dt className="text-muted">Subjects taught</dt><dd>{cert.subjects.join(", ")}</dd></div>
            <div className="col-span-2"><dt className="text-muted">Participation period</dt><dd>{formatDate(cert.periodStart, "UTC")} – {formatDate(cert.periodEnd, "UTC")}</dd></div>
            <div><dt className="text-muted">Verification ID</dt><dd className="font-mono">{cert.code}</dd></div>
            <div><dt className="text-muted">Issued</dt><dd>{formatDate(cert.issuedAt, "UTC")}</dd></div>
          </dl>
          <p className="mt-6 text-xs text-muted">Generated from learner-confirmed session records. This is a record of volunteering, not an accredited teaching qualification or professional certification.</p>
        </Card>
      ) : (
        <Alert tone="danger" title="Certificate not found" className="mt-6">Check the verification ID and try again.</Alert>
      )}
    </Container>
  );
}
