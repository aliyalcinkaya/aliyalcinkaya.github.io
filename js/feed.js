import { esc } from "./utils.js";

function sourceLabel(source) {
  switch ((source || "").toLowerCase()) {
    case "books": return "Books";
    case "apps": return "Apps";
    case "music": return "Music";
    case "experiments": return "Experiments";
    case "vendodata.com": return "Vendo Data";
    case "gam": return "GAM";
    case "kayayalc.in": return "kayayalc.in";
    case "twitter": return "X / Twitter";
    default: return "Shared";
  }
}

function sourceBadge(source) {
  const s = (source || "").toLowerCase();
  if (s === "books") return `<span class="badge badge-green">Books</span>`;
  if (s === "apps") return `<span class="badge badge-vermilion">App</span>`;
  if (s === "music") return `<span class="badge badge-vermilion">Music</span>`;
  if (s === "experiments") return `<span class="badge badge-teal">Experiment</span>`;
  if (s === "vendodata.com") return `<span class="badge badge-vermilion">Vendo Data</span>`;
  if (s === "gam") return `<span class="badge badge-green">GAM</span>`;
  if (s === "kayayalc.in") return `<span class="badge badge-amber">kayayalc.in</span>`;
  if (s === "twitter") return `<span class="badge badge-teal">X / Twitter</span>`;
  return `<span class="badge">Shared</span>`;
}

function toneBadgeClass(tone) {
  switch (tone) {
    case "green": return "badge-green";
    case "vermilion": return "badge-vermilion";
    case "teal": return "badge-teal";
    case "amber": return "badge-amber";
    case "red": return "badge-red";
    default: return "";
  }
}

function typeBadge(type, item) {
  if ((item?.kind === "experiment" || item?.kind === "app") && item.status) {
    return `<span class="badge ${toneBadgeClass(item.statusTone)}">${esc(item.status)}</span>`;
  }
  const t = (type || "post").toLowerCase();
  if (t === "audio") return `<span class="badge badge-vermilion">Audio</span>`;
  if (t === "visual") return `<span class="badge badge-teal">Visual</span>`;
  if (t === "book") return `<span class="badge badge-green">Book</span>`;
  return `<span class="badge">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span>`;
}

function rowVisualThumb(item) {
  if (item.kind === "music" && item.poster) {
    return `<img class="exp-row-thumb" src="${esc(item.poster)}" alt="" width="40" height="40" loading="lazy">`;
  }
  if (item.kind === "app" && item.icon) {
    const padStyle = item.fullBleed ? "" : ' style="object-fit:contain;padding:4px;background:#fff;"';
    return `<img class="exp-row-icon" src="${esc(item.icon)}" alt="" width="40" height="40"${padStyle} loading="lazy">`;
  }
  if (item.kind === "experiment" && item.icon) {
    return `<img class="exp-row-icon" src="${esc(item.icon)}" alt="" width="40" height="40" loading="lazy">`;
  }
  if (item.image) {
    return `<img class="exp-row-thumb" src="${esc(item.image)}" alt="" width="40" height="40" loading="lazy" data-img-fallback="glyph">`;
  }
  if (item.audioSrc) {
    return `<span class="exp-row-glyph is-video" aria-hidden="true">♪</span>`;
  }
  if (item.embedUrl || item.type === "video") {
    return `<span class="exp-row-glyph is-video" aria-hidden="true">▶</span>`;
  }
  if (item.type === "quote") {
    return `<span class="exp-row-glyph is-quote" aria-hidden="true">“</span>`;
  }
  if (item.source === "vendodata.com") {
    return `<img class="exp-row-thumb" src="assets/vendo-logo.png" alt="" width="40" height="40" style="object-fit:contain;padding:4px;background:#fff;" loading="lazy">`;
  }
  if (item.source === "gam") {
    return `<img class="exp-row-thumb" src="assets/gam-logo.png" alt="" width="40" height="40" style="object-fit:contain;padding:4px;background:#fff;" loading="lazy">`;
  }
  return `<span class="exp-row-glyph" aria-hidden="true">¶</span>`;
}

function getColumnCount() {
  const w = window.innerWidth;
  if (w > 1024) return 3;
  if (w > 720) return 2;
  return 1;
}

function estimateCardWeight(item) {
  if (item.embedUrl) return 340;
  if (item.kind === "music" || item.type === "audio") return 320;
  if (item.type === "visual" && item.image) return 310;
  if (item.image && item.kind === "experiment") return 340;
  if (item.image && item.kind === "app") return 320;
  if (item.image) return 300;
  if (item.kind === "app") return 185;
  if (item.type === "quote") return 180;
  return 155 + Math.min(70, Math.floor((item.summary || "").length / 3));
}

export function initFeed({ portfolioData, bookmarksData, experimentsData, player, openModal, navigate }) {
  // 1. Active Apps & Ventures (single source of truth: data/portfolio.json)
  const appItems = (portfolioData?.ventures || [])
    .filter(v => v.statusTone !== "dead" && v.slug)
    .map(v => {
      let domain = "";
      if (v.url) {
        try {
          domain = new URL(v.url).hostname.replace(/^www\./, "");
        } catch {
          domain = "";
        }
      }
      return {
        kind: "app",
        slug: `app-${v.slug}`,
        rawSlug: v.slug,
        title: v.name,
        date: v.date || "2026-12-26",
        source: "apps",
        type: "app",
        status: v.status,
        statusTone: v.statusTone,
        icon: v.icon || null,
        fullBleed: Boolean(v.fullBleed),
        image: v.image || null,
        url: v.url || null,
        domain,
        tags: v.tags || [],
        summary: v.description || "",
        html: `<p>${esc(v.description || "")}</p>`,
        embedUrl: null,
        audioSrc: null,
        playSlug: null,
      };
    });

  // 2. Published music tracks
  const musicItems = (player?.tracks || []).map(tr => ({
    kind: "music",
    slug: `music-${tr.id}`,
    trackId: tr.id,
    audioId: tr.id,
    title: tr.title,
    date: tr.date || "2026-11-26",
    source: "music",
    type: "track",
    sketch: tr.sketch || "WebGL",
    poster: tr.poster || "assets/spore/poster.jpg",
    image: tr.poster || null,
    src: tr.src,
    audioSrc: tr.src,
    url: tr.sunoUrl || null,
    domain: tr.sunoUrl ? "suno.com" : "",
    tags: tr.tags || ["original-music", "webgl"],
    summary: tr.summary || "Original electronic track with audio-reactive Three.js visuals.",
    html: `<p>${esc(tr.summary || "Original electronic track produced by Ali Yalcin Kaya, paired with audio-reactive Three.js visuals by Jaume Sanchez Elias.")}</p>`,
    embedUrl: null,
    playSlug: null,
  }));

  // 3. Playable Books & Experiments
  const expItems = (experimentsData?.items || []).map(ex => {
    const isBook = String(ex.demoPath || "").includes("choose-your-own-adventure");
    return {
      kind: "experiment",
      slug: `exp-${ex.slug}`,
      rawSlug: ex.slug,
      title: ex.title,
      date: ex.date || "2026-01-01",
      source: isBook ? "books" : "experiments",
      type: isBook ? "book" : "experiment",
      status: ex.status,
      statusTone: ex.statusTone,
      icon: ex.icon || null,
      image: ex.image || null,
      gallery: Array.isArray(ex.gallery) ? ex.gallery : null,
      altDemo: ex.altDemo || null,
      audioId: ex.audioSrc ? `clip-${ex.slug}` : null,
      audioSrc: ex.audioSrc || null,
      audioTitle: ex.audioTitle || ex.title,
      demoPath: ex.demoPath || null,
      playSlug: ex.demoPath ? ex.slug : null,
      url: ex.sourceUrl || null,
      domain: ex.sourceUrl ? "github.com" : "",
      tags: ex.stack || [],
      summary: ex.summary || "",
      html: `<p>${esc(ex.summary || "")}</p>`,
      embedUrl: null,
    };
  });

  // 4. Book visualisations, book audio narration, articles, videos, photos, quotes
  const postItems = (bookmarksData?.items || []).map(p => ({
    kind: "post",
    ...p,
    audioId: p.audioSrc ? `clip-${p.slug}` : null,
    audioTitle: p.title,
  }));

  const items = [...appItems, ...musicItems, ...expItems, ...postItems].sort(
    (a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug)
  );

  const countPill = document.querySelector("#feed-count-pill");
  const searchInput = document.querySelector("#feed-search");
  const typeTrigger = document.querySelector("#feed-type-trigger");
  const typeMenu = document.querySelector("#feed-type-menu");
  const sourceTrigger = document.querySelector("#feed-source-trigger");
  const sourceMenu = document.querySelector("#feed-source-menu");
  const viewBtns = document.querySelectorAll(".feed-view-btn[data-feed-view]");
  const cardsEl = document.querySelector("#feed-cards");
  const tableCardEl = document.querySelector("#feed-table-card");
  const tbodyEl = document.querySelector("#feed-tbody");

  const detailArticle = document.querySelector("#post-detail-article");
  const detailSourceLink = document.querySelector("#post-detail-source-link");
  const detailPager = document.querySelector("#post-detail-pager");

  let activeView = "cards";
  let activeSource = "all";
  let activeType = "all";
  let searchQuery = "";
  let currentDetailSlug = null;
  let lastRenderedCols = getColumnCount();

  const sourceOrder = ["all", "books", "apps", "music", "experiments", "gam", "vendodata.com", "kayayalc.in", "twitter", "shared"];
  const presentSources = new Set(items.map(i => i.source));
  const sourceList = sourceOrder.filter(s => s === "all" || presentSources.has(s));
  const typeOrder = ["all", "book", "audio", "visual", "track", "app", "experiment", "article", "video", "photo", "quote", "note", "bookmark"];
  const presentTypes = new Set(items.map(i => i.type));
  const typeList = typeOrder.filter(t => t === "all" || presentTypes.has(t));

  function itemHref(item) {
    if (!item) return "/feed";
    if (item.kind === "experiment" && item.demoPath) {
      return `/play/${encodeURIComponent(item.rawSlug || item.slug)}`;
    }
    return `/post/${encodeURIComponent(item.slug)}`;
  }

  function openItem(item) {
    if (!item) return;
    if (item.kind === "experiment" && item.demoPath) {
      navigate("play", item.rawSlug || item.slug);
      return;
    }
    navigate("post", item.slug);
  }

  function toggleItemAudio(item, trigger = "feed") {
    if (!item) return;
    if (item.kind === "music") {
      player?.toggleTrackById?.(item.trackId, trigger);
      return;
    }
    if (item.audioSrc && item.audioId) {
      player?.toggleAudioClip?.({
        id: item.audioId,
        title: item.audioTitle || item.title,
        src: item.audioSrc,
        image: item.image || item.poster || null,
        subtitle: item.source === "books" ? `Book Narration · ${item.title}` : "Audio · Ali Yalcin Kaya",
        trigger,
      });
    }
  }

  function openPlayableBySlug(slug) {
    let targetTitle = null;
    let targetUrl = null;
    let targetSlug = slug;

    const item = items.find(
      i => i.kind === "experiment" && i.demoPath && (i.rawSlug === slug || i.slug === slug)
    );
    if (item) {
      targetTitle = item.title;
      targetUrl = item.demoPath;
      targetSlug = item.rawSlug || item.slug;
    } else {
      const parent = items.find(i => i.kind === "experiment" && i.altDemo?.slug === slug);
      if (parent?.altDemo?.demoPath) {
        targetTitle = parent.altDemo.title || parent.title;
        targetUrl = parent.altDemo.demoPath;
        targetSlug = parent.altDemo.slug;
      }
    }

    if (!targetUrl) {
      navigate("feed", null, { replace: true });
      return null;
    }
    const isBook = String(targetUrl).includes("choose-your-own-adventure");
    // Pause background portfolio audio so interactive book narration/sound never overlaps
    if (isBook) player?.pause?.();
    openModal({
      title: targetTitle,
      url: targetUrl,
      slug: targetSlug,
      kind: isBook ? "book" : "experiment",
      fullscreen: true,
      onClose: () => {
        if (location.pathname.startsWith("/play/")) {
          navigate("feed", null, { scrollTop: false });
        }
      },
    });
    return { title: targetTitle, slug: targetSlug };
  }

  function syncFeedUrl() {
    if (!location.pathname.startsWith("/feed")) return;
    const params = new URLSearchParams();
    if (activeView === "table") params.set("view", "table");
    if (activeType !== "all") params.set("type", activeType);
    if (activeSource !== "all") params.set("source", activeSource);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    const qs = params.toString();
    const target = qs ? `/feed?${qs}` : "/feed";
    if (`${location.pathname}${location.search}` !== target) {
      history.replaceState(null, "", target);
    }
  }

  function closeDropdowns() {
    typeMenu.hidden = true;
    sourceMenu.hidden = true;
    typeTrigger.setAttribute("aria-expanded", "false");
    sourceTrigger.setAttribute("aria-expanded", "false");
  }

  function renderDropdown(trigger, menu, options, currentVal, groupName) {
    const activeOpt = options.find(o => o.value === currentVal) || options[0];
    trigger.querySelector(".feed-select-label").textContent = `${activeOpt.label} (${activeOpt.count})`;
    menu.innerHTML = options
      .map(
        o => `
        <li role="presentation">
          <button
            class="feed-dropdown-option"
            type="button"
            role="option"
            data-dropdown="${esc(groupName)}"
            data-value="${esc(o.value)}"
            aria-selected="${o.value === currentVal ? "true" : "false"}"
          >
            <span>${esc(o.label)}</span>
            <span class="opt-count">${o.count}</span>
          </button>
        </li>
      `
      )
      .join("");
  }

  function renderControls() {
    viewBtns.forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.feedView === activeView));
    });
    const typeOptions = typeList.map(t => ({
      value: t,
      label: t === "all" ? "All Content Types" : t.charAt(0).toUpperCase() + t.slice(1),
      count: t === "all" ? items.length : items.filter(i => i.type === t).length,
    }));
    const sourceOptions = sourceList.map(src => ({
      value: src,
      label: src === "all" ? "All Sources" : sourceLabel(src),
      count: src === "all" ? items.length : items.filter(i => i.source === src).length,
    }));
    renderDropdown(typeTrigger, typeMenu, typeOptions, activeType, "type");
    renderDropdown(sourceTrigger, sourceMenu, sourceOptions, activeSource, "source");
  }

  function getFiltered() {
    const q = searchQuery.trim().toLowerCase();
    return items.filter(item => {
      if (activeSource !== "all" && item.source !== activeSource) return false;
      if (activeType !== "all" && item.type !== activeType) return false;
      if (!q) return true;
      const hay = [item.title, item.summary, item.domain, item.source, item.type, ...(item.tags || [])].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  function isItemPlaying(item, audioState) {
    if (!audioState?.playing || !audioState.trackId) return false;
    return item.audioId && audioState.trackId === item.audioId;
  }

  function renderCardHtml(item, audioState) {
    const isMusic = item.kind === "music";
    const isAudioPost = item.kind === "post" && Boolean(item.audioSrc);
    const isAudioDeck = isMusic || isAudioPost;
    const isPlaying = isItemPlaying(item, audioState);
    const isBook = item.type === "book";
    const isQuote = item.type === "quote";
    const isApp = item.kind === "app";
    const isVisual = item.type === "visual";

    const cardClasses = [
      "feed-card",
      isAudioDeck ? "is-audio-card" : "",
      isQuote ? "is-quote-card" : "",
      isPlaying ? "is-playing-card" : "",
    ]
      .filter(Boolean)
      .join(" ");

    let mediaHtml = "";
    if (item.videoSrc) {
      mediaHtml = `
        <div class="feed-card-media feed-card-video" data-stop-card>
          <video class="feed-card-native-video" controls playsinline preload="none" ${item.image ? `poster="${esc(item.image)}"` : ""}>
            <source src="${esc(item.videoSrc)}" type="video/mp4">
          </video>
        </div>
      `;
    } else if (item.embedUrl) {
      const autoplayUrl =
        item.embedProvider === "youtube"
          ? item.embedUrl.includes("?")
            ? `${item.embedUrl}&autoplay=1`
            : `${item.embedUrl}?autoplay=1`
          : item.embedUrl;
      const providerLabel = (item.embedProvider || "Video").toUpperCase();
      mediaHtml = `
        <div class="feed-card-media feed-card-video-facade ${item.posterUrl ? "" : "is-typographic-facade"}" data-stop-card>
          ${item.posterUrl ? `<img src="${esc(item.posterUrl)}" alt="${esc(item.title)}" loading="lazy">` : `<div class="feed-facade-stage"><span class="feed-facade-provider mono">${esc(providerLabel)}</span></div>`}
          <span class="feed-card-corner-chip">${esc(providerLabel)}</span>
          <button
            class="feed-card-play-overlay"
            type="button"
            data-mount-embed="${esc(autoplayUrl)}"
            data-embed-title="${esc(item.title)}"
            aria-label="Play video: ${esc(item.title)}"
          >
            <span class="feed-play-disc">▶</span>
          </button>
        </div>
      `;
    } else if (isAudioDeck) {
      const coverSrc = item.poster || item.image || "assets/spore/poster.jpg";
      const chipText = isMusic ? (item.sketch || "WebGL") : "Narration";
      mediaHtml = `
        <div class="feed-card-media feed-card-audio-hero">
          <img src="${esc(coverSrc)}" alt="${esc(item.title)}" loading="lazy">
          <span class="feed-card-corner-chip">${esc(chipText)}</span>
          <span class="feed-card-playing-led" ${isPlaying ? "" : "hidden"}><span class="led-dot" aria-hidden="true"></span>Playing</span>
          <button
            class="feed-card-play-overlay"
            type="button"
            data-play-slug="${esc(item.slug)}"
            data-stop-card
            aria-label="${isPlaying ? "Pause" : "Play"} ${esc(item.title)}"
          >
            <span class="feed-play-disc">${isPlaying ? "❚❚" : "▶"}</span>
          </button>
        </div>
      `;
    } else if (item.image) {
      const cornerLabel = isBook ? "Playable Book" : isVisual ? "Book Visual" : isApp ? item.status : "";
      const galleryStrip =
        item.gallery?.length > 1
          ? `<div class="feed-card-gallery-strip" data-stop-card aria-label="Book visualisations">
              ${item.gallery
                .map(
                  (g, gi) => `
                  <button
                    class="feed-gallery-thumb ${gi === 0 ? "is-active" : ""}"
                    type="button"
                    data-gallery-src="${esc(g.src)}"
                    data-gallery-label="${esc(g.label)}"
                    title="${esc(g.label)}"
                    aria-label="Preview ${esc(g.label)}"
                    aria-pressed="${gi === 0 ? "true" : "false"}"
                  >
                    <img src="${esc(g.src)}" alt="${esc(g.label)}" loading="lazy">
                  </button>
                `
                )
                .join("")}
            </div>`
          : "";
      mediaHtml = `
        <div class="feed-card-media ${isApp ? "is-app-shot" : ""}">
          <img
            class="feed-card-hero-img"
            src="${esc(item.image)}"
            alt="${esc(item.title)}"
            loading="lazy"
            data-img-fallback="hide-media"
          >
          ${cornerLabel ? `<span class="feed-card-corner-chip">${esc(cornerLabel)}</span>` : ""}
        </div>
        ${galleryStrip}
      `;
    }

    // Header icon for apps / icon-based experiments without top screenshot
    let headIconHtml = "";
    if ((isApp || (item.kind === "experiment" && !item.image)) && item.icon) {
      const cls = isApp ? `feed-card-app-icon ${item.fullBleed ? "full-bleed" : ""}` : "feed-card-app-icon full-bleed";
      headIconHtml = `<img class="${cls}" src="${esc(item.icon)}" alt="" width="36" height="36" loading="lazy">`;
    }

    // Action buttons
    const actions = [];
    if (isMusic) {
      actions.push(
        `<button class="btn btn-primary" type="button" data-play-slug="${esc(item.slug)}" data-stop-card>${isPlaying ? "Pause ❚❚" : "Play ▶"}</button>`
      );
      actions.push(
        `<button class="btn feed-deck-btn" type="button" data-visual-track="${esc(item.trackId)}" data-stop-card>Visual ⤢</button>`
      );
    } else if (isAudioPost) {
      actions.push(
        `<button class="btn btn-primary" type="button" data-play-slug="${esc(item.slug)}" data-stop-card>${isPlaying ? "Pause ❚❚" : "Listen ▶"}</button>`
      );
      if (item.playSlug) {
        actions.push(
          `<a class="btn feed-deck-btn" href="/play/${encodeURIComponent(item.playSlug)}" data-play-exp="${esc(item.playSlug)}" data-stop-card>Play Book ⤢</a>`
        );
      }
    } else if (item.kind === "experiment" && item.demoPath) {
      actions.push(
        `<a class="btn btn-primary" href="${esc(itemHref(item))}" data-open-item="${esc(item.slug)}" data-stop-card>${isBook ? "Play Book ⤢" : "Open ⤢"}</a>`
      );
      if (item.audioSrc) {
        actions.push(
          `<button class="btn" type="button" data-play-slug="${esc(item.slug)}" data-stop-card>${isPlaying ? "Pause ❚❚" : "Listen ▶"}</button>`
        );
      }
      if (item.altDemo?.slug) {
        actions.push(
          `<a class="btn" href="/play/${encodeURIComponent(item.altDemo.slug)}" data-play-exp="${esc(item.altDemo.slug)}" data-stop-card>${esc(item.altDemo.label || "Alt ⤢")}</a>`
        );
      }
    } else if (item.playSlug) {
      actions.push(
        `<a class="btn" href="/play/${encodeURIComponent(item.playSlug)}" data-play-exp="${esc(item.playSlug)}" data-stop-card>Play Book ⤢</a>`
      );
    }

    if (item.url) {
      actions.push(
        `<a class="btn ${isAudioDeck ? "feed-deck-btn" : ""}" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" data-stop-card>${isApp ? "Visit ↗" : "↗"}</a>`
      );
    }

    const tags = (item.tags || []).slice(0, 3);
    const tagsHtml =
      tags.length && (isApp || isBook || item.kind === "experiment")
        ? `<div class="feed-card-tags">${tags.map(t => `<span class="feed-tag-chip">${esc(t)}</span>`).join("")}</div>`
        : "";

    const showSummary =
      item.summary &&
      item.summary.trim().toLowerCase() !== item.title.trim().toLowerCase();

    const cardUrl = itemHref(item);
    const bodyContent = isQuote
      ? `<blockquote class="feed-card-quote"><a class="feed-card-stretched-link" href="${esc(cardUrl)}" data-card-link="${esc(item.slug)}">${esc(item.title)}</a></blockquote>${showSummary ? `<p class="feed-card-summary">${esc(item.summary)}</p>` : ""}`
      : `
          <div class="feed-card-title-row">
            ${headIconHtml}
            <h3 class="feed-card-title"><a class="feed-card-stretched-link" href="${esc(cardUrl)}" data-card-link="${esc(item.slug)}">${esc(item.title)}</a></h3>
          </div>
          ${showSummary ? `<p class="feed-card-summary">${esc(item.summary)}</p>` : ""}
        `;

    return `
      <article class="${cardClasses}" data-card-slug="${esc(item.slug)}" data-audio-id="${esc(item.audioId || "")}">
        ${mediaHtml}
        <div class="feed-card-body">
          <div class="feed-card-meta">
            <span class="feed-card-badges">${sourceBadge(item.source)}${typeBadge(item.type, item)}</span>
            <span class="feed-card-date mono">${esc(item.date)}</span>
          </div>
          ${bodyContent}
          ${tagsHtml}
          ${actions.length ? `<div class="feed-card-actions">${actions.join("")}</div>` : ""}
        </div>
      </article>
    `;
  }

  function renderCards(filtered, audioState) {
    if (!filtered.length) {
      const emptyMsg =
        activeSource === "twitter"
          ? "No X / Twitter bookmarks imported yet."
          : activeSource === "shared"
            ? "No newly shared items yet."
            : "No items match this filter.";
      cardsEl.innerHTML = `<div class="card feed-empty-card">${esc(emptyMsg)}</div>`;
      return;
    }

    const colCount = getColumnCount();
    lastRenderedCols = colCount;
    const cols = Array.from({ length: colCount }, () => []);
    const heights = new Array(colCount).fill(0);

    // Balance columns while keeping newest cards strictly across the top row left-to-right
    filtered.forEach((item, idx) => {
      let targetCol = 0;
      if (idx < colCount) {
        targetCol = idx;
      } else {
        for (let c = 1; c < colCount; c++) {
          if (heights[c] < heights[targetCol]) targetCol = c;
        }
      }
      cols[targetCol].push(renderCardHtml(item, audioState));
      heights[targetCol] += estimateCardWeight(item);
    });

    cardsEl.innerHTML = cols
      .map(colItems => `<div class="feed-masonry-col">${colItems.join("")}</div>`)
      .join("");
  }

  function renderTable(filtered, audioState) {
    if (!filtered.length) {
      const emptyMsg =
        activeSource === "twitter"
          ? "No X / Twitter bookmarks imported yet."
          : activeSource === "shared"
            ? "No newly shared items yet."
            : "No items match this filter.";
      tbodyEl.innerHTML = `<tr><td colspan="5" style="padding:20px;color:var(--ink-dim);">${esc(emptyMsg)}</td></tr>`;
      return;
    }

    tbodyEl.innerHTML = filtered
      .map(item => {
        const isMusic = item.kind === "music";
        const isAudioPost = item.kind === "post" && Boolean(item.audioSrc);
        const isExp = item.kind === "experiment";
        const isPlayingThis = isItemPlaying(item, audioState);

        let primaryBtn = `<a class="btn" href="${esc(itemHref(item))}" data-open-item="${esc(item.slug)}">Read</a>`;
        if (isMusic) {
          primaryBtn = `<button class="btn btn-primary" type="button" data-play-slug="${esc(item.slug)}" data-stop-row>${isPlayingThis ? "Pause ❚❚" : "Play ▶"}</button>`;
        } else if (isAudioPost) {
          primaryBtn = `<button class="btn btn-primary" type="button" data-play-slug="${esc(item.slug)}" data-stop-row>${isPlayingThis ? "Pause ❚❚" : "Listen ▶"}</button>`;
        } else if (isExp && item.demoPath) {
          primaryBtn = `<a class="btn btn-primary" href="${esc(itemHref(item))}" data-open-item="${esc(item.slug)}">Open ⤢</a>`;
        } else if (item.playSlug) {
          primaryBtn = `<a class="btn" href="/play/${encodeURIComponent(item.playSlug)}" data-play-exp="${esc(item.playSlug)}" data-stop-row>Play ⤢</a>`;
        }

        const extBtn = item.url
          ? `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" data-stop-row>↗</a>`
          : "";

        return `
          <tr class="is-clickable ${isPlayingThis ? "is-playing-row" : ""}" tabindex="0" role="button" data-row-slug="${esc(item.slug)}" data-audio-id="${esc(item.audioId || "")}">
            <td>
              <div class="exp-row-main">
                ${rowVisualThumb(item)}
                <div style="min-width:0;">
                  <div class="exp-row-title">${esc(item.title)}</div>
                  <div class="exp-row-summary">${esc(item.summary)}</div>
                </div>
              </div>
            </td>
            <td class="col-source">${sourceBadge(item.source)}</td>
            <td class="col-type">${typeBadge(item.type, item)}</td>
            <td class="col-date">${esc(item.date)}</td>
            <td class="col-action"><div class="exp-row-actions">${primaryBtn}${extBtn}</div></td>
          </tr>
        `;
      })
      .join("");
  }

  function renderFeed() {
    const filtered = getFiltered();
    const audioState = player?.getState?.() || { trackId: null, playing: false };
    countPill.textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;

    const showCards = activeView === "cards";
    cardsEl.hidden = !showCards;
    tableCardEl.hidden = showCards;

    if (showCards) {
      renderCards(filtered, audioState);
    } else {
      renderTable(filtered, audioState);
    }
  }

  // In-place audio play/pause sync so embedded iframes in Cards never reload on playback change
  function syncAudioIndicators() {
    const audioState = player?.getState?.() || { trackId: null, playing: false };

    cardsEl.querySelectorAll(".feed-card[data-card-slug]").forEach(card => {
      const audioId = card.dataset.audioId;
      if (!audioId) return;
      const slug = card.dataset.cardSlug;
      const item = items.find(i => i.slug === slug);
      if (!item) return;
      const playing = isItemPlaying(item, audioState);
      card.classList.toggle("is-playing-card", playing);
      const led = card.querySelector(".feed-card-playing-led");
      if (led) led.hidden = !playing;
      const disc = card.querySelector(".feed-play-disc");
      if (disc) disc.textContent = playing ? "❚❚" : "▶";
      const actionBtn = card.querySelector(".feed-card-actions [data-play-slug]");
      if (actionBtn) {
        const idleLabel = item.kind === "music" ? "Play ▶" : "Listen ▶";
        actionBtn.textContent = playing ? "Pause ❚❚" : idleLabel;
      }
    });

    tbodyEl.querySelectorAll("tr[data-row-slug]").forEach(row => {
      const audioId = row.dataset.audioId;
      if (!audioId) return;
      const slug = row.dataset.rowSlug;
      const item = items.find(i => i.slug === slug);
      if (!item) return;
      const playing = isItemPlaying(item, audioState);
      row.classList.toggle("is-playing-row", playing);
      const btn = row.querySelector("[data-play-slug]");
      if (btn) {
        const idleLabel = item.kind === "music" ? "Play ▶" : "Listen ▶";
        btn.textContent = playing ? "Pause ❚❚" : idleLabel;
      }
    });

    if (currentDetailSlug) {
      const detailItem = items.find(i => i.slug === currentDetailSlug);
      const playDetailBtn = detailArticle.querySelector("#detail-play-audio");
      if (detailItem && playDetailBtn) {
        const active = isItemPlaying(detailItem, audioState);
        const idleLabel = detailItem.kind === "music" ? "Play Track ▶" : "Listen to Narration ▶";
        const activeLabel = detailItem.kind === "music" ? "Pause Track ❚❚" : "Pause Narration ❚❚";
        playDetailBtn.textContent = active ? activeLabel : idleLabel;
      }
    }
  }

  function renderPostDetail(slug) {
    currentDetailSlug = slug;
    const idx = items.findIndex(i => i.slug === slug);
    const item = idx >= 0 ? items[idx] : null;
    if (!item) {
      detailSourceLink.hidden = true;
      detailArticle.innerHTML = `
        <header class="post-detail-head">
          <h1 class="post-detail-title">Post not found</h1>
          <div class="post-detail-meta">
            <span class="badge">404</span>
            <span class="mono">/post/${esc(slug || "")}</span>
          </div>
        </header>
        <div class="post-detail-body">
          <div class="bm-prose">
            <p>This entry doesn&rsquo;t exist or may have moved. Browse all books, apps, music, and archive posts in the Feed.</p>
          </div>
          <div style="margin-top:16px;">
            <a class="btn btn-primary" href="/feed" data-nav="feed">← Browse Feed</a>
          </div>
        </div>
      `;
      detailPager.innerHTML = "";
      return { notFound: true };
    }

    const audioState = player?.getState?.() || { trackId: null, playing: false };
    const isPlayingThis = isItemPlaying(item, audioState);

    if (item.url) {
      detailSourceLink.href = item.url;
      detailSourceLink.textContent = item.kind === "app" ? "Visit app ↗" : "Open original ↗";
      detailSourceLink.hidden = false;
    } else {
      detailSourceLink.hidden = true;
    }

    let mediaHtml = "";
    if (item.videoSrc) {
      mediaHtml = `
        <div class="post-detail-media">
          <video class="post-detail-native-video" controls playsinline preload="metadata" ${item.image ? `poster="${esc(item.image)}"` : ""}>
            <source src="${esc(item.videoSrc)}" type="video/mp4">
          </video>
        </div>
      `;
    } else if (item.embedUrl) {
      mediaHtml = `
        <div class="post-detail-media">
          <div class="post-media-embed">
            <iframe
              src="${esc(item.embedUrl)}"
              title="${esc(item.title)}"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          </div>
        </div>
      `;
    } else if (item.image) {
      mediaHtml = `
        <div class="post-detail-media">
          <img src="${esc(item.image)}" alt="${esc(item.title)}" data-img-fallback="hide-parent">
        </div>
      `;
    }

    const tagsHtml = (item.tags || [])
      .map(t => `<span class="badge">${item.kind === "experiment" || item.kind === "app" ? esc(t) : `#${esc(t)}`}</span>`)
      .join("");

    const actionButtons = [];
    if (item.kind === "music") {
      actionButtons.push(
        `<button class="btn btn-primary" type="button" id="detail-play-audio">${isPlayingThis ? "Pause Track ❚❚" : "Play Track ▶"}</button>`
      );
      actionButtons.push(
        `<button class="btn" type="button" id="detail-open-visual">Open Visual Full Screen ⤢</button>`
      );
    } else {
      if (item.audioSrc) {
        actionButtons.push(
          `<button class="btn btn-primary" type="button" id="detail-play-audio">${isPlayingThis ? "Pause Narration ❚❚" : "Listen to Narration ▶"}</button>`
        );
      }
      if (item.playSlug) {
        const btnCls = item.audioSrc ? "btn" : "btn btn-primary";
        const label = item.source === "books" ? "Play Book Full Screen ⤢" : "Open Experiment Full Screen ⤢";
        actionButtons.push(`<button class="${btnCls}" type="button" id="detail-launch-exp">${label}</button>`);
      }
      if (item.altDemo?.slug) {
        actionButtons.push(
          `<button class="btn" type="button" id="detail-launch-alt">${esc(item.altDemo.label || "3 Styles ⤢")}</button>`
        );
      }
    }

    const galleryGridHtml =
      item.gallery?.length > 1
        ? `<div class="post-detail-gallery">
            ${item.gallery
              .map(
                g => `<figure class="post-detail-plate"><img src="${esc(g.src)}" alt="${esc(g.label)}" loading="lazy"><figcaption class="mono">${esc(g.label)}</figcaption></figure>`
              )
              .join("")}
          </div>`
        : "";

    const actionBarHtml = actionButtons.length
      ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;">${actionButtons.join("")}</div>`
      : "";

    const appHeaderIcon =
      item.kind === "app" && item.icon
        ? `<img class="venture-icon ${item.fullBleed ? "full-bleed" : ""}" src="${esc(item.icon)}" alt="" width="44" height="44" style="margin-bottom:12px;">`
        : "";

    detailArticle.innerHTML = `
      <header class="post-detail-head">
        ${appHeaderIcon}
        <h1 class="post-detail-title">${esc(item.title)}</h1>
        <div class="post-detail-meta">
          ${sourceBadge(item.source)}
          ${typeBadge(item.type, item)}
          <span>${esc(item.date)}</span>
          ${item.domain ? `<span>· ${esc(item.domain)}</span>` : ""}
        </div>
      </header>
      ${mediaHtml}
      <div class="post-detail-body">
        ${actionBarHtml}
        ${tagsHtml ? `<div class="pill-group" style="margin-bottom:18px;">${tagsHtml}</div>` : ""}
        <div class="bm-prose">${item.html || `<p>${esc(item.summary)}</p>`}</div>
        ${galleryGridHtml}
      </div>
    `;

    const playDetailBtn = detailArticle.querySelector("#detail-play-audio");
    if (playDetailBtn) {
      playDetailBtn.addEventListener("click", () => toggleItemAudio(item, "post_detail"));
    }
    const visualDetailBtn = detailArticle.querySelector("#detail-open-visual");
    if (visualDetailBtn) {
      visualDetailBtn.addEventListener("click", () => player?.openTrackVisualById?.(item.trackId));
    }
    const launchEl = detailArticle.querySelector("#detail-launch-exp");
    if (launchEl && item.playSlug) {
      launchEl.addEventListener("click", () => {
        navigate("play", item.playSlug);
      });
    }
    const launchAltEl = detailArticle.querySelector("#detail-launch-alt");
    if (launchAltEl && item.altDemo?.slug) {
      launchAltEl.addEventListener("click", () => {
        navigate("play", item.altDemo.slug);
      });
    }

    const prev = idx > 0 ? items[idx - 1] : null;
    const next = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;
    detailPager.innerHTML = `
      ${
        prev
          ? `<a class="pager-btn" href="${esc(itemHref(prev))}" data-pager-slug="${esc(prev.slug)}"><span class="pager-dir">← Newer</span><span class="pager-title">${esc(prev.title)}</span></a>`
          : `<div></div>`
      }
      ${
        next
          ? `<a class="pager-btn next" href="${esc(itemHref(next))}" data-pager-slug="${esc(next.slug)}"><span class="pager-dir">Older →</span><span class="pager-title">${esc(next.title)}</span></a>`
          : `<div></div>`
      }
    `;
    return item;
  }

  function toggleDropdown(trigger, menu) {
    const willOpen = menu.hidden;
    closeDropdowns();
    if (willOpen) {
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }
  }

  viewBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      const nextView = btn.dataset.feedView;
      if (nextView === activeView) return;
      activeView = nextView;
      syncFeedUrl();
      renderControls();
      renderFeed();
    });
  });

  typeTrigger.addEventListener("click", e => {
    e.stopPropagation();
    toggleDropdown(typeTrigger, typeMenu);
  });

  sourceTrigger.addEventListener("click", e => {
    e.stopPropagation();
    toggleDropdown(sourceTrigger, sourceMenu);
  });

  document.addEventListener("click", e => {
    const opt = e.target.closest(".feed-dropdown-option[data-dropdown]");
    if (opt) {
      if (opt.dataset.dropdown === "type") activeType = opt.dataset.value;
      else if (opt.dataset.dropdown === "source") activeSource = opt.dataset.value;
      closeDropdowns();
      syncFeedUrl();
      renderControls();
      renderFeed();
      return;
    }
    if (!e.target.closest(".feed-dropdown")) closeDropdowns();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDropdowns();
  });

  let searchDebounceTimer;
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      syncFeedUrl();
      renderFeed();
    }, 150);
  });

  // Delegated broken-image fallbacks (no inline onerror= handlers)
  document.addEventListener(
    "error",
    e => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      const mode = img.dataset.imgFallback;
      if (!mode) return;
      if (mode === "glyph") {
        const span = document.createElement("span");
        span.className = "exp-row-glyph";
        span.setAttribute("aria-hidden", "true");
        span.textContent = "IMG";
        img.replaceWith(span);
      } else if (mode === "hide-media") {
        const media = img.closest(".feed-card-media");
        if (media) media.hidden = true;
      } else if (mode === "hide-parent") {
        if (img.parentElement) img.parentElement.hidden = true;
      }
    },
    true
  );

  cardsEl.addEventListener("click", e => {
    const mountEmbedBtn = e.target.closest("[data-mount-embed]");
    if (mountEmbedBtn) {
      e.stopPropagation();
      const wrap = mountEmbedBtn.closest(".feed-card-video-facade");
      if (wrap) {
        const src = mountEmbedBtn.dataset.mountEmbed;
        const title = mountEmbedBtn.dataset.embedTitle || "Video";
        wrap.classList.remove("feed-card-video-facade");
        wrap.classList.add("feed-card-video");
        wrap.innerHTML = `<div class="post-media-embed"><iframe src="${esc(src)}" title="${esc(title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
      }
      return;
    }
    const thumbBtn = e.target.closest(".feed-gallery-thumb[data-gallery-src]");
    if (thumbBtn) {
      e.stopPropagation();
      const card = thumbBtn.closest(".feed-card");
      const hero = card?.querySelector(".feed-card-hero-img");
      const chip = card?.querySelector(".feed-card-corner-chip");
      if (hero) hero.src = thumbBtn.dataset.gallerySrc;
      if (chip && thumbBtn.dataset.galleryLabel) chip.textContent = thumbBtn.dataset.galleryLabel;
      card?.querySelectorAll(".feed-gallery-thumb").forEach(b => {
        const active = b === thumbBtn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      return;
    }
    const playBtn = e.target.closest("[data-play-slug]");
    if (playBtn) {
      e.stopPropagation();
      toggleItemAudio(items.find(i => i.slug === playBtn.dataset.playSlug), "feed_card");
      return;
    }
    const visBtn = e.target.closest("[data-visual-track]");
    if (visBtn) {
      e.stopPropagation();
      player?.openTrackVisualById?.(visBtn.dataset.visualTrack);
      return;
    }
    const playExpLink = e.target.closest("[data-play-exp]");
    if (playExpLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      navigate("play", playExpLink.dataset.playExp);
      return;
    }
    const openLink = e.target.closest("[data-open-item]");
    if (openLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      openItem(items.find(i => i.slug === openLink.dataset.openItem));
      return;
    }
    const cardLink = e.target.closest("[data-card-link]");
    if (cardLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openItem(items.find(i => i.slug === cardLink.dataset.cardLink));
      return;
    }
    if (e.target.closest("[data-stop-card]") || e.target.closest("a")) return;
    const card = e.target.closest(".feed-card[data-card-slug]");
    if (card) {
      openItem(items.find(i => i.slug === card.dataset.cardSlug));
    }
  });

  tbodyEl.addEventListener("click", e => {
    const playBtn = e.target.closest("[data-play-slug]");
    if (playBtn) {
      toggleItemAudio(items.find(i => i.slug === playBtn.dataset.playSlug), "feed_table");
      return;
    }
    const playExpLink = e.target.closest("[data-play-exp]");
    if (playExpLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      navigate("play", playExpLink.dataset.playExp);
      return;
    }
    if (e.target.closest("[data-stop-row]")) return;
    const openLink = e.target.closest("[data-open-item]");
    if (openLink) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openItem(items.find(i => i.slug === openLink.dataset.openItem));
      return;
    }
    if (e.target.closest("a")) return;
    const row = e.target.closest("tr[data-row-slug]");
    if (row) {
      openItem(items.find(i => i.slug === row.dataset.rowSlug));
    }
  });

  tbodyEl.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const row = e.target.closest("tr[data-row-slug]");
    if (!row) return;
    e.preventDefault();
    openItem(items.find(i => i.slug === row.dataset.rowSlug));
  });

  detailPager.addEventListener("click", e => {
    const btn = e.target.closest("[data-pager-slug]");
    if (!btn) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const target = items.find(i => i.slug === btn.dataset.pagerSlug);
    openItem(target);
  });

  // Re-distribute Masonry columns only when responsive column count crosses a breakpoint
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (activeView === "cards" && getColumnCount() !== lastRenderedCols) {
        renderFeed();
      }
    }, 120);
  });

  window.addEventListener("site-audio-state", syncAudioIndicators);

  renderControls();
  renderFeed();

  return {
    renderPostDetail,
    openPlayableBySlug,
    filterBySource(src) {
      activeSource = src || "all";
      renderControls();
      renderFeed();
    },
    applyQueryParams(params) {
      if (!params) return;
      const view = params.get("view");
      const src = params.get("source");
      const typ = params.get("type");
      const q = params.get("q");
      activeView = view === "table" ? "table" : "cards";
      activeSource = src && sourceList.includes(src) ? src : "all";
      activeType = typ && typeList.includes(typ) ? typ : "all";
      searchQuery = q || "";
      if (searchInput.value !== searchQuery) searchInput.value = searchQuery;
      renderControls();
      renderFeed();
    },
  };
}
