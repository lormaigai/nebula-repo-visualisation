import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteDescription =
  "Nebula turns a public GitHub profile into an explorable universe — every repository is a star, related repositories form constellations.";

export const metadata: Metadata = {
  title: {
    default: "Nebula",
    template: "%s · Nebula",
  },
  description: siteDescription,
  openGraph: {
    title: "Nebula",
    description: siteDescription,
    siteName: "Nebula",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground flex min-h-full flex-col">
        <a
          href="#main"
          className="focus-visible:bg-surface focus-visible:text-foreground sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded focus-visible:px-4 focus-visible:py-2"
        >
          Skip to content
        </a>
        <header className="border-border border-b">
          <nav
            aria-label="Primary"
            className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4"
          >
            <Link href="/" className="font-semibold tracking-tight">
              Nebula
            </Link>
            <div className="text-muted flex items-center gap-6 text-sm">
              <Link href="/universe" className="hover:text-foreground">
                Universe
              </Link>
              <Link href="/projects" className="hover:text-foreground">
                Projects
              </Link>
            </div>
          </nav>
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
          {children}
        </main>
      </body>
    </html>
  );
}
