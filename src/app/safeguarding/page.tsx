import { Container, PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Safeguarding policy" };

export default async function SafeguardingPage() {
  const s = await getSettings();
  return (
    <Container className="max-w-3xl py-12">
      <PageHeader title="Safeguarding policy" description="How TeachOne keeps learners — especially children — and volunteers safe." />
      <div className="flex flex-col gap-6 text-[15px] leading-relaxed [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        <section>
          <h2>Our commitments</h2>
          <ul>
            <li>Learners under {s.minimumIndependentAge} can only join through a parent, guardian or approved institutional supervisor who gives recorded consent.</li>
            <li>Guardians book every session for minors and must be present, or arrange approved institutional supervision, for the whole session.</li>
            <li>There is no private messaging. All coordination happens through structured booking actions and platform notifications.</li>
            <li>Learner profiles are never public. Tutors see only a display name, level and language — and only for sessions booked with them.</li>
            <li>Personal contact details (phone numbers, emails, social handles) are blocked in free-text fields.</li>
            <li>Meeting links are private, unguessable and visible only to the session&apos;s participants. Sessions are not recorded by default.</li>
            <li>In-person sessions involving minors are not offered. Any future in-person learning will only take place at approved partner venues.</li>
          </ul>
        </section>
        <section>
          <h2>Volunteer verification</h2>
          <ul>
            <li>Every tutor application is reviewed by a moderator before the tutor can be found or booked.</li>
            <li>The verification method and review date are recorded. Identity documents are never displayed publicly.</li>
            <li>TeachOne never claims a background check was carried out unless one was actually performed and verified under the deployment&apos;s local policy. Where possible, volunteers are validated with partner schools, universities or NGOs.</li>
          </ul>
        </section>
        <section>
          <h2>Reporting and response</h2>
          <ul>
            <li>Every session has a “Report a concern” option, and anyone signed in can report from the footer.</li>
            <li>Reports go to a restricted safeguarding dashboard. Reporters receive an acknowledgement with a reference number.</li>
            <li>Moderators can investigate, suspend accounts and escalate serious concerns to administrators. All actions are audit-logged.</li>
            <li>
              If someone is in immediate danger, contact local emergency services first.
              {s.safeguardingContact ? ` Safeguarding contact: ${s.safeguardingContact}.` : null}
            </li>
          </ul>
        </section>
        <section>
          <h2>Local law and review</h2>
          <p>Safeguarding requirements differ between countries. TeachOne&apos;s administrators set the minimum age for independent accounts to match local law, name a safeguarding lead and review this policy regularly.</p>
        </section>
      </div>
    </Container>
  );
}
