import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Safeguarding CRM", template: "%s | Safeguarding CRM" },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render per request so the security policy nonce is applied.
  await connection();
  return (
    <html lang="en-GB">
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
