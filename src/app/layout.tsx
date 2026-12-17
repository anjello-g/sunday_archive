import type { Metadata, Viewport } from "next";
// Self-hosted through Fontsource (SIL OFL): no font request at runtime, so
// the booth works offline and canvas export can wait for the same files.
// Fraunces uses the full-axes build (wght, opsz, SOFT, WONK).
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource/gaegu/400.css";
import "@fontsource/gaegu/700.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/ui/ServiceWorkerRegister";
import { KioskController } from "@/lib/session/kiosk";

export const metadata: Metadata = {
  title: "Sunday Archive — Your on-the-go photobooth",
  description: "Built with ❤️. Your photos stay on your device unless you choose to share them.",
  applicationName: "Sunday Archive",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sunday",
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  maximumScale: 5,
  themeColor: "#F5F2EA",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <ServiceWorkerRegister />
        <KioskController />
      </body>
    </html>
  );
}
