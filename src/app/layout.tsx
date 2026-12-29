import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/context/AuthContext";
import { AuthModal } from "@/components/AuthModal";
import { ToastStack } from "@/components/ToastStack";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://zustt.vercel.app"),
  title: "Zustt - Study & Video Room",
  description:
    "Study together, watch synced YouTube lectures, join voice seats, and chat live with friends on Zustt.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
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
    title: "Zustt - Study & Video Room",
    description:
      "Study together, watch synced YouTube lectures, join voice seats, and chat live with friends.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Zustt" }],
  },
  twitter: {
    card: "summary",
    title: "Zustt - Study & Video Room",
    description:
      "Study together, watch synced YouTube lectures, join voice seats, and chat live.",
    images: ["/icons/icon-512.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#f0f9ff",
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
    <html lang="en" className="light h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('zustt_color_theme');if(t==='dark'){document.documentElement.classList.remove('light');document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full bg-gradient-to-br from-sky-50 via-white to-indigo-50/60 dark:from-[#060B19] dark:via-[#0B132B] dark:to-[#070D20] text-slate-900 dark:text-slate-100 font-sans transition-colors duration-300 selection:bg-cyan-400/30">
        <AppProvider>
          <AuthProvider>
            <ServiceWorkerRegister />
            {children}
            <AuthModal />
            <ToastStack />
          </AuthProvider>
        </AppProvider>
      </body>
    </html>
  );
}
