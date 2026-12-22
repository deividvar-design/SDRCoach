import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/blog";
import { getAllObjectionPages } from "@/lib/objections";
import { SITE, absoluteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date(SITE.contentUpdated);
  const legal = new Date(SITE.legalUpdated);
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/pricing"), lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: absoluteUrl("/for-managers"), lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/for-enablement"), lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/blog"), lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/objections"), lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/karen"), lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/challenge"), lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/karen/leaderboard"), lastModified: now, changeFrequency: "weekly", priority: 0.4 },
    { url: absoluteUrl("/trust"), lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/refer"), lastModified: new Date("2026-10-30"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/affiliates"), lastModified: new Date("2026-11-06"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/research"), lastModified: new Date("2026-10-25"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/founding-partners"), lastModified: new Date("2026-11-06"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/sample-report"), lastModified: new Date("2026-11-03"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/company"), lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/privacy"), lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/terms"), lastModified: legal, changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/cookies"), lastModified: legal, changeFrequency: "yearly", priority: 0.1 },
  ];
  const posts: MetadataRoute.Sitemap = getAllPosts().map((p) => ({
    url: absoluteUrl(`/blog/${p.slug}`),
    lastModified: new Date(p.updated ?? p.date),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  const objections: MetadataRoute.Sitemap = getAllObjectionPages().map((p) => ({
    url: absoluteUrl(`/objections/${p.slug}`),
    lastModified: new Date(p.updated),
    changeFrequency: "monthly",
    priority: 0.7,
  }));
  return [...pages, ...objections, ...posts];
}
