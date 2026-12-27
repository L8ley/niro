import { APP_DOMAIN } from "@/lib/config"
import type { MetadataRoute } from "next"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/c/",
        "/p/",
        "/api/",
        "/auth/callback",
        "/checkout",
        "/portal",
      ],
    },
    sitemap: `${APP_DOMAIN}/sitemap.xml`,
  }
}
