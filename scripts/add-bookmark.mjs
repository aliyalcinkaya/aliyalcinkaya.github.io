#!/usr/bin/env node
/**
 * Quick CLI to save a bookmark or note into content/bookmarks/ and rebuild data/bookmarks.json.
 *
 * Usage:
 *   npm run bookmark -- https://example.com --title "Example" --source shared --tags "ai,tools" --note "Why I saved this."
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
let source = "shared";
let tags = [];
let summary = "";
let note = "";
let date = new Date().toISOString().slice(0, 10);

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--title" && args[i + 1]) title = args[++i];
  else if (arg === "--url" && args[i + 1]) url = args[++i];
  else if (arg === "--type" && args[i + 1]) type = args[++i];
  else if (arg === "--source" && args[i + 1]) source = args[++i];
  else if (arg === "--tags" && args[i + 1]) tags = args[++i].split(",").map(s => s.trim()).filter(Boolean);
  else if (arg === "--summary" && args[i + 1]) summary = args[++i];
  else if (arg === "--note" && args[i + 1]) note = args[++i];
  else if (arg === "--date" && args[i + 1]) date = args[++i];
  else if (!arg.startsWith("--") && !url && /^https?:\/\//i.test(arg)) url = arg;
  else if (!arg.startsWith("--") && !title) title = arg;
}

if (!title && !url) {
  console.error('Usage: npm run bookmark -- <url> --title "Title" --source "twitter|shared|kayayalc.in" --tags "tag1,tag2" --note "Why I saved this"');
  process.exit(1);
}

if (!title && url) {
  try {
    const parsed = new URL(url);
    title = parsed.hostname.replace(/^www\./, "") + (parsed.pathname !== "/" ? parsed.pathname : "");
  } catch {
    title = url;
  }
}

const finalType = (type || (url ? "bookmark" : "note")).toLowerCase();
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
  `source: ${source.toLowerCase()}`,
  ...(url ? [`url: ${url}`] : []),
  `tags: [${tags.map(t => JSON.stringify(t.toLowerCase())).join(", ")}]`,
  ...(summary ? [`summary: ${JSON.stringify(summary)}`] : []),
  "---",
  "",
  note || (url ? `Saved from [${url}](${url}).` : ""),
  "",
].join("\n");

mkdirSync(contentDir, { recursive: true });
writeFileSync(filePath, frontmatter, "utf8");
console.log(`Created ${filePath}`);

execFileSync(process.execPath, [resolve(root, "scripts/build-bookmarks.mjs")], { stdio: "inherit" });
