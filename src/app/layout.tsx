import type { Metadata } from "next";
import "./globals.css";
import { config } from "@/lib/config";

const title = "Pactia: usage rights tracker for UGC creators";
const description = "Track the usage rights on your brand deals, see whether brands still show your videos, and send renewal links before deals end.";

export const metadata: Metadata = {
  metadataBase: new URL(config.appUrl),
  title: { default: title, template: "%s · Pactia" }, description,
  icons: { icon: "/icon.svg" },
  openGraph: { title, description, siteName: "Pactia", type: "website", images: [{ url: "/og", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/og"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@700;800;900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.theme==="dark")document.documentElement.dataset.theme="dark"}catch(e){}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
