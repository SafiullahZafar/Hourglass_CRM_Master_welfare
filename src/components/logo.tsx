/** "bare" leaves out the square, for use as a faint background shape. */
export function LogoMark({ className = "size-10", bare = false }: { className?: string; bare?: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      {!bare && <rect width="40" height="40" rx="10" fill="#AAFFEF" />}
      <path d="M12 9h16M12 31h16" stroke="#0a0a0a" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14 9.5c0 5.6 6 7 6 10.5s-6 4.9-6 10.5h12c0-5.6-6-7-6-10.5s6-4.9 6-10.5z" fill="none" stroke="#0a0a0a" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M16.2 29c.6-2.7 2.3-3.8 3.8-5 1.5 1.2 3.2 2.3 3.8 5z" fill="#0a0a0a" />
      <path d="M17 14.5h6c-.8 1.6-2 2.6-3 3.6-1-1-2.2-2-3-3.6z" fill="#0a0a0a" fillOpacity="0.4" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <LogoMark />
      <span className="leading-tight">
        <span className={`block text-lg font-bold ${light ? "text-white" : "text-ink"}`}>Hourglass</span>
        <span className={`block text-sm ${light ? "text-zinc-400" : "text-muted"}`}>Safeguarding CRM</span>
      </span>
    </span>
  );
}
