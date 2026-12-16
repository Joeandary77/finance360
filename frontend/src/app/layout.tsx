import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Finance360 - AI Personal Finance Workspace",
  description:
    "Mobile-friendly personal finance workspace with AI and receipt scanning.",
};

const themeScript = `
  try {
    const saved = localStorage.getItem("finance360-theme");
    document.documentElement.dataset.theme =
      saved === "light" ? "light" : "dark";
  } catch {
    document.documentElement.dataset.theme = "dark";
  }
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>

      <body suppressHydrationWarning className="min-h-screen bg-f360-bg text-f360-text antialiased selection:bg-emerald-500/30 selection:text-f360-text">
        {children}
      </body>
    </html>
  );
}
