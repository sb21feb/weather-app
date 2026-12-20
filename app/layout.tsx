import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SKY CRED — Live Weather",
  description:
    "Check the sky's credit score before you step out. SKY CRED turns live weather into a simple 0–100 comfort score with a clear breakdown and practical tips for any city.",
  applicationName: "SKY CRED",
  keywords: ["weather", "SKY CRED", "weather score", "comfort index", "live weather", "city weather"],
  openGraph: {
    title: "SKY CRED — Live Weather",
    description:
      "Check the sky's credit score before you step out. Live weather, a 0–100 comfort score and practical tips for any city.",
    siteName: "SKY CRED",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "SKY CRED — Live Weather",
    description: "Check the sky's credit score before you step out.",
  },
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#060607",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
