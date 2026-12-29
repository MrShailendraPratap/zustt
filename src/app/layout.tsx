import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/context/AppContext";
import { ToastStack } from "@/components/ToastStack";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://zustt.vercel.app"),
  title: "Zustt — Private Video & Voice Watch-Party",
  description:
    "An intimate obsidian velvet lounge for synced YouTube screenings, 12-seat voice salons, and live conversation.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Zustt",
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Zustt — Private Video & Voice Watch-Party",
    description:
      "An intimate obsidian velvet lounge for synced YouTube screenings, 12-seat voice salons, and live conversation.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Zustt" }],
  },
  twitter: {
    card: "summary",
    title: "Zustt — Private Video & Voice Watch-Party",
    description:
      "Synced YouTube screenings, 12-seat voice salons, and live conversation.",
    images: ["/icons/icon-512.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#090a0d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400;1,500;1,600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full bg-[#090a0d] text-[#f6f3ec] font-sans selection:bg-[#d4af6a]/30 selection:text-[#f6f3ec]">
        <AppProvider>
          <ServiceWorkerRegister />
          {children}
          <ToastStack />
        </AppProvider>
      </body>
    </html>
  );
}
