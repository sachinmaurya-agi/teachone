import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { TimezoneInput } from "@/components/timezone-input";
import { Card, Checkbox, ChoiceGroup, Container, Field, Input, Select } from "@/components/ui";
import { registerAction } from "@/lib/actions/auth-actions";
import { dashboardPathFor, getCurrentUser } from "@/lib/auth";
import { LANGUAGES } from "@/lib/constants";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
  const { role } = await searchParams;
  const age = await getSetting("minimumIndependentAge");
  const defaultRole = ["LEARNER", "GUARDIAN", "TUTOR"].includes((role ?? "").toUpperCase()) ? role!.toUpperCase() : "LEARNER";

  return (
    <Container className="max-w-xl py-14">
      <h1 className="text-2xl font-bold tracking-tight">Join TeachOne — it&apos;s free</h1>
      <p className="mt-1 text-muted">No payments, subscriptions or commissions. Ever.</p>
      <Card className="mt-6 p-6">
        <ActionForm action={registerAction} submitLabel="Create account" pendingLabel="Creating account…" submitClassName="w-full">
          <ChoiceGroup
            legend="How will you use TeachOne?"
            name="role"
            type="radio"
            required
            columns={1}
            defaultValues={[defaultRole]}
            options={[
              { value: "LEARNER", label: "I want to learn", description: `For learners aged ${age} or older.` },
              { value: "GUARDIAN", label: "I'm a parent or guardian", description: `Create and supervise profiles for learners under ${age}.` },
              { value: "TUTOR", label: "I want to volunteer as a tutor", description: "Share 30–60 minutes of what you know. Applications are reviewed." },
            ]}
          />
          <Field label="Full name" htmlFor="name" required>
            <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="password" required hint="At least 8 characters, including a letter and a number.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} aria-describedby="password-hint" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Country" htmlFor="country" required>
              <Input id="country" name="country" autoComplete="country-name" required placeholder="e.g. India" />
            </Field>
            <Field label="Preferred language" htmlFor="preferredLanguage" required>
              <Select id="preferredLanguage" name="preferredLanguage" defaultValue="English" required>
                {LANGUAGES.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </Select>
            </Field>
          </div>
          <TimezoneInput />
          <Checkbox name="confirmAdult" required label={`I confirm I am ${age} or older.`} />
          <p className="text-xs text-muted">
            By creating an account you agree to our <Link href="/safeguarding" className="underline">safeguarding policy</Link> and{" "}
            <Link href="/privacy" className="underline">privacy notice</Link>. We never use learner information for advertising.
          </p>
        </ActionForm>
      </Card>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-semibold text-brand hover:underline">Log in</Link>
      </p>
    </Container>
  );
}
