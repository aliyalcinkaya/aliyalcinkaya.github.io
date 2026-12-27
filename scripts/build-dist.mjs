#!/usr/bin/env node
/**
 * Assembles a clean, self-contained Cloudflare Workers Static Assets deployment in `dist/`.
 * - Flattens /feed, /post/<slug>, and /play/<slug> into flat .html files so Cloudflare serves
 *   clean canonical URLs with direct HTTP 200 (zero 307 trailing-slash redirect hops!).
 * - Keeps book directories as <book>/index.html so relative book assets & narration paths work.
 * - Includes `_headers` (edge caching) and `_redirects` (legacy Tumblr 301s + short aliases).
 * - Enforces Cloudflare Free limits (< 20,000 files, every file < 25 MiB).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = resolve(root, "dist");

const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MiB

const ROOT_FILES = [
  "index.html",
  "404.html",
  "about.html",
  "site.css",
  "tracks.js",
  "listening-stats.js",
  "scene.js",
  "track-timing.js",
  "visual-audio.js",
  "codevember-scene.js",
  "robots.txt",
  "sitemap.xml",
  "feed.xml",
];

const PUBLIC_DIRS = ["assets", "js", "data", "experiments"];

const SKIP_REL_PATHS = new Set([
  "assets/music/music-to-video.mp4",
]);

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

for (const file of ROOT_FILES) {
  const src = resolve(root, file);
  if (existsSync(src)) {
    cpSync(src, resolve(distDir, file));
  }
}

for (const dir of PUBLIC_DIRS) {
  const src = resolve(root, dir);
  if (!existsSync(src)) continue;
  cpSync(src, resolve(distDir, dir), {
    recursive: true,
    filter: srcPath => {
      const base = srcPath.split("/").pop();
      if (base && base.startsWith(".")) return false;
      const rel = relative(root, srcPath).replaceAll("\\", "/");
      if (SKIP_REL_PATHS.has(rel)) return false;
      return true;
    },
  });
}

// Flatten SPA routes to clean .html files (direct HTTP 200 at /feed, /post/<slug>, /play/<slug> with zero 307 hops!)
if (existsSync(resolve(root, "feed/index.html"))) {
  cpSync(resolve(root, "feed/index.html"), resolve(distDir, "feed.html"));
}
for (const section of ["post", "play"]) {
  const srcSection = resolve(root, section);
  if (!existsSync(srcSection)) continue;
  const destSection = resolve(distDir, section);
  mkdirSync(destSection, { recursive: true });
  for (const entry of readdirSync(srcSection, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const srcHtml = resolve(srcSection, entry.name, "index.html");
    if (existsSync(srcHtml)) {
      cpSync(srcHtml, resolve(destSection, `${entry.name}.html`));
    }
  }
}

const headersTxt = `# Cloudflare Workers Static Assets edge caching & security headers
/experiments/choose-your-own-adventure/:book/assets/*
  Cache-Control: public, max-age=31536000, immutable

/experiments/choose-your-own-adventure/:book/narration/*
  Cache-Control: public, max-age=31536000, immutable

/experiments/choose-your-own-adventure/styles-assets/*
  Cache-Control: public, max-age=31536000, immutable

/experiments/choose-your-own-adventure/the-light-below-assets/*
  Cache-Control: public, max-age=31536000, immutable

/assets/gallery/*
  Cache-Control: public, max-age=31536000, immutable

/assets/archive/*
  Cache-Control: public, max-age=31536000, immutable

/assets/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/assets/music/*
  Cache-Control: public, max-age=604800

/data/*
  Cache-Control: public, max-age=300

/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
`;

// Build _redirects including all 1-to-1 legacy Tumblr kayayalc.in/post/* 301s
const redirectLines = [
  "# Legacy aliases",
  "/bookmarks /feed 301",
  "/posts /feed 301",
  "/experiments /feed?source=experiments 301",
  "/music /feed?source=music 301",
];

const legacyFile = resolve(root, "data/legacy-redirects.json");
let legacyCount = 0;
if (existsSync(legacyFile)) {
  const legacyData = JSON.parse(readFileSync(legacyFile, "utf8"));
  if (Array.isArray(legacyData.redirects) && legacyData.redirects.length) {
    redirectLines.push("", "# Legacy kayayalc.in Tumblr URLs (1-to-1 permanent 301 redirects)");
    for (const r of legacyData.redirects) {
      if (!r?.from || !r?.to || r.from === r.to) continue;
      redirectLines.push(`${r.from} ${r.to} 301`);
      legacyCount += 1;
    }
  }
}

writeFileSync(resolve(distDir, "_headers"), headersTxt, "utf8");
writeFileSync(resolve(distDir, "_redirects"), redirectLines.join("\n") + "\n", "utf8");

// Validate Cloudflare Free limits
let totalBytes = 0;
let fileCount = 0;
let largest = { bytes: 0, rel: "" };
const oversized = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      const st = statSync(full);
      const rel = relative(distDir, full);
      totalBytes += st.size;
      fileCount += 1;
      if (st.size > largest.bytes) largest = { bytes: st.size, rel };
      if (st.size > MAX_FILE_BYTES) oversized.push({ rel, mb: (st.size / 1024 / 1024).toFixed(2) });
    }
  }
}

walk(distDir);

if (oversized.length) {
  console.error("ERROR: Files exceed Cloudflare 25 MiB per-file limit:", oversized);
  process.exit(1);
}
if (fileCount > MAX_FILES) {
  console.error(`ERROR: File count ${fileCount} exceeds Cloudflare ${MAX_FILES} limit.`);
  process.exit(1);
}

console.log(
  `Built Cloudflare dist/: ${(totalBytes / 1024 / 1024).toFixed(1)} MB across ${fileCount} files (largest: ${(largest.bytes / 1024 / 1024).toFixed(2)} MB — ${largest.rel}, ${legacyCount} legacy 301 redirects). All limits OK.`
);
