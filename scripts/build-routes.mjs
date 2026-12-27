#!/usr/bin/env node
/**
 * Generates clean static route entrypoints for GitHub Pages so direct links like
 *   /feed
 *   /post/<slug>
 *   /play/<slug>
 * return HTTP 200 OK with per-page <title>, canonical, and Open Graph metadata,
 * plus a 404.html SPA fallback and an updated sitemap.xml.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tracks } from "../tracks.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE_ORIGIN = "https://aliyalcinkaya.com";

const template = readFileSync(resolve(root, "index.html"), "utf8");
const bookmarks = JSON.parse(readFileSync(resolve(root, "data/bookmarks.json"), "utf8"));
const experiments = JSON.parse(readFileSync(resolve(root, "data/experiments.json"), "utf8"));

function escAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderRouteHtml({ title, description, canonicalPath, image }) {
  const fullTitle = title ? `${title} · Ali Yalcin Kaya` : "Ali Yalcin Kaya";
  const desc = (description || "Personal site of Ali Yalcin Kaya.").replace(/\s+/g, " ").trim().slice(0, 220);
  const canonical = `${SITE_ORIGIN}${canonicalPath}`;

  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escAttr(fullTitle)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escAttr(desc)}">`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escAttr(canonical)}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escAttr(fullTitle)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escAttr(desc)}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escAttr(canonical)}">`);

  if (image) {
    const absImg = /^https?:\/\//i.test(image) ? image : `${SITE_ORIGIN}/${image.replace(/^\/+/, "")}`;
    html = html.replace(
      /<meta name="twitter:card" content="[^"]*">/,
      `<meta property="og:image" content="${escAttr(absImg)}">\n  <meta name="twitter:card" content="summary_large_image">`
    );
  }
  return html;
}

function writeRoute(relDir, html) {
  const targetDir = resolve(root, relDir);
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(resolve(targetDir, "index.html"), html, "utf8");
}

// Reset generated route folders cleanly
for (const dir of ["feed", "post", "play"]) {
  rmSync(resolve(root, dir), { recursive: true, force: true });
}

const sitemapUrls = [
  { loc: `${SITE_ORIGIN}/`, lastmod: new Date().toISOString().slice(0, 10), priority: "1.0" },
  { loc: `${SITE_ORIGIN}/feed`, lastmod: new Date().toISOString().slice(0, 10), priority: "0.9" },
];

// 1. /feed
writeRoute(
  "feed",
  renderRouteHtml({
    title: "Feed",
    description: "Chronological index of Ali Yalcin Kaya's music tracks, interactive experiments, Choose Your Own Adventure books, articles, videos, and bookmarks.",
    canonicalPath: "/feed",
  })
);

let postCount = 0;
let playCount = 0;

// 2. Music detail pages (/post/music-<id>)
for (const tr of tracks) {
  const slug = `music-${tr.id}`;
  const path = `/post/${slug}`;
  writeRoute(
    `post/${slug}`,
    renderRouteHtml({
      title: tr.title,
      description: tr.summary || "Original electronic track by Ali Yalcin Kaya with audio-reactive WebGL visuals.",
      canonicalPath: path,
      image: tr.poster || null,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${path}`, lastmod: tr.date || "2026-11-26", priority: "0.7" });
  postCount += 1;
}

// 3. Experiments (/play/<slug> for live/playable demos + /post/exp-<slug> detail pages)
for (const ex of experiments.items || []) {
  const postSlug = `exp-${ex.slug}`;
  const postPath = `/post/${postSlug}`;
  const ogImg = ex.icon && /\.(png|jpe?g|webp)$/i.test(ex.icon) ? ex.icon : null;

  writeRoute(
    `post/${postSlug}`,
    renderRouteHtml({
      title: ex.title,
      description: ex.summary,
      canonicalPath: postPath,
      image: ogImg,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${postPath}`, lastmod: ex.date || "2026-12-27", priority: "0.7" });
  postCount += 1;

  if (ex.demoPath) {
    const playPath = `/play/${ex.slug}`;
    writeRoute(
      `play/${ex.slug}`,
      renderRouteHtml({
        title: ex.title,
        description: ex.summary,
        canonicalPath: playPath,
        image: ogImg,
      })
    );
    sitemapUrls.push({ loc: `${SITE_ORIGIN}${playPath}`, lastmod: ex.date || "2026-12-27", priority: "0.8" });
    playCount += 1;
  }
}

// 4. All Feed posts / articles / videos / photos / quotes (/post/<slug>)
for (const item of bookmarks.items || []) {
  const path = `/post/${item.slug}`;
  writeRoute(
    `post/${item.slug}`,
    renderRouteHtml({
      title: item.title,
      description: item.summary,
      canonicalPath: path,
      image: item.image || null,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${path}`, lastmod: item.date || "2026-01-01", priority: "0.6" });
  postCount += 1;
}

// 5. SPA fallback 404.html (handles unknown routes or trailing variants cleanly)
writeFileSync(resolve(root, "404.html"), template, "utf8");

// 6. Updated sitemap.xml
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    u => `  <url>
    <loc>${escAttr(u.loc)}</loc>
    <lastmod>${escAttr(u.lastmod)}</lastmod>
    <priority>${escAttr(u.priority)}</priority>
  </url>`
  )
  .join("\n")}
</urlset>
`;
writeFileSync(resolve(root, "sitemap.xml"), sitemapXml, "utf8");

console.log(`Built clean static routes: /feed, ${postCount} /post/* pages, ${playCount} /play/* pages, 404.html, and sitemap.xml (${sitemapUrls.length} URLs).`);
