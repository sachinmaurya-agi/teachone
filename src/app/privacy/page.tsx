import { Container, PageHeader } from "@/components/ui";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <Container className="max-w-3xl py-12">
      <PageHeader title="Privacy" description="We collect as little as possible and never sell or advertise with learner data." />
      <div className="flex flex-col gap-6 text-[15px] leading-relaxed [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <section>
          <h2>What we collect</h2>
          <ul>
            <li>Account details: name, email, country, preferred language and timezone.</li>
            <li>Learning profile: education level, subjects and optional goals. For minors only a first name or display name.</li>
            <li>Session records: requests, schedules, completion records, attendance confirmations and feedback.</li>
          </ul>
          <p className="mt-2">We never ask learners to reveal financial situation, disability, medical information or other sensitive details.</p>
        </section>
        <section>
          <h2>How we use it</h2>
          <ul>
            <li>To match learners with volunteers, schedule sessions and send notifications.</li>
            <li>To calculate verified volunteer hours and community impact statistics (published only in aggregate).</li>
            <li>To keep people safe: moderation, safety reports and audit logs.</li>
          </ul>
          <p className="mt-2">Learner information is never used for targeted advertising.</p>
        </section>
        <section>
          <h2>Your choices</h2>
          <ul>
            <li>Change non-essential email preferences at any time in account settings.</li>
            <li>Guardians can withdraw consent for a minor at any time, which cancels pending and future sessions.</li>
            <li>You can deactivate your account from settings. Personal details are removed; anonymised session records remain so others&apos; histories stay accurate.</li>
          </ul>
        </section>
        <section>
          <h2>Security</h2>
          <p>Passwords are hashed with bcrypt, sessions use secure HTTP-only cookies, all traffic is served over HTTPS in production, and permissions are enforced on the server.</p>
        </section>
      </div>
    </Container>
  );
}
