function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sourceLabel(source) {
  switch ((source || "").toLowerCase()) {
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
  if (s === "music") return `<span class="badge badge-vermilion">Music</span>`;
  if (s === "experiments") return `<span class="badge badge-teal">Experiment</span>`;
  if (s === "vendodata.com") return `<span class="badge badge-vermilion">Vendo Data</span>`;
  if (s === "gam") return `<span class="badge badge-green">GAM</span>`;
  if (s === "kayayalc.in") return `<span class="badge badge-amber">kayayalc.in</span>`;
  if (s === "twitter") return `<span class="badge badge-teal">X / Twitter</span>`;
  return `<span class="badge">Shared</span>`;
}

function typeBadge(type, item) {
  if (item?.kind === "experiment" && item.status) {
    const tone =
      item.statusTone === "green"
        ? "badge-green"
        : item.statusTone === "vermilion"
          ? "badge-vermilion"
          : item.statusTone === "teal"
            ? "badge-teal"
            : "badge-amber";
    return `<span class="badge ${tone}">${esc(item.status)}</span>`;
  }
  const t = (type || "post").toLowerCase();
  return `<span class="badge">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span>`;
}

function rowVisualThumb(item) {
  if (item.kind === "music" && item.poster) {
    return `<img class="exp-row-thumb" src="${esc(item.poster)}" alt="" width="40" height="40" loading="lazy">`;
  }
  if (item.kind === "experiment" && item.icon) {
    return `<img class="exp-row-icon" src="${esc(item.icon)}" alt="" width="40" height="40" loading="lazy">`;
  }
  if (item.image) {
    return `<img class="exp-row-thumb" src="${esc(item.image)}" alt="" width="40" height="40" loading="lazy" onerror="this.outerHTML='<span class=\\'exp-row-glyph\\'>IMG</span>'">`;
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

export function initFeed({ bookmarksData, experimentsData, player, openModal, navigate }) {
  // 1. Published music tracks
  const musicItems = (player?.tracks || []).map(tr => ({
    kind: "music",
    slug: `music-${tr.id}`,
    trackId: tr.id,
    title: tr.title,
    date: tr.date || "2026-11-26",
    source: "music",
    type: "track",
    poster: tr.poster || "assets/spore/poster.jpg",
    image: tr.poster || null,
    src: tr.src,
    url: tr.sunoUrl || null,
    domain: tr.sunoUrl ? "suno.com" : "",
    tags: tr.tags || ["original-music", "webgl"],
    summary: tr.summary || "Original electronic track with audio-reactive Three.js visuals.",
    html: `<p>${esc(tr.summary || "Original electronic track produced by Ali Yalcin Kaya, paired with audio-reactive Three.js visuals by Jaume Sanchez Elias.")}</p>`,
    embedUrl: null,
  }));

  // 2. Experiments
  const expItems = (experimentsData?.items || []).map(ex => ({
    kind: "experiment",
    slug: `exp-${ex.slug}`,
    rawSlug: ex.slug,
    title: ex.title,
    date: ex.date || "2026-01-01",
    source: "experiments",
    type: "experiment",
    status: ex.status,
    statusTone: ex.statusTone,
    icon: ex.icon || null,
    demoPath: ex.demoPath || null,
    url: ex.sourceUrl || null,
    domain: ex.sourceUrl ? "github.com" : "",
    tags: ex.stack || [],
    summary: ex.summary || "",
    html: `<p>${esc(ex.summary || "")}</p>`,
    image: null,
    embedUrl: null,
  }));

  // 3. Posts, articles, videos, photos, quotes
  const postItems = (bookmarksData?.items || []).map(p => ({
    kind: "post",
    ...p,
  }));

  const items = [...musicItems, ...expItems, ...postItems].sort(
    (a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug)
  );

  const countPill = document.querySelector("#feed-count-pill");
  const searchInput = document.querySelector("#feed-search");
  const typeTrigger = document.querySelector("#feed-type-trigger");
  const typeMenu = document.querySelector("#feed-type-menu");
  const sourceTrigger = document.querySelector("#feed-source-trigger");
  const sourceMenu = document.querySelector("#feed-source-menu");
  const tbodyEl = document.querySelector("#feed-tbody");

  const detailArticle = document.querySelector("#post-detail-article");
  const detailSourceLink = document.querySelector("#post-detail-source-link");
  const detailPager = document.querySelector("#post-detail-pager");

  let activeSource = "all";
  let activeType = "all";
  let searchQuery = "";
  let currentDetailSlug = null;

  const sourceOrder = ["all", "music", "experiments", "gam", "vendodata.com", "kayayalc.in", "twitter", "shared"];
  const typeOrder = ["all", "track", "experiment", "article", "video", "photo", "quote", "note", "bookmark"];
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

  function openPlayableBySlug(slug) {
    const item = items.find(
      i => i.kind === "experiment" && i.demoPath && (i.rawSlug === slug || i.slug === slug)
    );
    if (!item) {
      navigate("feed", null, { replace: true });
      return null;
    }
    const isBook = String(item.demoPath).includes("choose-your-own-adventure");
    openModal({
      title: item.title,
      url: item.demoPath,
      slug: item.rawSlug || item.slug,
      kind: isBook ? "book" : "experiment",
      fullscreen: true,
      onClose: () => {
        if (location.pathname.startsWith("/play/")) {
          navigate("feed", null, { scrollTop: false });
        }
      },
    });
    return item;
  }

  function syncFeedUrl() {
    if (!location.pathname.startsWith("/feed")) return;
    const params = new URLSearchParams();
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
    const typeOptions = typeList.map(t => ({
      value: t,
      label: t === "all" ? "All Content Types" : t.charAt(0).toUpperCase() + t.slice(1),
      count: t === "all" ? items.length : items.filter(i => i.type === t).length,
    }));
    const sourceOptions = sourceOrder.map(src => ({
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

  function renderTable() {
    const filtered = getFiltered();
    const audioState = player?.getState?.() || { trackId: null, playing: false };
    countPill.textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;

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
        const isExp = item.kind === "experiment";
        const isPlayingThis = isMusic && audioState.playing && audioState.trackId === item.trackId;

        let primaryBtn = `<a class="btn" href="${esc(itemHref(item))}" data-open-item="${esc(item.slug)}">Read</a>`;
        if (isMusic) {
          primaryBtn = `<button class="btn btn-primary" type="button" data-play-track="${esc(item.trackId)}" data-stop-row>${isPlayingThis ? "Pause ❚❚" : "Play ▶"}</button>`;
        } else if (isExp && item.demoPath) {
          primaryBtn = `<a class="btn btn-primary" href="${esc(itemHref(item))}" data-open-item="${esc(item.slug)}">Open ⤢</a>`;
        }

        const extBtn = item.url
          ? `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" data-stop-row>↗</a>`
          : "";

        return `
          <tr class="is-clickable ${isPlayingThis ? "is-playing-row" : ""}" tabindex="0" role="button" data-row-slug="${esc(item.slug)}">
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

  function renderPostDetail(slug) {
    currentDetailSlug = slug;
    const idx = items.findIndex(i => i.slug === slug);
    const item = idx >= 0 ? items[idx] : items[0];
    if (!item) return;

    const audioState = player?.getState?.() || { trackId: null, playing: false };
    const isPlayingThis = item.kind === "music" && audioState.playing && audioState.trackId === item.trackId;

    if (item.url) {
      detailSourceLink.href = item.url;
      detailSourceLink.hidden = false;
    } else {
      detailSourceLink.hidden = true;
    }

    let mediaHtml = "";
    if (item.embedUrl) {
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
          <img src="${esc(item.image)}" alt="${esc(item.title)}" onerror="this.parentElement.hidden=true">
        </div>
      `;
    }

    const tagsHtml = (item.tags || [])
      .map(t => `<span class="badge">${item.kind === "experiment" ? esc(t) : `#${esc(t)}`}</span>`)
      .join("");

    let actionBarHtml = "";
    if (item.kind === "music") {
      actionBarHtml = `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
          <button class="btn btn-primary" type="button" id="detail-play-track">${isPlayingThis ? "Pause Track ❚❚" : "Play Track ▶"}</button>
          <button class="btn" type="button" id="detail-open-visual">Open Visual Full Screen ⤢</button>
        </div>
      `;
    } else if (item.kind === "experiment" && item.demoPath) {
      actionBarHtml = `
        <div style="margin-bottom:18px;">
          <button class="btn btn-primary" type="button" id="detail-launch-exp">Open Experiment Full Screen ⤢</button>
        </div>
      `;
    }

    detailArticle.innerHTML = `
      <header class="post-detail-head">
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
      </div>
    `;

    const playDetailBtn = detailArticle.querySelector("#detail-play-track");
    if (playDetailBtn) {
      playDetailBtn.addEventListener("click", () => player?.toggleTrackById?.(item.trackId, "post_detail"));
    }
    const visualDetailBtn = detailArticle.querySelector("#detail-open-visual");
    if (visualDetailBtn) {
      visualDetailBtn.addEventListener("click", () => player?.openTrackVisualById?.(item.trackId));
    }
    const launchEl = detailArticle.querySelector("#detail-launch-exp");
    if (launchEl) {
      launchEl.addEventListener("click", () => {
        navigate("play", item.rawSlug || item.slug);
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
      renderTable();
      return;
    }
    if (!e.target.closest(".feed-dropdown")) closeDropdowns();
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDropdowns();
  });

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value;
    syncFeedUrl();
    renderTable();
  });

  tbodyEl.addEventListener("click", e => {
    const playBtn = e.target.closest("[data-play-track]");
    if (playBtn) {
      player?.toggleTrackById?.(playBtn.dataset.playTrack);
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

  // Live-sync Play/Pause state in Feed table & detail page whenever audio changes
  window.addEventListener("site-audio-state", () => {
    renderTable();
    if (currentDetailSlug && currentDetailSlug.startsWith("music-")) {
      const playDetailBtn = detailArticle.querySelector("#detail-play-track");
      if (playDetailBtn) {
        const st = player?.getState?.() || { trackId: null, playing: false };
        const active = st.playing && `music-${st.trackId}` === currentDetailSlug;
        playDetailBtn.textContent = active ? "Pause Track ❚❚" : "Play Track ▶";
      }
    }
  });

  renderControls();
  renderTable();

  return {
    renderPostDetail,
    openPlayableBySlug,
    filterBySource(src) {
      activeSource = src || "all";
      renderControls();
      renderTable();
    },
    applyQueryParams(params) {
      if (!params) return;
      const src = params.get("source");
      const typ = params.get("type");
      const q = params.get("q");
      activeSource = src && sourceOrder.includes(src) ? src : "all";
      activeType = typ && typeList.includes(typ) ? typ : "all";
      searchQuery = q || "";
      if (searchInput.value !== searchQuery) searchInput.value = searchQuery;
      renderControls();
      renderTable();
    },
  };
}
