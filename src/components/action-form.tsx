"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/types";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  busy?: string;
  children?: ReactNode;
  className?: string;
  buttonClass?: string;
  /** Asks this question before sending. */
  confirm?: string;
  disabled?: boolean;
  id?: string;
};

/** A form that keeps what was typed when the server reports a problem. */
export function ActionForm({ action, submit, busy = "Please wait…", children, className = "grid gap-4", buttonClass = "btn", confirm, disabled, id }: Props) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form
      id={id}
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = new FormData(event.currentTarget);
        startTransition(() => run(form));
      }}
    >
      {children}
      {state?.error && <p role="alert" className="notice notice-error">{state.error}</p>}
      {state?.ok && <p role="status" className="notice notice-ok">{state.ok}</p>}
      <div><button className={buttonClass} disabled={pending || disabled}>{pending ? busy : submit}</button></div>
    </form>
  );
}
