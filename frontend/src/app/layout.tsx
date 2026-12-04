import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "ArcGIS Documentation Guide",
  description: "AI-powered chat for ArcGIS Pro and ArcMap documentation",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
