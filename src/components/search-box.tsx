"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { searchRecords, type SearchHit } from "@/server/app/search";

/** Names are sent in the request body, so they never appear in the address bar or history. */
export function SearchBox() {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; hits: SearchHit[] }>();
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setQuery("");
  }
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const hits = await searchRecords(term).catch(() => []);
      if (!stale) setFound({ query: term, hits });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [term]);

  const open = term.length >= 2;
  const ready = found?.query === term;
  return (
    <div ref={box} className="relative w-full max-w-md" onKeyDown={(e) => e.key === "Escape" && setQuery("")} onBlur={(e) => !box.current?.contains(e.relatedTarget) && setQuery("")}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search people and cases"
        placeholder="Search people or case reference"
        autoComplete="off"
        maxLength={80}
        className="field bg-canvas py-2 pl-10 text-sm"
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <p role="status" className="px-3 py-2 text-sm text-muted">
            {!ready ? "Searching…" : found.hits.length ? `${found.hits.length} found` : "No matches you can open"}
          </p>
          {ready && found.hits.map((h) => (
            <Link key={h.href} href={h.href} className="block rounded-xl px-3 py-2.5 hover:bg-brand-soft transition-colors">
              <span className="block font-semibold text-ink">{h.title}</span>
              <span className="text-sm text-muted">{h.sub}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
