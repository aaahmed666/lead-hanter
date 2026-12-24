import type { MetadataRoute } from "next";
import { GUIDES } from "@/content/guides";
import { SPECIALTIES } from "@/content/ideas";
import { SITE_URL } from "@/content/site";

const PATHS = [
  "/",
  "/request",
  "/project-ideas",
  ...SPECIALTIES.map(({ slug }) => `/project-ideas/${slug}`),
  "/sample-size",
  ...GUIDES.map(({ slug }) => `/guides/${slug}`),
  "/privacy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: new URL(path, SITE_URL).href }));
}
