import type { Metadata, Viewport } from "next";
import { Capriola, Geist, Geist_Mono } from "next/font/google";
import { z } from "zod";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const capriola = Capriola({
  variable: "--font-display",
  weight: "400",
  subsets: ["latin"],
});

const DEFAULT_SITE_URL = "http://localhost:3000";

const SiteUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    { message: "Site URL must use http:// or https://" }
  );

function resolveMetadataBase(): URL {
  const candidate =
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : DEFAULT_SITE_URL);

  const parsed = SiteUrlSchema.safeParse(candidate);
  if (!parsed.success) {
    console.warn("Invalid site URL env for metadataBase; falling back.", {
      issues: parsed.error.issues.length,
    });
    return new URL(DEFAULT_SITE_URL);
  }

  return new URL(parsed.data);
}

const APP_TITLE = "flick — Engineering Flashcards";
const APP_DESCRIPTION =
  "Master core software engineering concepts in minutes with tactile, open-licensed flashcards across backend, data, distributed systems, frontend, and concurrency.";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: APP_TITLE,
    template: "%s — flick",
  },
  description: APP_DESCRIPTION,
  applicationName: "flick",
  openGraph: {
    type: "website",
    siteName: "flick",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem("flick.theme.v1");
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (stored === "dark" || (!stored && prefersDark)) {
      document.documentElement.classList.add("dark");
    }
  } catch (_) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${capriola.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
