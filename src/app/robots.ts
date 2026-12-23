import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Staff areas, private links and APIs. (Pages there also send noindex.)
      disallow: ["/admin", "/media-desk", "/op", "/auth", "/api/", "/practice/", "/notifications", "/search", "/apply/operator/submitted"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
