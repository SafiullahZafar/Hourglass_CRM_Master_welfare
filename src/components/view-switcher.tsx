"use client";

import { useState, useTransition } from "react";
import { openBusiness } from "@/server/platform/actions";

/** Lets a super admin see the open business as its owner or as any role. */
export function ViewSwitcher({ businessId, current, roles }: { businessId: string; current: string; roles: { id: string; name: string }[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  function change(roleId: string) {
    const form = new FormData();
    form.set("id", businessId);
    form.set("roleId", roleId);
    start(async () => { const result = await openBusiness({}, form); setError(result?.error); });
  }
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-ink">
      {error && <span role="alert">{error}</span>}
      {pending ? "Switching…" : "Viewing as"}
      <select value={current} disabled={pending} onChange={(e) => change(e.target.value)} className="rounded-xl border border-ink/25 bg-ink/10 px-2.5 py-1.5 text-ink font-semibold text-sm hover:bg-ink/15 transition-colors">
        <option value="">Owner</option>
        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
    </label>
  );
}
