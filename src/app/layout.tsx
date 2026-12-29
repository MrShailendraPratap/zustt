import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/context/AppContext";
import { ToastStack } from "@/components/ToastStack";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "VibeRoom — Video & Voice Watch Party",
  description:
    "Watch synced YouTube videos, take a seat on the 12-seat voice stage, and chat live with friends.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VibeRoom",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0d0e12",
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
      <body className="min-h-full bg-[#0d0e12] text-[#f5f7fb] font-sans selection:bg-[#00c8ff]/30 selection:text-white">
        <AppProvider>
          <ServiceWorkerRegister />
          {children}
          <ToastStack />
        </AppProvider>
      </body>
    </html>
  );
}
