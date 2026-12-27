#!/usr/bin/env node
/**
 * Compiles content/bookmarks/*.md (frontmatter + Markdown) into data/bookmarks.json.
 * Tracks `source` (kayayalc.in, twitter, shared) and `type` (bookmark, quote, video, note).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = resolve(root, "content/bookmarks");
const outPath = resolve(root, "data/bookmarks.json");

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(url) {
  const trimmed = String(url || "").trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("./") || trimmed.startsWith("#")) {
    return trimmed;
  }
  return "#";
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw.trim() };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if (!key) continue;
    if (val.startsWith("[") && val.endsWith("]")) {
      try {
        meta[key] = JSON.parse(val);
      } catch {
        meta[key] = val
          .slice(1, -1)
          .split(",")
          .map(s => s.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean);
      }
    } else if (val.startsWith('"') && val.endsWith('"')) {
      try {
        meta[key] = JSON.parse(val);
      } catch {
        meta[key] = val.slice(1, -1);
      }
    } else {
      meta[key] = val.replace(/^['"]|['"]$/g, "");
    }
  }
  return { meta, body: match[2].trim() };
}

function renderInline(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // images ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
    const src = escapeHtml(safeUrl(url));
    return `<img src="${src}" alt="${alt}" loading="lazy" style="max-width:100%;border-radius:8px;margin-top:8px;">`;
  });
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const href = escapeHtml(safeUrl(url));
    const ext = /^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a href="${href}"${ext}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return out;
}

function renderMarkdown(md) {
  const lines = md.split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      const cls = lang ? ` class="lang-${escapeHtml(lang)}"` : "";
      blocks.push(`<pre><code${cls}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = Math.min(4, heading[1].length + 1);
      blocks.push(`<h${level}>${renderInline(heading[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      blocks.push("<hr>");
      i += 1;
      continue;
    }
    if (line.trim().startsWith("> ")) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        qLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(`<blockquote><p>${renderInline(qLines.join(" "))}</p></blockquote>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith("> ") &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      pLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${renderInline(pLines.join(" "))}</p>`);
  }
  return blocks.join("\n");
}

const BROKEN_VIMEO_IDS = new Set(["19131740", "24715531", "26774102"]);
const BROKEN_YOUTUBE_IDS = new Set(["JOl4vwhwkW8", "R55e-uHQna0"]);

function detectVideoEmbed(url) {
  if (!url) return null;
  const yt =
    url.match(/(?:youtube\.com\/watch\?[^#\s]*v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/attribution_link[^#\s]*v(?:=|%3D))([a-zA-Z0-9_-]{11})/i);
  if (yt) {
    if (BROKEN_YOUTUBE_IDS.has(yt[1])) {
      return {
        provider: "youtube",
        youtubeId: null,
        posterUrl: null,
        embedUrl: null,
        watchUrl: `https://www.youtube.com/watch?v=${yt[1]}`,
      };
    }
    return {
      provider: "youtube",
      youtubeId: yt[1],
      posterUrl: `https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt[1]}`,
      watchUrl: `https://www.youtube.com/watch?v=${yt[1]}`,
    };
  }
  const vimeo = url.match(/(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo) {
    if (BROKEN_VIMEO_IDS.has(vimeo[1])) {
      return {
        provider: "vimeo",
        embedUrl: null,
        watchUrl: vimeo[1] === "19131740" ? null : `https://vimeo.com/${vimeo[1]}`,
      };
    }
    return {
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeo[1]}`,
      watchUrl: `https://vimeo.com/${vimeo[1]}`,
    };
  }
  const ted = url.match(/ted\.com\/talks\/([a-z0-9_]+)/i);
  if (ted) {
    return {
      provider: "ted",
      embedUrl: `https://embed.ted.com/talks/${ted[1]}`,
      watchUrl: `https://www.ted.com/talks/${ted[1]}`,
    };
  }
  return null;
}

function build() {
  mkdirSync(contentDir, { recursive: true });
  const files = readdirSync(contentDir).filter(f => f.endsWith(".md") && !f.startsWith("_"));

  const items = files.map(file => {
    const fullPath = resolve(contentDir, file);
    const raw = readFileSync(fullPath, "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const slug = basename(file, ".md");
    const words = body ? body.split(/\s+/).filter(Boolean).length : 0;
    const readMinutes = Math.max(1, Math.round(words / 220));
    const type = (meta.type || (meta.url ? "bookmark" : "note")).toLowerCase();
    const source = (meta.source || "shared").toLowerCase();
    const tags = Array.isArray(meta.tags)
      ? meta.tags.map(t => String(t).toLowerCase())
      : typeof meta.tags === "string"
        ? meta.tags.split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
        : [];

    let domain = "";
    if (meta.url) {
      try {
        domain = new URL(meta.url).hostname.replace(/^www\./, "");
      } catch {
        domain = "";
      }
    }

    const imageMatch = body.match(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/);
    let image = meta.image || imageMatch?.[1] || null;
    const video = detectVideoEmbed(meta.url || "");
    if (!image && meta.url && /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(meta.url)) {
      image = meta.url;
    }

    // Remove inline markdown image & bare "Watch: ..." lines from bodyHtml when media renders natively in card/post header
    const cleanBodyForCard = body
      .replace(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/g, "")
      .replace(/^Watch:\s*\[[^\]]+\]\([^)]+\)\s*$/gim, "")
      .replace(/\bWatch:\s*https?:\/\/\S+/gi, "")
      .replace(/^Link:\s*\[[^\]]+\]\([^)]+\)\s*$/gim, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const rawSummary =
      meta.summary ||
      cleanBodyForCard
        .replace(/```[\s\S]*?```/g, "")
        .replace(/[#>*_`]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 150);

    const plainExcerpt = rawSummary
      .replace(/\bWatch:\s*https?:\/\/\S+/gi, "")
      .replace(/\bLink:\s*https?:\/\/\S+/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    const finalUrl = video ? video.watchUrl : meta.url || null;
    if (!finalUrl) domain = "";

    return {
      slug,
      file: `content/bookmarks/${file}`,
      title: meta.title || slug,
      date: meta.date || "2026-12-27",
      year: String(meta.date || "2026").slice(0, 4),
      type,
      source,
      url: finalUrl,
      domain,
      tags,
      image,
      videoSrc: meta.videoSrc || null,
      audioSrc: meta.audioSrc || null,
      playSlug: meta.playSlug || null,
      youtubeId: video?.youtubeId || null,
      posterUrl: video?.posterUrl || null,
      embedUrl: video?.embedUrl || null,
      embedProvider: video?.provider || null,
      summary: plainExcerpt,
      words,
      readMinutes,
      html: renderMarkdown(cleanBodyForCard || body),
      fullHtml: renderMarkdown(body),
    };
  });

  items.sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));

  const tagCounts = {};
  const sourceCounts = {};
  const years = new Set();
  for (const item of items) {
    years.add(item.year);
    sourceCounts[item.source] = (sourceCounts[item.source] || 0) + 1;
    for (const tag of item.tags) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    stats: {
      total: items.length,
      sources: Object.keys(sourceCounts).length,
      years: years.size,
      tags: Object.keys(tagCounts).length,
      bySource: sourceCounts,
    },
    sources: Object.entries(sourceCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    tags: Object.entries(tagCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    items,
  };

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n", "utf8");
  console.log(`Built ${items.length} bookmarks across ${output.sources.length} sources -> ${outPath}`);
}

build();
