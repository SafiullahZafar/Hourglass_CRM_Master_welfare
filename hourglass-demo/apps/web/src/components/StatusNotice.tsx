export function StatusNotice({ kind, children }: { kind: "success" | "error" | "info"; children: React.ReactNode }) {
  const role = kind === "error" ? "alert" : "status";
  const classes =
    kind === "error"
      ? "bg-red-50 text-red-800 border-red-300"
      : kind === "success"
        ? "bg-green-50 text-green-800 border-green-300"
        : "bg-blue-50 text-blue-900 border-blue-300";
  return (
    <div role={role} aria-live={kind === "error" ? "assertive" : "polite"} className={`border rounded px-3 py-2 text-sm ${classes}`}>
      {children}
    </div>
  );
}
