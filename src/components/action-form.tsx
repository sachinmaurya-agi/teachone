"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./ui";
import { cn } from "@/lib/utils";

type Result = { ok?: boolean; error?: string; message?: string } | undefined | void;

const PendingContext = createContext(false);

/**
 * Submits a server action without React's automatic form reset, so user input
 * is preserved when the server returns a recoverable error.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  submitVariant = "default",
  submitClassName,
  className,
  confirmMessage,
  resetOnSuccess = false,
  hideSubmit = false,
  inline = false,
}: {
  action: (fd: FormData) => Promise<Result>;
  children?: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  submitVariant?: ButtonVariant;
  submitClassName?: string;
  className?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  hideSubmit?: boolean;
  inline?: boolean;
}) {
  const [state, setState] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter && submitter.getAttribute("name") ? submitter : undefined);
    setState({});
    startTransition(async () => {
      const res = await action(fd);
      if (res && res.error) {
        setState({ error: res.error });
      } else {
        setState({ message: res?.message });
        if (resetOnSuccess) formRef.current?.reset();
        router.refresh();
      }
    });
  }

  return (
    <PendingContext.Provider value={pending}>
      <form
        ref={formRef}
        onSubmit={onSubmit}
        aria-busy={pending}
        className={cn(inline ? "inline-flex flex-wrap items-center gap-2" : "flex flex-col gap-4", className)}
        noValidate={false}
      >
        {children}
        {!hideSubmit ? (
          <div className={cn(!inline && "flex")}>
            <Button type="submit" variant={submitVariant} disabled={pending} className={submitClassName} size={inline ? "sm" : "md"}>
              {pending ? pendingLabel : submitLabel}
            </Button>
          </div>
        ) : null}
        <div aria-live="polite" className={cn(inline && "basis-full")}>
          {state.error ? (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          {state.message ? <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{state.message}</p> : null}
        </div>
      </form>
    </PendingContext.Provider>
  );
}

/** A submit button for forms with several actions (uses name/value to tell them apart). */
export function SubmitButton({
  children,
  name,
  value,
  variant = "default",
  className,
}: {
  children: ReactNode;
  name?: string;
  value?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" name={name} value={value} variant={variant} disabled={pending} className={className}>
      {children}
    </Button>
  );
}
