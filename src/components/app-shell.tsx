import type { ReactNode } from "react";
import { logoutAction } from "@/server/auth/actions";

type Props = { brand: string; userName: string; title: string; children: ReactNode };

export function AppShell({ brand, userName, title, children }: Props) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:bg-white focus:p-2">
        Skip to main content
      </a>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <p className="font-semibold">{brand}</p>
          <div className="flex items-center gap-4">
            <span>{userName}</span>
            <form action={logoutAction}>
              <button type="submit" className="rounded-md border border-white/60 px-3 py-1.5 hover:bg-white/10 focus-visible:outline-white">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
        {children}
      </main>
    </>
  );
}
