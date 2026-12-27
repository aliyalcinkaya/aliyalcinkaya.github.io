#!/usr/bin/env node
/**
 * Completely self-hosts all legacy kayayalc.in Tumblr posts + media locally:
 * - Downloads every surviving photo / GIF / video into assets/archive/
 * - Strips all links to tumblr.com and kayayalc.in (zero Tumblr dependency)
 * - Records legacyPaths (/post/<id>, /post/<id>/<slug>) for 1-to-1 301 redirects
 * - Writes data/legacy-redirects.json for Cloudflare `_redirects`
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = resolve(root, "content/bookmarks");
const archiveDir = resolve(root, "assets/archive");
const legacyRedirectsPath = resolve(root, "data/legacy-redirects.json");

function decodeEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&hellip;/g, "…")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function isTumblrOrSelfUrl(url) {
  if (!url) return false;
  return /(?:^https?:\/\/)?(?:[^/]*\.)?(?:tumblr\.com|t\.umblr\.com|kayayalc\.in)(?:\/|$)/i.test(url.trim());
}

function stripHtml(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>\s*(?:<p[^>]*>)?\s*/gi, "- ")
      .replace(/<\/p>\s*<\/li>/gi, "\n")
      .replace(/<\/li>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
        const cleanText = text.replace(/<[^>]+>/g, "").trim();
        if (isTumblrOrSelfUrl(href)) return cleanText || "";
        return cleanText ? `[${cleanText}](${href})` : href;
      })
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\r/g, "")
    .replace(/\bvia\s+https?:\/\/\S*tumblr\.com\S*/gi, "")
    .replace(/https?:\/\/\S*(?:tumblr\.com|t\.umblr\.com|kayayalc\.in)\S*/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tagContent(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeEntities(m[1]) : "";
}

function allTagContents(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  const out = [];
  let m;
  while ((m = re.exec(xml))) out.push(decodeEntities(m[1]).trim());
  return out;
}

function extractFirstExternalUrl(raw) {
  const text = decodeEntities(raw || "");
  const ytEmbed = text.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/i);
  if (ytEmbed) return `https://www.youtube.com/watch?v=${ytEmbed[1]}`;
  const ytAttr = text.match(/youtube\.com\/attribution_link[^"'<\s]*v(?:=|%3D)([a-zA-Z0-9_-]+)/i);
  if (ytAttr) return `https://www.youtube.com/watch?v=${ytAttr[1]}`;
  const ytWatch = text.match(/youtube\.com\/watch\?[^"'<\s]*v=([a-zA-Z0-9_-]+)/i);
  if (ytWatch) return `https://www.youtube.com/watch?v=${ytWatch[1]}`;
  const vimeo = text.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo) return `https://vimeo.com/${vimeo[1]}`;
  const ted = text.match(/talk=([a-z0-9_]+)/i);
  if (ted) return `https://www.ted.com/talks/${ted[1]}`;
  const matches = [...text.matchAll(/https?:\/\/[^\s"'<>]+/gi)].map(m => m[0].replace(/[).,;]+$/, ""));
  const nonTumblr = matches.find(u => !isTumblrOrSelfUrl(u));
  return nonTumblr || "";
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
}

function yamlStr(val) {
  return JSON.stringify(String(val || "").replace(/\s+/g, " ").trim());
}

async function downloadFirstWorking(urls, baseOutNoExt) {
  for (const url of urls) {
    if (!url) continue;
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) continue;
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      let ext = extname(new URL(url).pathname).toLowerCase().replace(/[^a-z0-9.]/g, "");
      if (!ext || ext.length > 5) {
        if (ct.includes("gif")) ext = ".gif";
        else if (ct.includes("png")) ext = ".png";
        else if (ct.includes("webp")) ext = ".webp";
        else if (ct.includes("quicktime") || ct.includes("mp4")) ext = ".mov";
        else ext = ".jpg";
      }
      const outPath = `${baseOutNoExt}${ext}`;
      writeFileSync(outPath, buf);
      return outPath;
    } catch {
      // try next candidate size
    }
  }
  return null;
}

async function main() {
  const res = await fetch("https://kayayalc.in/api/read?num=50&start=0", {
    headers: { "User-Agent": "kayayalc-in-archive-import" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching kayayalc.in XML feed`);
  const xml = await res.text();

  const postMatches = [...xml.matchAll(/<post\s+([^>]+)>([\s\S]*?)<\/post>/gi)];
  mkdirSync(contentDir, { recursive: true });
  mkdirSync(archiveDir, { recursive: true });

  // Clean previous kayayalc.in markdown files so removed/renamed posts don't linger
  for (const f of readdirSync(contentDir)) {
    if (!f.endsWith(".md")) continue;
    if (/^201[1-4]-/.test(f)) {
      rmSync(resolve(contentDir, f), { force: true });
    }
  }

  const redirects = [];
  let imported = 0;
  let skipped = 0;
  let mediaSaved = 0;

  for (const [, attrStr, inner] of postMatches) {
    const id = attrStr.match(/id="([^"]+)"/)?.[1] || "";
    const typeRaw = (attrStr.match(/type="([^"]+)"/)?.[1] || "regular").toLowerCase();
    const dateGmt = attrStr.match(/date-gmt="([^"]+)"/)?.[1] || "";
    const date = dateGmt ? dateGmt.slice(0, 10) : "2011-01-01";
    const urlWithSlug = attrStr.match(/url-with-slug="([^"]+)"/)?.[1] || "";
    const rawSlugPath = urlWithSlug ? urlWithSlug.replace(/^https?:\/\/kayayalc\.in/i, "") : "";
    const legacyPaths = [...new Set([id ? `/post/${id}` : "", rawSlugPath].filter(Boolean))];
    const tagsRaw = allTagContents(inner, "tag").map(t => t.toLowerCase());

    let title = "";
    let body = "";
    let externalUrl = "";
    let localImage = null;
    let localVideo = null;
    let mappedType = "note";

    if (typeRaw === "quote") {
      mappedType = "quote";
      const quoteText = stripHtml(tagContent(inner, "quote-text"));
      const quoteSourceRaw = tagContent(inner, "quote-source");
      const quoteSource = stripHtml(quoteSourceRaw);
      externalUrl = extractFirstExternalUrl(quoteSourceRaw);
      const cleanQuote = quoteText.replace(/^["“]+|["”]+$/g, "").trim();
      title = cleanQuote.length > 84 ? cleanQuote.slice(0, 81).trim() + "…" : cleanQuote;
      body = `> ${cleanQuote}\n\n${quoteSource ? `— ${quoteSource}` : ""}`.trim();
    } else if (typeRaw === "regular") {
      mappedType = "note";
      title = stripHtml(tagContent(inner, "regular-title"));
      const regBodyRaw = tagContent(inner, "regular-body");
      body = stripHtml(regBodyRaw);
      externalUrl = extractFirstExternalUrl(regBodyRaw);
      if (!title) {
        const firstLine = body.split("\n")[0] || "";
        title = firstLine.length > 84 ? firstLine.slice(0, 81).trim() + "…" : firstLine;
      }
    } else if (typeRaw === "video") {
      mappedType = "video";
      const captionRaw = tagContent(inner, "video-caption");
      const sourceRaw = tagContent(inner, "video-source");
      const playerRaw = tagContent(inner, "video-player");
      const caption = stripHtml(captionRaw);
      externalUrl =
        extractFirstExternalUrl(sourceRaw) ||
        extractFirstExternalUrl(playerRaw) ||
        extractFirstExternalUrl(captionRaw);

      // Check for Tumblr-native hosted video (e.g. Party)
      const posterMatch = playerRaw.match(/poster=['"](https?:\/\/[^'"]+)['"]/i);
      const videoSrcMatch = playerRaw.match(/<source\s+src=["'](https?:\/\/[^"']+)["']/i);
      const cleanCaptionLine = caption
        .split("\n")[0]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim();

      if (cleanCaptionLine && !/^https?:\/\/?$/i.test(cleanCaptionLine)) {
        title = cleanCaptionLine.length > 84 ? cleanCaptionLine.slice(0, 81).trim() + "…" : cleanCaptionLine;
      } else if (externalUrl.includes("1kaAVbf-I7w")) {
        title = "Zappos and Downtown Project — Tony Hsieh";
      } else if (externalUrl.includes("nigel_marsh")) {
        title = "Nigel Marsh: How to make work-life balance work (TEDxSydney)";
      } else if (externalUrl) {
        title = `Saved video (${new URL(externalUrl).hostname.replace(/^www\./, "")})`;
      } else {
        for (const lp of legacyPaths) redirects.push({ from: lp, to: "/feed" });
        skipped += 1;
        continue;
      }

      const tempSlug = `${date}-${slugify(title) || id}`;

      if (posterMatch?.[1]) {
        const savedPoster = await downloadFirstWorking([posterMatch[1]], resolve(archiveDir, `${tempSlug}-poster`));
        if (savedPoster) {
          localImage = `assets/archive/${savedPoster.split("/").pop()}`;
          mediaSaved += 1;
        }
      }
      if (videoSrcMatch?.[1]) {
        const savedRawVid = await downloadFirstWorking([videoSrcMatch[1]], resolve(archiveDir, `${tempSlug}-raw`));
        if (savedRawVid) {
          const mp4Out = resolve(archiveDir, `${tempSlug}.mp4`);
          try {
            execFileSync(
              "ffmpeg",
              [
                "-y",
                "-i",
                savedRawVid,
                "-c:v",
                "libx264",
                "-crf",
                "24",
                "-preset",
                "fast",
                "-movflags",
                "+faststart",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                mp4Out,
              ],
              { stdio: "ignore" }
            );
            rmSync(savedRawVid, { force: true });
            localVideo = `assets/archive/${tempSlug}.mp4`;
            mediaSaved += 1;
          } catch {
            rmSync(savedRawVid, { force: true });
          }
        }
      }

      body = [caption && caption !== "http://" ? caption : ""].filter(Boolean).join("\n\n") || title;
    } else if (typeRaw === "link") {
      mappedType = "bookmark";
      title = stripHtml(tagContent(inner, "link-text"));
      externalUrl = tagContent(inner, "link-url").trim();
      if (isTumblrOrSelfUrl(externalUrl)) externalUrl = "";
      const desc = stripHtml(tagContent(inner, "link-description"));
      body = [desc, externalUrl ? `[${externalUrl}](${externalUrl})` : ""].filter(Boolean).join("\n\n");
    } else if (typeRaw === "photo") {
      const captionRaw = tagContent(inner, "photo-caption");
      const linkUrl = tagContent(inner, "photo-link-url").trim();
      const caption = stripHtml(captionRaw);
      const photoUrls = [...new Set(allTagContents(inner, "photo-url"))];
      if (/wordboner|orgasms/i.test(caption) || (!caption && !photoUrls.length)) {
        for (const lp of legacyPaths) redirects.push({ from: lp, to: "/feed" });
        skipped += 1;
        continue;
      }
      mappedType = "photo";
      const flatCaption = caption
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\bvia\s+https?:\/\/\S+/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      title = flatCaption
        ? flatCaption.length > 84
          ? flatCaption.slice(0, 81).trim() + "…"
          : flatCaption
        : `Photo · ${date}`;

      const tempSlug = `${date}-${slugify(title) || id}`;
      const savedImg = await downloadFirstWorking(photoUrls, resolve(archiveDir, tempSlug));
      if (!savedImg) {
        // Dead Tumblr image (e.g. 404 mrdiv: WORM) — redirect legacy URL to /feed instead of publishing a broken photo card
        console.log(`Skipping dead photo post (${tempSlug}) — all Tumblr media sizes 404`);
        for (const lp of legacyPaths) redirects.push({ from: lp, to: "/feed" });
        skipped += 1;
        continue;
      }
      localImage = `assets/archive/${savedImg.split("/").pop()}`;
      mediaSaved += 1;

      const candidateUrl = !isTumblrOrSelfUrl(linkUrl) ? linkUrl : extractFirstExternalUrl(captionRaw);
      externalUrl = isTumblrOrSelfUrl(candidateUrl) ? "" : candidateUrl;
      body = caption || title;
    } else {
      for (const lp of legacyPaths) redirects.push({ from: lp, to: "/feed" });
      skipped += 1;
      continue;
    }

    if (!title || !body) {
      for (const lp of legacyPaths) redirects.push({ from: lp, to: "/feed" });
      skipped += 1;
      continue;
    }

    if (isTumblrOrSelfUrl(externalUrl)) externalUrl = "";

    const tags = [...new Set([...tagsRaw, mappedType === "bookmark" ? "archive" : mappedType])];
    const slug = `${date}-${slugify(title) || id}`;
    const filename = `${slug}.md`;

    for (const lp of legacyPaths) {
      redirects.push({ from: lp, to: `/post/${slug}` });
    }

    const summary = body
      .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
      .replace(/^>\s*/gm, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^Watch:\s*\S+/gim, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 150);

    const md = [
      "---",
      `title: ${yamlStr(title)}`,
      `date: ${date}`,
      `type: ${mappedType}`,
      `source: kayayalc.in`,
      ...(externalUrl ? [`url: ${externalUrl}`] : []),
      ...(localImage ? [`image: ${yamlStr(localImage)}`] : []),
      ...(localVideo ? [`videoSrc: ${yamlStr(localVideo)}`] : []),
      `legacyPaths: [${legacyPaths.map(p => yamlStr(p)).join(", ")}]`,
      `tags: [${tags.map(t => yamlStr(t)).join(", ")}]`,
      `summary: ${yamlStr(summary)}`,
      "---",
      "",
      body,
      "",
    ].join("\n");

    writeFileSync(resolve(contentDir, filename), md, "utf8");
    imported += 1;
  }

  // Deduplicate redirects cleanly
  const seen = new Set();
  const uniqueRedirects = [];
  for (const r of redirects) {
    const key = r.from.replace(/\/+$/, "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniqueRedirects.push({ from: key, to: r.to });
  }
  writeFileSync(legacyRedirectsPath, JSON.stringify({ generatedAt: new Date().toISOString(), redirects: uniqueRedirects }, null, 2) + "\n", "utf8");

  console.log(
    `Self-hosted ${imported} kayayalc.in posts (${mediaSaved} local media files saved to assets/archive/, ${skipped} skipped, ${uniqueRedirects.length} legacy 301 redirects recorded).`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
