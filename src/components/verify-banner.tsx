import { ActionForm } from "./action-form";
import { Alert } from "./ui";
import { resendVerificationAction } from "@/lib/actions/auth-actions";

export function VerifyEmailBanner({ verified }: { verified: boolean }) {
  if (verified) return null;
  return (
    <Alert tone="info" className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>Please verify your email address so we can send session confirmations and reminders.</span>
        <ActionForm action={resendVerificationAction} submitLabel="Resend verification email" submitVariant="outline" inline />
      </div>
    </Alert>
  );
}
