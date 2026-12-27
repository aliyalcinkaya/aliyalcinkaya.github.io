#!/usr/bin/env node
/**
 * One-command CLI to publish a bookmark, note, X post, or Suno track into content/bookmarks/,
 * rebuild data/bookmarks.json + static routes + RSS feed, and optionally deploy live to kayayalc.in.
 *
 * Examples:
 *   npm run post -- https://suno.com/song/<id> --deploy
 *   npm run post -- https://example.com/article --tags "ai,data" --note "Great breakdown." --deploy
 *   npm run post -- --title "Quick thought" --note "Notes from today."
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = resolve(root, "content/bookmarks");
const args = process.argv.slice(2);

let url = "";
let title = "";
let type = "";
let source = "";
let tags = [];
let summary = "";
let image = "";
let note = "";
let date = new Date().toISOString().slice(0, 10);
let shouldDeploy = false;
let noFetch = false;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--title" && args[i + 1]) title = args[++i];
  else if (arg === "--url" && args[i + 1]) url = args[++i];
  else if (arg === "--type" && args[i + 1]) type = args[++i];
  else if (arg === "--source" && args[i + 1]) source = args[++i];
  else if (arg === "--tags" && args[i + 1]) tags = args[++i].split(",").map(s => s.trim()).filter(Boolean);
  else if (arg === "--summary" && args[i + 1]) summary = args[++i];
  else if (arg === "--image" && args[i + 1]) image = args[++i];
  else if (arg === "--note" && args[i + 1]) note = args[++i];
  else if (arg === "--date" && args[i + 1]) date = args[++i];
  else if (arg === "--deploy") shouldDeploy = true;
  else if (arg === "--no-fetch") noFetch = true;
  else if (!arg.startsWith("--") && !url && /^https?:\/\//i.test(arg)) url = arg;
  else if (!arg.startsWith("--") && !title) title = arg;
}

if (!title && !url) {
  console.error(
    'Usage: npm run post -- <url> [--title "Title"] [--source "shared|twitter|music"] [--type "bookmark|article|video|track|note"] [--tags "a,b"] [--note "..."] [--deploy]'
  );
  process.exit(1);
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeta(html, attrName, attrVal) {
  const rx = new RegExp(
    `<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`,
    "i"
  );
  const m = html.match(rx);
  return decodeHtml(m?.[1] || m?.[2] || "");
}

async function fetchUrlMetadata(targetUrl) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; kayayalc.in-publisher/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    clearTimeout(timer);
    if (!res.ok) return {};
    const html = (await res.text()).slice(0, 120000);
    const ogTitle = extractMeta(html, "property", "og:title") || extractMeta(html, "name", "twitter:title");
    const pageTitle = decodeHtml(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "");
    const ogDesc =
      extractMeta(html, "property", "og:description") ||
      extractMeta(html, "name", "description") ||
      extractMeta(html, "name", "twitter:description");
    const ogImage = extractMeta(html, "property", "og:image") || extractMeta(html, "name", "twitter:image");
    return {
      title: ogTitle || pageTitle,
      summary: ogDesc,
      image: /^https?:\/\//i.test(ogImage) ? ogImage : "",
    };
  } catch {
    return {};
  }
}

let hostname = "";
if (url) {
  try {
    hostname = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    hostname = "";
  }
}

if (url && !noFetch && (!title || !summary || !image)) {
  const fetched = await fetchUrlMetadata(url);
  if (!title && fetched.title) title = fetched.title;
  if (!summary && fetched.summary) summary = fetched.summary;
  if (!image && fetched.image) image = fetched.image;
}

// Smart source/type defaults for Suno, X/Twitter, and YouTube/Vimeo
if (!source) {
  if (hostname === "suno.com" || hostname.endsWith(".suno.com")) source = "music";
  else if (hostname === "x.com" || hostname === "twitter.com") source = "twitter";
  else source = "shared";
}

if (!type) {
  if (source === "music") type = "track";
  else if (/(youtube\.com|youtu\.be|vimeo\.com|ted\.com)$/.test(hostname)) type = "video";
  else if (url) type = "bookmark";
  else type = "note";
}

if (source === "music" && !tags.length) tags = ["suno", "music"];
if (source === "twitter" && !tags.length) tags = ["x-bookmarks"];

if (!title && url) {
  try {
    const parsed = new URL(url);
    title = parsed.hostname.replace(/^www\./, "") + (parsed.pathname !== "/" ? parsed.pathname : "");
  } catch {
    title = url;
  }
}

const finalType = type.toLowerCase();
const finalSource = source.toLowerCase();
const slugPart = title
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "")
  .slice(0, 56);
const filename = `${date}-${slugPart || "entry"}.md`;
const filePath = resolve(contentDir, filename);

const frontmatter = [
  "---",
  `title: ${JSON.stringify(title)}`,
  `date: ${date}`,
  `type: ${finalType}`,
  `source: ${finalSource}`,
  ...(url ? [`url: ${url}`] : []),
  ...(image ? [`image: ${JSON.stringify(image)}`] : []),
  `tags: [${tags.map(t => JSON.stringify(t.toLowerCase())).join(", ")}]`,
  ...(summary ? [`summary: ${JSON.stringify(summary.slice(0, 220))}`] : []),
  "---",
  "",
  note || summary || (url ? `Saved from [${url}](${url}).` : ""),
  "",
].join("\n");

mkdirSync(contentDir, { recursive: true });
writeFileSync(filePath, frontmatter, "utf8");
console.log(`Created ${filePath}`);

execFileSync(process.execPath, [resolve(root, "scripts/build-bookmarks.mjs")], { stdio: "inherit" });
execFileSync(process.execPath, [resolve(root, "scripts/build-routes.mjs")], { stdio: "inherit" });

if (shouldDeploy) {
  execFileSync(process.execPath, [resolve(root, "scripts/build-dist.mjs")], { stdio: "inherit" });
  execFileSync("npx", ["wrangler", "deploy"], { cwd: root, stdio: "inherit" });
}
