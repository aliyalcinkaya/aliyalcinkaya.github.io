#!/usr/bin/env node
/**
 * Generates clean static route entrypoints with per-page <title>, canonical,
 * Open Graph / Twitter Card metadata, and pre-rendered semantic HTML for crawlers:
 *   /feed
 *   /post/<slug>
 *   /play/<slug>
 * plus 404.html SPA fallback and sitemap.xml targeting https://kayayalc.in.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tracks } from "../tracks.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE_ORIGIN = "https://kayayalc.in";
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/og-card.png`;

const template = readFileSync(resolve(root, "index.html"), "utf8");
const portfolio = JSON.parse(readFileSync(resolve(root, "data/portfolio.json"), "utf8"));
const bookmarks = JSON.parse(readFileSync(resolve(root, "data/bookmarks.json"), "utf8"));
const experiments = JSON.parse(readFileSync(resolve(root, "data/experiments.json"), "utf8"));

function escAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toRfc2822(dateStr) {
  const parsed = new Date(`${dateStr || "2026-01-01"}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? new Date().toUTCString() : parsed.toUTCString();
}

function renderRouteHtml({ title, description, canonicalPath, image, visibleView = "overview", prerenderArticleHtml = null }) {
  const fullTitle = title ? `${title} · Ali Yalcin Kaya` : "Ali Yalcin Kaya";
  const desc = (description || "Personal site of Ali Yalcin Kaya.").replace(/\s+/g, " ").trim().slice(0, 220);
  const canonical = `${SITE_ORIGIN}${canonicalPath}`;
  const absImg = image
    ? /^https?:\/\//i.test(image)
      ? image
      : `${SITE_ORIGIN}/${image.replace(/^\/+/, "")}`
    : DEFAULT_OG_IMAGE;

  let html = template;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escAttr(fullTitle)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escAttr(desc)}">`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escAttr(canonical)}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escAttr(fullTitle)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escAttr(desc)}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escAttr(canonical)}">`);
  html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escAttr(absImg)}">`);
  html = html.replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${escAttr(absImg)}">`);

  if (visibleView === "feed" || visibleView === "post") {
    html = html.replace(
      '<section id="view-overview" class="bento-grid" aria-label="Portfolio overview">',
      '<section id="view-overview" class="bento-grid" aria-label="Portfolio overview" hidden>'
    );
    html = html.replace(
      '<a class="nav-pill" href="/" data-nav="overview" aria-current="page">Overview</a>',
      '<a class="nav-pill" href="/" data-nav="overview">Overview</a>'
    );
    html = html.replace(
      '<a class="nav-pill" href="/feed" data-nav="feed">Feed</a>',
      '<a class="nav-pill" href="/feed" data-nav="feed" aria-current="page">Feed</a>'
    );
  }
  if (visibleView === "feed") {
    html = html.replace(
      '<section id="view-feed" class="stack-view" aria-label="Feed" hidden>',
      '<section id="view-feed" class="stack-view" aria-label="Feed">'
    );
  } else if (visibleView === "post") {
    html = html.replace(
      '<section id="view-post-detail" class="post-detail-shell" aria-label="Item detail" hidden>',
      '<section id="view-post-detail" class="post-detail-shell" aria-label="Item detail">'
    );
  }

  if (prerenderArticleHtml) {
    html = html.replace(
      '<article id="post-detail-article" class="card post-detail-card"></article>',
      `<article id="post-detail-article" class="card post-detail-card">${prerenderArticleHtml}</article>`
    );
  }
  return html;
}

function writeRoute(relDir, html) {
  const targetDir = resolve(root, relDir);
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(resolve(targetDir, "index.html"), html, "utf8");
}

for (const dir of ["feed", "post", "play"]) {
  rmSync(resolve(root, dir), { recursive: true, force: true });
}

const sitemapUrls = [
  { loc: `${SITE_ORIGIN}/`, lastmod: new Date().toISOString().slice(0, 10), priority: "1.0" },
  { loc: `${SITE_ORIGIN}/feed`, lastmod: new Date().toISOString().slice(0, 10), priority: "0.9" },
];

const rssItems = [];

// 1. /feed
writeRoute(
  "feed",
  renderRouteHtml({
    title: "Feed",
    description: "Chronological index of Ali Yalcin Kaya's apps, interactive books, music tracks, experiments, articles, videos, and bookmarks.",
    canonicalPath: "/feed",
    visibleView: "feed",
  })
);

let postCount = 0;
let playCount = 0;

// 2. Apps & Ventures (/post/app-<slug>)
for (const v of portfolio.ventures || []) {
  if (v.statusTone === "dead" || !v.slug) continue;
  const slug = `app-${v.slug}`;
  const path = `/post/${slug}`;
  const ogImg = v.image || (v.icon && /\.(png|jpe?g|webp)$/i.test(v.icon) ? v.icon : null);
  writeRoute(
    `post/${slug}`,
    renderRouteHtml({
      title: v.name,
      description: v.description,
      canonicalPath: path,
      image: ogImg,
      visibleView: "post",
      prerenderArticleHtml: `<header class="post-detail-head"><h1 class="post-detail-title">${escAttr(v.name)}</h1></header><div class="post-detail-body"><div class="bm-prose"><p>${escAttr(v.description)}</p></div></div>`,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${path}`, lastmod: v.date || "2026-12-26", priority: "0.7" });
  rssItems.push({
    title: v.name,
    link: `${SITE_ORIGIN}${path}`,
    date: v.date || "2026-12-26",
    category: "Apps",
    description: v.description || "",
  });
  postCount += 1;
}

// 3. Music detail pages (/post/music-<id>)
for (const tr of tracks) {
  const slug = `music-${tr.id}`;
  const path = `/post/${slug}`;
  const summary = tr.summary || "Original electronic track by Ali Yalcin Kaya with audio-reactive WebGL visuals.";
  writeRoute(
    `post/${slug}`,
    renderRouteHtml({
      title: tr.title,
      description: summary,
      canonicalPath: path,
      image: tr.poster || null,
      visibleView: "post",
      prerenderArticleHtml: `<header class="post-detail-head"><h1 class="post-detail-title">${escAttr(tr.title)}</h1></header><div class="post-detail-body"><div class="bm-prose"><p>${escAttr(summary)}</p></div></div>`,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${path}`, lastmod: tr.date || "2026-11-26", priority: "0.7" });
  rssItems.push({
    title: tr.title,
    link: `${SITE_ORIGIN}${path}`,
    date: tr.date || "2026-11-26",
    category: "Music",
    description: summary,
  });
  postCount += 1;
}

// 4. Playable Books & Experiments (/play/<slug> + /post/exp-<slug>)
for (const ex of experiments.items || []) {
  const postSlug = `exp-${ex.slug}`;
  const postPath = `/post/${postSlug}`;
  const ogImg = ex.image || (ex.icon && /\.(png|jpe?g|webp)$/i.test(ex.icon) ? ex.icon : null);
  const isBook = String(ex.demoPath || "").includes("choose-your-own-adventure");

  writeRoute(
    `post/${postSlug}`,
    renderRouteHtml({
      title: ex.title,
      description: ex.summary,
      canonicalPath: postPath,
      image: ogImg,
      visibleView: "post",
      prerenderArticleHtml: `<header class="post-detail-head"><h1 class="post-detail-title">${escAttr(ex.title)}</h1></header><div class="post-detail-body"><div class="bm-prose"><p>${escAttr(ex.summary)}</p></div></div>`,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${postPath}`, lastmod: ex.date || "2026-12-27", priority: "0.7" });
  rssItems.push({
    title: ex.title,
    link: `${SITE_ORIGIN}${ex.demoPath ? `/play/${ex.slug}` : postPath}`,
    date: ex.date || "2026-12-27",
    category: isBook ? "Books" : "Experiments",
    description: ex.summary || "",
  });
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
        visibleView: "feed",
      })
    );
    sitemapUrls.push({ loc: `${SITE_ORIGIN}${playPath}`, lastmod: ex.date || "2026-12-27", priority: "0.8" });
    playCount += 1;
  }

  if (ex.altDemo?.slug && ex.altDemo?.demoPath) {
    const altPath = `/play/${ex.altDemo.slug}`;
    writeRoute(
      `play/${ex.altDemo.slug}`,
      renderRouteHtml({
        title: ex.altDemo.title || ex.title,
        description: ex.summary,
        canonicalPath: altPath,
        image: ex.gallery?.[1]?.src || ogImg,
        visibleView: "feed",
      })
    );
    sitemapUrls.push({ loc: `${SITE_ORIGIN}${altPath}`, lastmod: ex.date || "2026-12-27", priority: "0.8" });
    playCount += 1;
  }
}

// 5. All Feed posts / articles / videos / photos / quotes (/post/<slug>)
for (const item of bookmarks.items || []) {
  const path = `/post/${item.slug}`;
  const ogImg = item.image || item.posterUrl || null;
  writeRoute(
    `post/${item.slug}`,
    renderRouteHtml({
      title: item.title,
      description: item.summary,
      canonicalPath: path,
      image: ogImg,
      visibleView: "post",
      prerenderArticleHtml: `<header class="post-detail-head"><h1 class="post-detail-title">${escAttr(item.title)}</h1></header><div class="post-detail-body"><div class="bm-prose">${item.html || `<p>${escAttr(item.summary)}</p>`}</div></div>`,
    })
  );
  sitemapUrls.push({ loc: `${SITE_ORIGIN}${path}`, lastmod: item.date || "2026-01-01", priority: "0.6" });
  rssItems.push({
    title: item.title,
    link: `${SITE_ORIGIN}${path}`,
    date: item.date || "2026-01-01",
    category: item.source || "Feed",
    description: item.summary || "",
  });
  postCount += 1;
}

// 6. SPA fallback 404.html
writeFileSync(resolve(root, "404.html"), template, "utf8");

// 7. Updated sitemap.xml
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

// 8. RSS 2.0 feed.xml
rssItems.sort((a, b) => b.date.localeCompare(a.date) || b.link.localeCompare(a.link));
const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Ali Yalcin Kaya</title>
    <link>${SITE_ORIGIN}/feed</link>
    <description>Apps, interactive books, original music, experiments, articles, and bookmarks by Ali Yalcin Kaya.</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_ORIGIN}/feed.xml" rel="self" type="application/rss+xml" />
${rssItems
  .map(
    item => `    <item>
      <title>${escXml(item.title)}</title>
      <link>${escXml(item.link)}</link>
      <guid isPermaLink="true">${escXml(item.link)}</guid>
      <pubDate>${toRfc2822(item.date)}</pubDate>
      <category>${escXml(item.category)}</category>
      <description>${escXml(item.description)}</description>
    </item>`
  )
  .join("\n")}
  </channel>
</rss>
`;
writeFileSync(resolve(root, "feed.xml"), rssXml, "utf8");

console.log(`Built clean static routes for ${SITE_ORIGIN}: /feed, ${postCount} /post/* pages, ${playCount} /play/* pages, 404.html, sitemap.xml (${sitemapUrls.length} URLs), and feed.xml (${rssItems.length} items).`);
