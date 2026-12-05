import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Alert, Card, Container, Field, Input } from "@/components/ui";
import { loginAction } from "@/lib/actions/auth-actions";
import { dashboardPathFor, getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
  const { next, reset } = await searchParams;

  return (
    <Container className="max-w-md py-14">
      <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-muted">Log in to continue learning or volunteering.</p>
      {reset ? <Alert tone="success" className="mt-6">Your password was reset. Please log in.</Alert> : null}
      <Card className="mt-6 p-6">
        <ActionForm action={loginAction} submitLabel="Log in" pendingLabel="Logging in…" submitClassName="w-full">
          <input type="hidden" name="next" value={next ?? ""} />
          <Field label="Email" htmlFor="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="password" required>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <Link href="/forgot-password" className="-mt-2 text-sm text-brand hover:underline">
            Forgot your password?
          </Link>
        </ActionForm>
      </Card>
      <p className="mt-6 text-center text-sm text-muted">
        New to TeachOne?{" "}
        <Link href="/register" className="font-semibold text-brand hover:underline">
          Create a free account
        </Link>
      </p>
    </Container>
  );
}
