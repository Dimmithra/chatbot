import type { Metadata } from "next";
// @ts-ignore Next.js handles CSS side-effect imports; this avoids the editor-only 2882 resolution error.
import "./globals.css";

export const metadata: Metadata = {
  title: "Multi-Company FAQ Chatbot Platform",
  description: "Production-ready button-only multi-company FAQ chatbot for WordPress",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50">{children}</body>
    </html>
  );
}
