import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Finance360 — AI Personal Finance Workspace",
  description:
    "Mobile-friendly personal finance workspace with multi-agent AI, Text-to-SQL, RAG, and receipt scanning.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B0E14] text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
