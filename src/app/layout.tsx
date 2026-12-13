import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pactia: usage rights tracker for UGC creators",
  description: "Track the usage rights on your brand deals, see whether brands still show your videos, and send renewal links before deals end.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@700;800;900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
