import type { Metadata } from "next";
import { connection } from "next/server";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hourglass Safeguarding CRM", template: "%s | Hourglass Safeguarding CRM" },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render per request so the security policy nonce is applied.
  await connection();
  return (
    <html lang="en-GB">
      {/* Browser extensions add attributes to <body>. This ignores those only, not mismatches inside the page. */}
      <body className="min-h-dvh font-sans antialiased" suppressHydrationWarning>{children}</body>
    </html>
  );
}
