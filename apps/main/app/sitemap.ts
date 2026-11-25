import type { MetadataRoute } from "next";

const SITE_URL = "https://ricomatrix.com";

// Only the marketing landing page is confirmed open to unauthenticated
// visitors (proxy.ts redirects /library, /chapters, /royalty,
// /profile, /rico, /skills, and /documentation to "/" without a connected
// wallet). Add more entries here once other routes are confirmed public.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_URL}/bonus`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/event`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];
}
