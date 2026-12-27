"use client";

import { useState, useTransition } from "react";
import { ROLE_TEMPLATES } from "@/lib/permissions";
import { enterDemoAction } from "@/server/demo-actions";

export function RoleSwitcher({ current }: { current: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-ink">
      {error && <span role="alert">{error}</span>}
      {pending ? "Switching…" : "Viewing as"}
      <select value={current} disabled={pending} onChange={(e) => { const form = new FormData(); form.set("role", e.target.value); start(async () => { const result = await enterDemoAction({}, form); setError(result?.error); }); }}
        className="rounded-xl border border-ink/25 bg-ink/10 px-2.5 py-1.5 text-ink font-semibold text-sm hover:bg-ink/15 transition-colors">
        <option value="OWNER">Owner</option>
        {ROLE_TEMPLATES.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
      </select>
    </label>
  );
}
