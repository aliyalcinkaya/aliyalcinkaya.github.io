#!/usr/bin/env node
/**
 * Exports the full Choose Your Own Adventure books in web-split mode
 * (HTML + on-demand WebP plates + on-demand MP3 narration + WOFF2 fonts)
 * using Codex's exact unmodified reader renderer from
 * /Users/ayk/Dev/experiments/choose-your-own-adventure/scripts/preview-reader.mjs,
 * adding only a native "Back to website" (← YK) icon link in the top bar.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cyoaRepo = "/Users/ayk/Dev/experiments/choose-your-own-adventure";
const cyoaLightDist = "/Users/ayk/Dev/experiments/choose-your-own-adventure-books/dist";
const protoDir = resolve(
  cyoaRepo,
  "src/app/dashboard/[organization]/adventures/[story]/play/prototype"
);
const outBase = resolve(root, "experiments/choose-your-own-adventure");

const { render } = await import(pathToFileURL(resolve(cyoaRepo, "scripts/preview-reader.mjs")).href);

const BACK_TO_SITE_STYLE = `
<style id="site-back-style">
.site-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 11px 0 9px;
  margin-right: 4px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(10, 14, 20, 0.72);
  color: #f5f3ec;
  text-decoration: none;
  font: 700 12px/1 system-ui, -apple-system, sans-serif;
  letter-spacing: 0.04em;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: auto;
  cursor: pointer;
  flex: none;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
}
.site-back-btn:hover,
.site-back-btn:focus-visible {
  background: #df4a16;
  border-color: #df4a16;
  color: #ffffff;
  outline: none;
}
.site-back-btn svg {
  width: 15px !important;
  height: 15px !important;
  fill: none !important;
  stroke: currentColor !important;
  stroke-width: 2.2 !important;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: none;
}
@media (max-width: 520px) {
  .site-back-btn {
    height: 32px;
    padding: 0 9px 0 7px;
    font-size: 11px;
  }
}
</style>`;

const BACK_TO_SITE_LINK = `<a class="site-back-btn" href="/feed" target="_top" title="Back to website" aria-label="Back to website"><svg viewBox="0 0 24 24" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg><span>YK</span></a>`;

const BACK_TO_SITE_SCRIPT = `
<script>
(() => {
  const btn = document.querySelector('.site-back-btn');
  if (!btn) return;
  btn.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (window.parent && window.parent !== window) {
      e.preventDefault();
      try {
        window.parent.postMessage({ type: 'close-book-modal' }, location.origin);
      } catch {
        window.top.location.href = '/feed';
      }
    }
  });
})();
</script>`;

function injectBackToSiteIcon(html) {
  if (html.includes("site-back-btn")) return html;
  let out = html;
  if (out.includes("</head>")) {
    out = out.replace("</head>", `${BACK_TO_SITE_STYLE}\n</head>`);
  }
  const chapterMatch = out.match(/<div class="chapter">/);
  if (!chapterMatch) {
    throw new Error("Could not find <div class=\"chapter\"> in book HTML");
  }
  out = out.replace('<div class="chapter">', `<div class="chapter">\n          ${BACK_TO_SITE_LINK}`);
  if (out.includes("</body>")) {
    out = out.replace("</body>", `${BACK_TO_SITE_SCRIPT}\n</body>`);
  }
  return out;
}

const FULL_BOOKS = [
  { id: "journey", folder: "journey", slug: "journey-under-the-sea" },
  { id: "hope", folder: "hope", slug: "a-new-hope" },
  { id: "teth", folder: "teth", slug: "tethan-battle-adventure" },
];

const sharedFontsDir = resolve(protoDir, "assets");
const fontFiles = readdirSync(sharedFontsDir).filter(f => f.endsWith(".woff2"));

for (const book of FULL_BOOKS) {
  const destDir = resolve(outBase, book.slug);
  const destAssets = resolve(destDir, "assets");
  const destNarration = resolve(destDir, "narration");

  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destAssets, { recursive: true });
  mkdirSync(destNarration, { recursive: true });

  // 1. Render unmodified Codex web-split HTML + Back-to-site icon
  const html = injectBackToSiteIcon(await render(book.id, false));
  writeFileSync(resolve(destDir, "index.html"), html, "utf8");

  // 2. Copy book WebP plates
  const srcAssets = resolve(protoDir, book.folder, "assets");
  let artCount = 0;
  for (const name of readdirSync(srcAssets)) {
    if (!name.endsWith(".webp")) continue;
    cpSync(resolve(srcAssets, name), resolve(destAssets, name));
    artCount += 1;
  }

  // 3. Copy shared WOFF2 fonts
  for (const font of fontFiles) {
    cpSync(resolve(sharedFontsDir, font), resolve(destAssets, font));
  }

  // 4. Copy passage MP3 narration files
  const srcNarration = resolve(protoDir, book.folder, "narration");
  let mp3Count = 0;
  for (const name of readdirSync(srcNarration)) {
    if (!name.endsWith(".mp3")) continue;
    cpSync(resolve(srcNarration, name), resolve(destNarration, name));
    mp3Count += 1;
  }

  console.log(
    `Exported ${book.slug}: index.html (${Math.round(Buffer.byteLength(html) / 1024)} KB), ${artCount} webp, ${fontFiles.length} woff2, ${mp3Count} mp3`
  );
}

// Sync unmodified Codex builds for The Light Below + inject Back-to-site icon
for (const file of ["the-light-below.html", "styles.html"]) {
  const src = resolve(cyoaLightDist, file);
  if (existsSync(src)) {
    const html = injectBackToSiteIcon(readFileSync(src, "utf8"));
    writeFileSync(resolve(outBase, file), html, "utf8");
    console.log(`Synced ${file} with Back-to-website icon`);
  }
}
