import { ActionForm } from "@/components/action-form";
import { Card, Container, Field, Input } from "@/components/ui";
import { resetPasswordAction } from "@/lib/actions/auth-actions";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <Container className="max-w-md py-14">
      <h1 className="text-2xl font-bold tracking-tight">Choose a new password</h1>
      <Card className="mt-6 p-6">
        <ActionForm action={resetPasswordAction} submitLabel="Update password" submitClassName="w-full">
          <input type="hidden" name="token" value={token ?? ""} />
          <Field label="New password" htmlFor="password" required hint="At least 8 characters, including a letter and a number.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" required>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
        </ActionForm>
      </Card>
    </Container>
  );
}
