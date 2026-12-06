import type { Metadata } from "next";
import { appName } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Gastanmeldungen",
  description: "Gastanmeldungen zu Terminen prüfen, zulassen oder ablehnen.",
  robots: "noindex, nofollow",
  openGraph: {
    title: `Gastanmeldungen | ${appName}`,
  },
};
