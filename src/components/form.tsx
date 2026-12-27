"use client";

import { AlertCircle, CheckCircle2, Eye, EyeOff, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { FormState } from "@/lib/form-state";
import type { Option } from "@/lib/options";
import { button } from "./ui";

export type FormAction = (state: FormState, form: FormData) => Promise<FormState>;
export const FormErrors = createContext<Record<string, string>>({});
const toast = (message: string) => window.dispatchEvent(new CustomEvent("app:toast", { detail: message }));

type FormProps = { action: FormAction; submitLabel: ReactNode; children?: ReactNode; className?: string; variant?: "primary" | "secondary" | "ghost" | "danger"; small?: boolean; full?: boolean; onDone?: () => void; onCancel?: () => void };

/** Works without JavaScript. With it, typed values stay in place when there is an error. */
export function ActionForm({ action, submitLabel, children, className = "space-y-5", variant, small, full, onDone, onCancel }: FormProps) {
  const [serverState, formAction, actionPending] = useActionState(action, {});
  const [result, setResult] = useState<FormState>();
  const [submitting, start] = useTransition();
  const pending = actionPending || submitting;
  const state = result ?? serverState;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    start(async () => {
      const next = await action({}, data);
      start(() => setResult(next));
      if (next?.ok) {
        form.reset();
        if (next.message) toast(next.message);
        onDone?.();
      }
    });
  }

  return (
    <FormErrors value={state.fields ?? {}}>
      <form action={formAction} onSubmit={submit} className={className}>
        {state.error && (
          <p role="alert" className="flex gap-2.5 rounded-xl bg-red-100 px-4 py-3 text-red-900 border border-red-200">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden />{state.error}
          </p>
        )}
        {children}
        <div className={onCancel ? "flex justify-end gap-2 pt-1" : full ? "" : "contents"}>
          {onCancel && <button type="button" onClick={onCancel} className={button("secondary")}>Cancel</button>}
          <button type="submit" disabled={pending} className={`${button(variant, small)} ${full ? "w-full" : ""}`}>
            {pending ? "Please wait…" : submitLabel}
          </button>
        </div>
      </form>
    </FormErrors>
  );
}

type DialogProps = Omit<FormProps, "onDone" | "onCancel" | "small" | "full"> & { trigger: ReactNode; title: string; intro?: ReactNode; triggerVariant?: FormProps["variant"]; small?: boolean };

export function FormDialog({ trigger, title, intro, triggerVariant = "secondary", small, children, ...form }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" className={button(triggerVariant, small)} onClick={() => { setOpen(true); dialog.current?.showModal(); }}>{trigger}</button>
      <dialog ref={dialog} aria-labelledby={titleId} onClose={() => setOpen(false)} className="m-auto max-h-[92dvh] w-[min(40rem,calc(100vw-1.5rem))] overflow-y-auto whitespace-normal rounded-2xl bg-surface p-0 text-left text-ink shadow-pop">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-surface px-6 py-4">
          <div>
            <h2 id={titleId} className="text-xl font-bold">{title}</h2>
            {intro && <div className="mt-1 text-muted">{intro}</div>}
          </div>
          <button type="button" onClick={close} aria-label="Close" className="-mr-2 rounded-xl p-2 hover:bg-zinc-100 transition-colors"><X className="size-5" aria-hidden /></button>
        </div>
        <div className="p-6">{open && <ActionForm {...form} onDone={close} onCancel={close}>{children}</ActionForm>}</div>
      </dialog>
    </>
  );
}

const SAVED: Record<string, string> = {
  interaction: "Interaction saved. No case was created.", linked: "Interaction saved and linked to the case.", case: "New case created.",
};

export function Toaster() {
  const [messages, setMessages] = useState<{ id: number; text: string }[]>([]);
  const saved = useSearchParams().get("saved");
  useEffect(() => {
    let id = 0;
    const show = (text: string) => {
      const item = { id: ++id, text };
      setMessages((all) => [...all, item]);
      setTimeout(() => setMessages((all) => all.filter((m) => m !== item)), 5000);
    };
    const listen = (event: Event) => show(String((event as CustomEvent).detail));
    window.addEventListener("app:toast", listen);
    if (saved && SAVED[saved]) queueMicrotask(() => show(SAVED[saved]));
    return () => window.removeEventListener("app:toast", listen);
  }, [saved]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6">
      {messages.map((m) => (
        <p key={m.id} className="flex items-center gap-2.5 rounded-2xl bg-ink px-5 py-3 font-semibold text-white shadow-pop ring-1 ring-white/10">
          <CheckCircle2 className="size-5 text-brand" aria-hidden />{m.text}
        </p>
      ))}
    </div>
  );
}

type Shell = { label: string; name: string; hint?: string; optional?: boolean; wide?: boolean };
function useField({ name, hint }: Pick<Shell, "name" | "hint">) {
  const id = useId();
  const error = useContext(FormErrors)[name];
  return { id, error, props: { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined } };
}
function FieldShell({ id, label, hint, error, optional, wide, children }: Omit<Shell, "name"> & { id: string; error?: string; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1.5 block font-semibold text-ink">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}

export function Field({ label, name, hint, optional, wide, ...input }: Shell & Omit<ComponentProps<"input">, "name">) {
  const { id, error, props } = useField({ name, hint });
  const [visible, setVisible] = useState(false);
  const secret = input.type === "password";
  return (
    <FieldShell {...{ id, label, hint, error, optional, wide }}>
      <span className="relative block">
        <input required={!optional} maxLength={input.type === "text" || !input.type ? 200 : undefined} {...input} {...props} type={secret && visible ? "text" : input.type} className={`field ${secret ? "pr-12" : ""}`} />
        {secret && (
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide characters" : "Show characters"} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted hover:text-ink transition-colors">
            {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </button>
        )}
      </span>
    </FieldShell>
  );
}

export function Area({ label, name, hint, optional, wide = true, ...input }: Shell & Omit<ComponentProps<"textarea">, "name">) {
  const { id, error, props } = useField({ name, hint });
  return <FieldShell {...{ id, label, hint, error, optional, wide }}><textarea rows={3} maxLength={2000} required={!optional} {...input} {...props} className="field" /></FieldShell>;
}

export function Choose({ label, name, hint, optional, wide, options, placeholder, ...input }: Shell & Omit<ComponentProps<"select">, "name"> & { options: readonly Option[]; placeholder?: string }) {
  const { id, error, props } = useField({ name, hint });
  return (
    <FieldShell {...{ id, label, hint, error, optional, wide }}>
      <select required={!optional} {...input} {...props} className="field">
        {(placeholder || optional) && <option value="">{placeholder ?? "Not set"}</option>}
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </FieldShell>
  );
}

export function Check({ label, hint, wide, ...input }: { label: ReactNode; hint?: ReactNode; wide?: boolean } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3.5 py-3 transition-all hover:border-brand hover:bg-brand-soft/50 has-checked:border-brand has-checked:bg-brand-soft ${wide ? "sm:col-span-2" : ""}`}>
      <input type="checkbox" {...input} className="mt-1 size-4 shrink-0 accent-ink" />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
    </label>
  );
}

export const FormGrid = ({ children }: { children: ReactNode }) => <div className="grid gap-5 sm:grid-cols-2">{children}</div>;

/** Filters that apply as soon as a choice changes. Only fixed choices go in the address, never names. */
export function Filters({ items, keep = {} }: { items: { name: string; label: string; value?: string; options: readonly Option[]; required?: boolean }[]; keep?: Record<string, string> }) {
  return (
    <form method="get" className="no-print mb-5 flex flex-wrap items-end gap-3" onChange={(e) => e.currentTarget.requestSubmit()}>
      {Object.entries(keep).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {items.map((f) => (
        <label key={f.name} className="min-w-36 flex-1 text-sm font-semibold sm:flex-none">
          {f.label}
          <select name={f.name} defaultValue={f.value ?? ""} className="field mt-1 py-2 text-base font-normal">
            {!f.required && <option value="">All</option>}
            {f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
      ))}
      <noscript><button className={button("secondary")}>Apply</button></noscript>
    </form>
  );
}
