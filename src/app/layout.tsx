import type { Metadata } from "next";
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const newsreaderSerif = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://openleaf.karann.workers.dev"),
  title: {
    default: "Openleaf — Free, Local-First LaTeX Workspace",
    template: "%s · Openleaf",
  },
  description:
    "Write, preview, and export multi-file LaTeX and Markdown documents right in your browser. Free, open-source Overleaf alternative with no account required.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    url: "https://openleaf.karann.workers.dev/",
    title: "Openleaf — Free, Local-First LaTeX Workspace",
    description:
      "Write, preview, and export multi-file LaTeX and Markdown documents right in your browser. No account or API key required.",
    siteName: "Openleaf",
  },
  twitter: {
    card: "summary",
    title: "Openleaf — Free, Local-First LaTeX Workspace",
    description:
      "Free, open-source Overleaf alternative with live KaTeX preview, templates, and Markdown support.",
  },
};

const SPECULATION_RULES = JSON.stringify({
  prerender: [
    {
      where: {
        and: [
          { href_matches: "/app*" },
          { not: { href_matches: "/api/*" } },
        ],
      },
      eagerness: "moderate",
    },
  ],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${jakartaSans.variable} ${newsreaderSerif.variable} ${jetbrainsMono.variable}`}>
        {children}
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{ __html: SPECULATION_RULES }}
        />
      </body>
    </html>
  );
}
