import type { MetadataRoute } from "next";
import { IS_PUBLIC, SITE_URL } from "@/content/site";

export default function robots(): MetadataRoute.Robots {
  return IS_PUBLIC
    ? {
        rules: { userAgent: "*", allow: "/", disallow: "/api/" },
        sitemap: new URL("/sitemap.xml", SITE_URL).href,
      }
    : { rules: { userAgent: "*", disallow: "/" } };
}
