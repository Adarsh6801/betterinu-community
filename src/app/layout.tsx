import type { Metadata } from "next";
import { Archivo, Archivo_Black, Diphylleia } from "next/font/google";
import { RememberTimeZone } from "@/components/local-time";
import { getViewer } from "@/lib/auth";
import { siteName, siteUrl } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo" });
const archivoBlack = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-archivo-black" });
const diphylleia = Diphylleia({ subsets: ["latin"], weight: "400", variable: "--font-diphylleia" });

const description = "The Betterinu community: ask doubts, share projects and interview stories, and join live webinars and workshops.";
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: siteName, template: `%s | ${siteName}` },
  description,
  openGraph: { title: siteName, description, siteName, type: "website" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <html lang="en" className={`${archivo.variable} ${archivoBlack.variable} ${diphylleia.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans">
        {viewer && <RememberTimeZone saved={viewer.profile.time_zone} />}
        {children}
      </body>
    </html>
  );
}
