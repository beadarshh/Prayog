import type { Metadata } from "next";
import { Open_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { a11yBootScript } from "@/lib/a11y";
import { site } from "@/config/site";

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: site.browserTitle, template: `%s | ${site.browserTitle}` },
  description: site.tagline,
  openGraph: { title: site.browserTitle, description: site.tagline, siteName: site.name, type: "website" },
  icons: {
    icon: [
      { url: "/icons/prayog-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/prayog-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/prayog-180.png", sizes: "180x180", type: "image/png" }],
  },
};

// The page frame (top bar, header, menu) lives in each route group's own layout:
// (public) for the website, (auth) for login and register, and the dashboards for signed-in users.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${openSans.variable} ${devanagari.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: a11yBootScript }} />
      </head>
      <body className="flex min-h-screen flex-col">{children}</body>
    </html>
  );
}
