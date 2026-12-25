import type { ReactNode } from "react";

export function FormPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <p className="mb-6 font-semibold text-teal">Safeguarding CRM</p>
      <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mb-6 mt-2 text-slate-600">{intro}</p>
        {children}
      </div>
    </main>
  );
}
