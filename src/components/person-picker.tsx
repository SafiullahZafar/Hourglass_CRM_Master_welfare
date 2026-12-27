"use client";

import { Search } from "lucide-react";
import { useContext, useEffect, useId, useState } from "react";
import { searchRecords, type SearchHit } from "@/server/app/search";
import { FormErrors } from "./form";

/** Finds a person by name and submits only their ID. */
export function PersonPicker({ name, label }: { name: string; label: string }) {
  const id = useId();
  const error = useContext(FormErrors)[name];
  const [text, setText] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [chosen, setChosen] = useState<SearchHit>();
  const term = text.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const found = await searchRecords(term).catch(() => []);
      if (!stale) setHits(found.filter((h) => h.href.startsWith("/people/")));
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);
  return (
    <div className="sm:col-span-2">
      <input type="hidden" name={name} value={chosen?.href.split("/").pop() ?? ""} />
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {chosen ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-brand bg-brand-soft px-4 py-3">
          <span><span className="block font-semibold">{chosen.title}</span><span className="text-sm text-muted">{chosen.sub}</span></span>
          <button type="button" className="rounded font-semibold text-ink underline underline-offset-4 decoration-brand hover:decoration-2 transition-all" onClick={() => setChosen(undefined)}>Change</button>
        </div>
      ) : (
        <>
          <span className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input id={id} type="search" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Type a name" className="field pl-10" aria-describedby={error ? `${id}-error` : undefined} />
          </span>
          {term.length >= 2 && (
            <ul className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-line" aria-label="Matching people">
            {hits.map((h) => <li key={h.href}><button type="button" onClick={() => setChosen(h)} className="block w-full px-4 py-2.5 text-left hover:bg-brand-soft transition-colors"><span className="block font-semibold">{h.title}</span><span className="text-sm text-muted">{h.sub}</span></button></li>)}
              {!hits.length && <li className="px-4 py-3 text-muted">No match yet</li>}
            </ul>
          )}
        </>
      )}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
