import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { RequireAuth } from "./app/RequireAuth";
import { LoginPage } from "./features/auth/LoginPage";
import { HomePage } from "./features/home/HomePage";
import { InboxPage } from "./features/inbox/InboxPage";
import { LogInteractionPage } from "./features/intake/LogInteractionPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <AppShell>
              <Routes>
                <Route path="home" element={<HomePage />} />
                <Route path="inbox" element={<InboxPage />} />
                <Route path="interactions/new" element={<LogInteractionPage />} />
                <Route path="*" element={<Navigate to="/home" replace />} />
              </Routes>
            </AppShell>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
