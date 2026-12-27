#!/usr/bin/env node
/**
 * Syndicates published articles from Growth Analytics Marketing, Vendo Data,
 * and configured RSS feeds into content/bookmarks/ as canonical summary cards.
 *
 * Idempotent: safe to re-run whenever new posts are published.
 * Never overwrites or deletes kayayalc.in archive, twitter, or manually shared posts.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = resolve(root, "content/bookmarks");
const feedsConfig = JSON.parse(readFileSync(resolve(root, "data/feeds.json"), "utf8"));

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function readGitOrFile(repoPath, gitRelPath) {
  if (!existsSync(repoPath)) return null;
  try {
    return execFileSync("git", ["-C", repoPath, "show", `origin/main:${gitRelPath}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    const abs = resolve(repoPath, gitRelPath);
    return existsSync(abs) ? readFileSync(abs, "utf8") : null;
  }
}

function unquoteJs(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\");
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function parseGamBlogPosts(src) {
  if (!src) return [];
  const postsStart = src.indexOf("export const posts");
  if (postsStart === -1) return [];
  const slice = src.slice(postsStart);
  const blocks = slice.split(/\n\s*\{\s*\n\s*slug:/g).slice(1);
  const results = [];

  for (const rawBlock of blocks) {
    const block = "slug:" + rawBlock;
    const slug = unquoteJs(block.match(/slug:\s*(['"][^'"]+['"])/)?.[1]);
    const title = unquoteJs(block.match(/title:\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")/)?.[1]);
    const excerpt = unquoteJs(block.match(/excerpt:\s*\n?\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")/)?.[1]);
    const date = unquoteJs(block.match(/date:\s*(['"][^'"]+['"])/)?.[1]);
    const author = unquoteJs(block.match(/author:\s*(['"][^'"]+['"])/)?.[1]);
    const readingTime = unquoteJs(block.match(/readingTime:\s*(['"][^'"]+['"])/)?.[1]);
    const tagsRaw = block.match(/tags:\s*\[([^\]]*)\]/)?.[1] || "";
    const tags = [...tagsRaw.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1].toLowerCase());

    if (!slug || !title) continue;
    results.push({
      slug,
      title,
      date: date || "2026-01-01",
      type: "article",
      source: "gam",
      url: `https://www.growthanalyticsmarketing.com/blog/${slug}`,
      tags: [...new Set([...tags, "gam"])],
      summary: excerpt || title,
      body: [
        excerpt || title,
        "",
        `Originally published on [Growth Analytics Marketing](https://www.growthanalyticsmarketing.com/blog/${slug})${author ? ` by ${author}` : ""}${readingTime ? ` · ${readingTime}` : ""}.`,
      ].join("\n"),
    });
  }
  return results;
}

function parseVendoBlogPosts(src) {
  if (!src) return [];
  const arrStart = src.indexOf("export const blogPosts");
  if (arrStart === -1) return [];
  const slice = src.slice(arrStart);
  const blocks = slice.split(/\n\s*\{\s*\n\s*slug:/g).slice(1);
  const results = [];

  for (const rawBlock of blocks) {
    const block = "slug:" + rawBlock;
    const slug = unquoteJs(block.match(/slug:\s*(['"][^'"]+['"])/)?.[1]);
    const title = unquoteJs(block.match(/title:\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")/)?.[1]);
    const description = unquoteJs(block.match(/description:\s*\n?\s*('(?:\\'|[^'])*'|"(?:\\"|[^"])*")/)?.[1]);
    const date = unquoteJs(block.match(/publishedAt:\s*(['"][^'"]+['"])/)?.[1]);
    const category = unquoteJs(block.match(/category:\s*(['"][^'"]+['"])/)?.[1]);
    const tagsRaw = block.match(/tags:\s*\[([^\]]*)\]/)?.[1] || "";
    const tags = [...tagsRaw.matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1].toLowerCase());

    if (!slug || !title) continue;
    results.push({
      slug,
      title,
      date: date || "2026-01-01",
      type: "article",
      source: "vendodata.com",
      url: `https://vendodata.com/blog/${slug}`,
      tags: [...new Set([category?.toLowerCase(), ...tags, "vendo"].filter(Boolean))],
      summary: description || title,
      body: [
        description || title,
        "",
        `Originally published on [Vendo Data](https://vendodata.com/blog/${slug}).`,
      ].join("\n"),
    });
  }
  return results;
}

function decodeXml(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function fetchRssFeed(feed) {
  try {
    const res = await fetch(feed.url, { headers: { "User-Agent": "kayayalc-in-syndicator" } });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
    return items
      .map(([, inner]) => {
        const title = decodeXml(inner.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
        const link = decodeXml(inner.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]);
        const desc = decodeXml(inner.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1]).replace(/<[^>]+>/g, "");
        const pubDate = decodeXml(inner.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]);
        const parsed = pubDate ? new Date(pubDate) : null;
        const date = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
        if (!title || !link) return null;
        const slug = slugify(new URL(link).pathname.split("/").filter(Boolean).pop() || title);
        return {
          slug,
          title,
          date,
          type: feed.type || "article",
          source: feed.source,
          url: link,
          tags: [feed.source.replace(/\..*$/, "")],
          summary: desc || title,
          body: [desc || title, "", `Originally published on [${feed.source}](${link}).`].join("\n"),
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function writePost(item) {
  const prefix = item.source.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  const filename = `${item.date}-${prefix}-${slugify(item.slug || item.title)}.md`;
  const md = [
    "---",
    `title: ${JSON.stringify(item.title)}`,
    `date: ${item.date}`,
    `type: ${item.type}`,
    `source: ${item.source}`,
    `url: ${item.url}`,
    `tags: [${(item.tags || []).map(t => JSON.stringify(t)).join(", ")}]`,
    `summary: ${JSON.stringify(String(item.summary || "").slice(0, 200))}`,
    "---",
    "",
    item.body,
    "",
  ].join("\n");
  writeFileSync(resolve(contentDir, filename), md, "utf8");
}

async function main() {
  mkdirSync(contentDir, { recursive: true });
  const collected = new Map();

  // 1. Local Growth Analytics Marketing blog (origin/main)
  const gamSrc = readGitOrFile(feedsConfig.localSources?.gamWebsiteRepo, "src/content/blog.js");
  for (const post of parseGamBlogPosts(gamSrc)) {
    collected.set(post.url, post);
  }

  // 2. Local Vendo Data blog (origin/main)
  const vendoSrc = readGitOrFile(feedsConfig.localSources?.vendoWebsiteRepo, "apps/web/src/data/blog.ts");
  for (const post of parseVendoBlogPosts(vendoSrc)) {
    collected.set(post.url, post);
  }

  // 3. Configured live RSS feeds (fills in anything not already synced locally)
  for (const feed of feedsConfig.rssFeeds || []) {
    const rssItems = await fetchRssFeed(feed);
    for (const post of rssItems) {
      if (!collected.has(post.url)) collected.set(post.url, post);
    }
  }

  for (const post of collected.values()) {
    writePost(post);
  }

  console.log(`Syndicated ${collected.size} articles from Vendo & GAM into ${contentDir}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
