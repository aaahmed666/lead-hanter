import type { Metadata } from "next";
import { SITE_NAME } from "@/content/site";

export const pageMeta = (title: string, description: string, path: string): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  openGraph: { title, description, url: path, siteName: SITE_NAME, locale: "ar_SA", type: "website" },
  twitter: { card: "summary", title, description },
});

/** `<` is escaped so that no text can close the script element. */
export const jsonLd = (data: object) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
