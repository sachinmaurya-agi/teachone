import { Alert, ButtonLink, Container } from "@/components/ui";
import { verifyEmail } from "@/lib/services/auth-service";

export const metadata = { title: "Verify email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ok = token ? await verifyEmail(token) : false;
  return (
    <Container className="max-w-md py-16">
      {ok ? (
        <Alert tone="success" title="Email verified">Thank you — your email address is confirmed.</Alert>
      ) : (
        <Alert tone="danger" title="Link invalid or expired">Please request a new verification email from your account settings.</Alert>
      )}
      <ButtonLink href="/dashboard" className="mt-6">Go to dashboard</ButtonLink>
    </Container>
  );
}
