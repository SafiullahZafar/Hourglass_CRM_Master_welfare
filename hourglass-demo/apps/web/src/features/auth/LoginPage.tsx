import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROLE_LABELS, type RoleCode } from "@hourglass/contracts";
import { useAuth } from "../../app/AuthContext";
import { StatusNotice } from "../../components/StatusNotice";
import { ApiError } from "../../lib/api";

const PERSONAS: Array<{ email: string; roleCode: RoleCode; name: string }> = [
  { email: "h@demo.invalid", roleCode: "H", name: "Hana Demo" },
  { email: "w@demo.invalid", roleCode: "W", name: "Will Demo" },
  { email: "v@demo.invalid", roleCode: "V", name: "Vera Demo" },
  { email: "l@demo.invalid", roleCode: "L", name: "Leah Demo" },
  { email: "m@demo.invalid", roleCode: "M", name: "Morgan Demo" },
  { email: "t@demo.invalid", roleCode: "T", name: "Tara Demo" },
  { email: "a@demo.invalid", roleCode: "A", name: "Amir Demo" },
];

export function LoginPage() {
  const { loginAsPersona, loginWithPassword } = useAuth();
  const navigate = useNavigate();
  const [showManual, setShowManual] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handlePersona(personaEmail: string) {
    setError(null);
    setBusy(true);
    try {
      await loginAsPersona(personaEmail);
      navigate("/home", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await loginWithPassword(email, password);
      navigate("/home", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-offwhite px-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow p-6">
        <h1 className="text-xl font-semibold text-navy">Safeguarding CRM</h1>
        <p className="text-sm text-gray-600 mb-1">Pixora Softtech &bull; Demonstration</p>
        <p className="text-xs bg-teal/10 text-teal border border-teal/30 rounded px-2 py-1 inline-block mb-4">
          Fictional data only -- no real service users
        </p>

        {error && (
          <div className="mb-4">
            <StatusNotice kind="error">{error}</StatusNotice>
          </div>
        )}

        <h2 className="text-sm font-semibold text-gray-700 mb-2">Sign in as a demo persona</h2>
        <div className="grid grid-cols-1 gap-2 mb-4">
          {PERSONAS.map((p) => (
            <button
              key={p.email}
              type="button"
              disabled={busy}
              onClick={() => handlePersona(p.email)}
              className="text-left border border-gray-200 rounded px-3 py-2 hover:border-teal hover:bg-teal/5 disabled:opacity-50"
            >
              <span className="font-medium">{p.name}</span>
              <span className="text-gray-500 text-sm"> &middot; {ROLE_LABELS[p.roleCode]}</span>
            </button>
          ))}
        </div>

        <button type="button" className="text-sm text-teal underline mb-2" onClick={() => setShowManual((v) => !v)} aria-expanded={showManual}>
          {showManual ? "Hide manual sign-in" : "Manual sign-in instead"}
        </button>

        {showManual && (
          <form onSubmit={handleManualSubmit} className="mt-2 space-y-3" noValidate>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <div className="flex gap-2">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full border border-gray-300 rounded px-2 py-1.5"
                />
                <button type="button" className="mt-1 text-sm text-teal" onClick={() => setShowPassword((v) => !v)}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <p className="text-xs text-gray-500">
              Labelled demo simulation of Microsoft sign-in / MFA is available after a successful password check (no real
              credentials collected).
            </p>
            <button type="submit" disabled={busy} className="w-full bg-teal text-white rounded px-3 py-2 font-medium disabled:opacity-50">
              Sign in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
