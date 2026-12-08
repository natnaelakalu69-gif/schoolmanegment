"use client";

import { type FormEvent, type ReactNode, startTransition, useActionState, useEffect, useRef } from "react";
import { type ActionResult, initialActionResult } from "@/lib/form";
import { buttonStyles, type Tone } from "@/components/ui";

type ActionFormProps = {
  action: (prevState: ActionResult, formData: FormData) => Promise<ActionResult>;
  children?: ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  tone?: Tone;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  className?: string;
  buttonClassName?: string;
};

/**
 * Generic client wrapper around a server action.
 * Shows a pending state, a success/error message, and optional confirmation.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  tone = "indigo",
  confirmMessage,
  resetOnSuccess = true,
  className = "space-y-4",
  buttonClassName,
}: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) {
      formRef.current?.reset();
    }
  }, [state, resetOnSuccess]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClassName ?? buttonStyles(tone)}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {state.message && (
          <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
