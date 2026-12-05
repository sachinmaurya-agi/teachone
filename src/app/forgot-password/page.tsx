import { ActionForm } from "@/components/action-form";
import { Card, Container, Field, Input } from "@/components/ui";
import { forgotPasswordAction } from "@/lib/actions/auth-actions";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <Container className="max-w-md py-14">
      <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-muted">We&apos;ll email you a secure link.</p>
      <Card className="mt-6 p-6">
        <ActionForm action={forgotPasswordAction} submitLabel="Send reset link" pendingLabel="Sending…" submitClassName="w-full">
          <Field label="Email" htmlFor="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
        </ActionForm>
      </Card>
    </Container>
  );
}
