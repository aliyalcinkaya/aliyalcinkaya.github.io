#!/usr/bin/env node
/**
 * Imports X/Twitter bookmarks from a JSON export (e.g. X archive, Bird/Dewey/Bookmarks exporter)
 * into content/bookmarks/ with `source: twitter`.
 *
 * Usage:
 *   npm run import:twitter -- ./path/to/twitter-bookmarks.json
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = resolve(root, "content/bookmarks");
const inputFile = process.argv[2];

if (!inputFile) {
  console.error("Usage: npm run import:twitter -- <path-to-twitter-bookmarks.json>");
  process.exit(1);
}

const raw = JSON.parse(readFileSync(resolve(inputFile), "utf8"));
const list = Array.isArray(raw) ? raw : raw.bookmarks || raw.tweets || raw.items || [];

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
}

mkdirSync(contentDir, { recursive: true });
let imported = 0;

for (const item of list) {
  const tweet = item.tweet || item;
  const text = String(tweet.full_text || tweet.text || tweet.note || "").trim();
  const url = tweet.url || tweet.tweet_url || (tweet.id_str ? `https://x.com/i/web/status/${tweet.id_str}` : "");
  if (!text && !url) continue;

  const author = tweet.author?.username || tweet.screen_name || tweet.username || "";
  const created = tweet.created_at || tweet.date || new Date().toISOString();
  const parsedDate = new Date(created);
  const date = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString().slice(0, 10) : parsedDate.toISOString().slice(0, 10);

  const firstLine = text.split("\n")[0].replace(/https?:\/\/\S+/g, "").trim();
  const titleBase = author ? `@${author}: ${firstLine || "Bookmarked post"}` : firstLine || "Bookmarked post";
  const title = titleBase.length > 86 ? titleBase.slice(0, 83).trim() + "…" : titleBase;
  const tags = Array.isArray(tweet.tags) ? tweet.tags : ["x-bookmarks"];
  const slug = `${date}-x-${slugify(title) || imported}`;

  const md = [
    "---",
    `title: ${JSON.stringify(title)}`,
    `date: ${date}`,
    `type: bookmark`,
    `source: twitter`,
    ...(url ? [`url: ${url}`] : []),
    `tags: [${tags.map(t => JSON.stringify(String(t).toLowerCase())).join(", ")}]`,
    `summary: ${JSON.stringify(text.replace(/\s+/g, " ").slice(0, 150))}`,
    "---",
    "",
    text,
    "",
    ...(url ? [`Saved from X: [${url}](${url})`, ""] : []),
  ].join("\n");

  writeFileSync(resolve(contentDir, `${slug}.md`), md, "utf8");
  imported += 1;
}

console.log(`Imported ${imported} Twitter bookmarks into content/bookmarks/.`);
execFileSync(process.execPath, [resolve(root, "scripts/build-bookmarks.mjs")], { stdio: "inherit" });
