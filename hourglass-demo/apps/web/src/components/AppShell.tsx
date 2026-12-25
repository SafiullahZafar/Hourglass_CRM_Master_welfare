import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../app/AuthContext";
import { ROLE_LABELS } from "@hourglass/contracts";

export function AppShell({ children }: { children: ReactNode }) {
  const { me, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const canSeeInbox = me?.roleCode === "H" || me?.roleCode === "L";
  const canLogInteraction = me?.roleCode === "H" || me?.roleCode === "L";

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="bg-navy text-white">
        <div className="flex items-center justify-between px-gutter py-3">
          <div className="flex items-center gap-3">
            <span className="font-semibold">Safeguarding CRM</span>
            <span className="text-xs bg-teal px-2 py-1 rounded" aria-label="This is a demonstration system using fictional data only">
              Fictional data only
            </span>
          </div>
          {me && (
            <div className="flex items-center gap-4 text-sm">
              {canLogInteraction && (
                <Link to="/interactions/new" className="bg-teal px-3 py-1.5 rounded font-medium">
                  Log interaction
                </Link>
              )}
              <span>
                {me.displayName} &middot; {ROLE_LABELS[me.roleCode]}
              </span>
              <button type="button" onClick={handleLogout} className="underline">
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="flex flex-1">
        {me && (
          <nav aria-label="Primary" className="w-[232px] bg-white border-r border-gray-200 shrink-0">
            <ul className="py-4">
              <NavLink to="/home" current={location.pathname} label="My day" />
              {canSeeInbox && <NavLink to="/inbox" current={location.pathname} label="Omnichannel inbox" />}
            </ul>
          </nav>
        )}
        <main id="main-content" className="flex-1 p-gutter">
          <p className="text-xs text-gray-500 mb-4">Pixora Softtech &bull; Demonstration</p>
          {children}
        </main>
      </div>
    </div>
  );
}

function NavLink({ to, current, label }: { to: string; current: string; label: string }) {
  const active = current === to;
  return (
    <li>
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={`block px-4 py-2 text-sm ${active ? "bg-offwhite font-semibold text-navy border-l-4 border-teal" : "text-gray-700 hover:bg-offwhite"}`}
      >
        {label}
      </Link>
    </li>
  );
}
