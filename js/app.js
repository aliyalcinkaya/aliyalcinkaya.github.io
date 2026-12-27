import { initPlayerWidget } from "./player-widget.js";
import { renderVelocitySection } from "./velocity.js";
import { initFeed } from "./feed.js";
import { initOutboundTracking, trackExperimentOpen, trackPageView } from "./tracking.js";
import { initChatWidget } from "./chat-widget.js";
import { esc } from "./utils.js";

function initDisablePinchZoom() {
  const preventGesture = e => e.preventDefault();
  document.addEventListener("gesturestart", preventGesture, { passive: false });
  document.addEventListener("gesturechange", preventGesture, { passive: false });
  document.addEventListener("gestureend", preventGesture, { passive: false });

  document.addEventListener(
    "touchmove",
    e => {
      if (e.touches.length > 1 || (typeof e.scale === "number" && e.scale !== 1)) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  window.addEventListener(
    "wheel",
    e => {
      if (e.ctrlKey) e.preventDefault();
    },
    { passive: false }
  );
}

function initTheme() {
  const buttons = document.querySelectorAll(".theme-icon-btn[data-theme-val]");
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  let pref = localStorage.getItem("ayk_theme") || "system";
  if (!["system", "light", "dark"].includes(pref)) pref = "system";

  function apply() {
    const resolved = pref === "system" ? (media.matches ? "dark" : "light") : pref;
    if (resolved === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
    buttons.forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.themeVal === pref));
    });
  }

  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      pref = btn.dataset.themeVal;
      localStorage.setItem("ayk_theme", pref);
      apply();
    });
  });

  media.addEventListener("change", () => {
    if (pref === "system") apply();
  });

  apply();
}

function initModal() {
  const modal = document.querySelector("#sandbox-modal");
  const titleEl = document.querySelector("#modal-title");
  const frame = document.querySelector("#modal-frame");
  const openTab = document.querySelector("#modal-open-tab");
  const closeBtn = document.querySelector("#modal-close");
  const backHomeBtn = document.querySelector("#modal-back-home");
  let onCloseCallback = null;

  function closeModal({ silent = false } = {}) {
    if (modal.hidden) return;
    modal.hidden = true;
    modal.classList.remove("is-fullscreen", "is-book-mode");
    document.body.style.overflow = "";
    frame.src = "about:blank";
    const cb = onCloseCallback;
    onCloseCallback = null;
    if (!silent && cb) cb();
  }

  frame.addEventListener("load", () => {
    if (!modal.hidden && frame.src && frame.src !== "about:blank") {
      try {
        frame.contentWindow?.focus();
      } catch {
        // Ignore cross-origin focus restrictions
      }
    }
  });

  function openModal({ title, url, onClose, fullscreen = true, slug = null, kind = "experiment" }) {
    if (window.Libredesk?.isVisible?.()) {
      window.Libredesk.hide?.();
    }
    titleEl.textContent = title || "Visual Stage";
    openTab.href = url;
    frame.src = url;
    onCloseCallback = onClose || null;
    modal.classList.toggle("is-fullscreen", Boolean(fullscreen));
    modal.classList.toggle("is-book-mode", kind === "book");
    document.body.style.overflow = "hidden";
    modal.hidden = false;
    frame.focus();
    trackExperimentOpen({
      slug,
      title: title || "Visual Stage",
      demoPath: url,
      kind,
    });
  }

  closeBtn.addEventListener("click", () => closeModal());
  backHomeBtn?.addEventListener("click", () => closeModal());
  modal.addEventListener("click", e => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener("message", e => {
    if (e.origin === location.origin && e.data?.type === "close-book-modal" && !modal.hidden) {
      closeModal();
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  return { openModal, closeModal, isOpen: () => !modal.hidden };
}

function initTooltips() {
  const tipEl = document.querySelector("#chart-tooltip");
  document.addEventListener("pointermove", e => {
    const target = e.target?.closest?.("[data-tip]");
    if (!target) {
      if (!tipEl.hidden) tipEl.hidden = true;
      return;
    }
    tipEl.textContent = target.getAttribute("data-tip");
    tipEl.hidden = false;
    const x = Math.min(window.innerWidth - tipEl.offsetWidth - 12, e.clientX + 12);
    const y = Math.max(12, e.clientY - tipEl.offsetHeight - 10);
    tipEl.style.left = `${x}px`;
    tipEl.style.top = `${y}px`;
  });
  document.addEventListener("pointerleave", () => {
    tipEl.hidden = true;
  });
}

function toneClass(tone) {
  switch (tone) {
    case "green": return "badge badge-green";
    case "vermilion": return "badge badge-vermilion";
    case "teal": return "badge badge-teal";
    case "amber": return "badge badge-amber";
    case "red": return "badge badge-red";
    case "dead": return "badge badge-dead";
    default: return "badge";
  }
}

const SOCIAL_ICONS = {
  github: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`,
  x: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>`,
  linkedin: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>`,
  facebook: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>`,
  spotify: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.72 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>`,
  suno: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.5 0C20.642 0 24 5.373 24 12h-9c0 6.627-3.358 12-7.5 12S0 18.627 0 12h9c0-6.627 3.358-12 7.5-12z"/></svg>`,
};

function socialIconSvg(key) {
  return SOCIAL_ICONS[(key || "").toLowerCase()] || "";
}

function renderPortfolio(portfolio) {
  const aboutBody = document.querySelector("#about-body");
  const venturesList = document.querySelector("#ventures-list");
  const venturesCount = document.querySelector("#ventures-count");
  const ossList = document.querySelector("#oss-list");

  const id = portfolio.identity;
  aboutBody.innerHTML = `
    <p class="about-headline">${esc(id.headline)}</p>
    <ul class="about-bullets">
      ${(id.bullets || []).map(b => `<li>${esc(b)}</li>`).join("")}
    </ul>
    <nav class="social-chips" aria-label="Social links">
      ${(portfolio.social || [])
        .map(
          s => `
          <a class="social-chip" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.label)}">
            ${socialIconSvg(s.icon || s.label)}
            <span>${esc(s.label)}</span>
          </a>
        `
        )
        .join("")}
    </nav>
  `;

  const ventures = portfolio.ventures || [];
  venturesCount.textContent = `${ventures.length}`;
  venturesList.innerHTML = ventures
    .map(v => {
      const isDead = v.statusTone === "dead";
      const tag = v.url ? "a" : "div";
      const linkAttrs = v.url ? `href="${esc(v.url)}" target="_blank" rel="noopener noreferrer"` : "";
      return `
        <li class="item-row">
          <${tag} class="venture-inner" ${linkAttrs}>
            <img class="venture-icon ${v.fullBleed ? "full-bleed" : ""}" src="${esc(v.icon)}" alt="" width="44" height="44" loading="lazy">
            <span class="venture-text">
              <span class="venture-name ${isDead ? "is-dead" : ""}">${esc(v.name)}</span>
              <span class="venture-desc">— ${esc(v.description)}</span>
            </span>
            <span class="item-right">
              <span class="${toneClass(v.statusTone)}">${esc(v.status)}</span>
              ${v.url ? `<span class="out-arrow">↗</span>` : ""}
            </span>
          </${tag}>
        </li>
      `;
    })
    .join("");

  const oss = portfolio.openSource || [];
  ossList.innerHTML = oss
    .map(
      o => `
      <li class="item-row">
        <a class="oss-inner" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">
          <img class="oss-icon" src="${esc(o.icon)}" alt="" width="40" height="40" loading="lazy">
          <span class="venture-text">
            <span class="venture-name mono" style="font-size:12.5px;">${esc(o.name)}</span>
            <span class="venture-desc">— ${esc(o.description)}</span>
          </span>
          <span class="item-right">
            <span class="badge">${esc(o.tag)}</span>
            <span class="out-arrow">↗</span>
          </span>
        </a>
      </li>
    `
    )
    .join("");
}

function buildRoutePath(section, slug, query = "") {
  let path = "/";
  if (section === "feed") path = "/feed";
  else if (section === "post" && slug) path = `/post/${encodeURIComponent(slug)}`;
  else if (section === "play" && slug) path = `/play/${encodeURIComponent(slug)}`;
  return query ? `${path}?${query}` : path;
}

function createRouter({ onRoute }) {
  const views = {
    overview: document.querySelector("#view-overview"),
    feed: document.querySelector("#view-feed"),
    post: document.querySelector("#view-post-detail"),
  };
  const navLinks = document.querySelectorAll(".nav-pill[data-nav]");
  const canonicalEl = document.querySelector('link[rel="canonical"]');

  function migrateLegacyHash() {
    if (!location.hash || location.hash === "#") return;
    const raw = location.hash.replace(/^#/, "");
    const [head, ...rest] = raw.split("/");
    const tail = rest.join("/") || null;
    let target = null;
    if (head === "overview") target = "/";
    else if (head === "feed" || head === "posts" || head === "bookmarks") target = "/feed";
    else if (head === "experiments") target = "/feed?source=experiments";
    else if (head === "music") target = "/feed?source=music";
    else if ((head === "post" || head === "item") && tail) target = `/post/${encodeURIComponent(tail)}`;
    else if (head === "play" && tail) target = `/play/${encodeURIComponent(tail)}`;
    if (target) {
      history.replaceState(null, "", target);
    }
  }

  function parseLocation() {
    migrateLegacyHash();
    const cleaned = (location.pathname || "/").replace(/\/+$/, "") || "/";
    const parts = cleaned.split("/").filter(Boolean).map(p => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
    const head = (parts[0] || "").toLowerCase();
    const slug = parts.slice(1).join("/") || null;
    const params = new URLSearchParams(location.search);

    if ((head === "post" || head === "item") && slug) {
      return { section: "post", slug, params };
    }
    if (head === "play" && slug) {
      return { section: "play", slug, params };
    }
    if (head === "feed" || head === "posts" || head === "bookmarks") {
      return { section: "feed", slug: null, params };
    }
    if (head === "experiments") {
      params.set("source", "experiments");
      return { section: "feed", slug: null, params };
    }
    if (head === "music") {
      params.set("source", "music");
      return { section: "feed", slug: null, params };
    }
    return { section: "overview", slug: null, params };
  }

  function applyRoute({ scrollTop = true } = {}) {
    const { section, slug, params } = parseLocation();
    const visibleView = section === "play" ? "feed" : section;

    for (const [key, el] of Object.entries(views)) {
      el.hidden = key !== visibleView;
    }

    const activeNav = visibleView === "post" ? "feed" : visibleView;
    navLinks.forEach(link => {
      if (link.dataset.nav === activeNav) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    if (canonicalEl) {
      const cleanPath = (location.pathname || "/").replace(/\/+$/, "") || "/";
      canonicalEl.setAttribute("href", `https://kayayalc.in${cleanPath}`);
    }

    if (onRoute) onRoute(section, slug, params);
    if (scrollTop && section !== "play") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function navigate(section, slug = null, { replace = false, query = "", scrollTop = true } = {}) {
    const targetUrl = buildRoutePath(section, slug, query);
    const currentUrl = `${location.pathname}${location.search}`;
    if (currentUrl !== targetUrl || location.hash) {
      if (replace) history.replaceState(null, "", targetUrl);
      else history.pushState(null, "", targetUrl);
    }
    applyRoute({ scrollTop });
  }

  document.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const trigger = e.target.closest("[data-nav]");
    if (!trigger) return;
    e.preventDefault();
    navigate(trigger.dataset.nav);
  });

  window.addEventListener("popstate", () => applyRoute({ scrollTop: false }));
  window.addEventListener("hashchange", () => applyRoute({ scrollTop: true }));
  return { navigate, applyRoute };
}

async function loadJson(path) {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function initKeyboardShortcuts({ player, router, isModalOpen }) {
  const postDetailView = document.querySelector("#view-post-detail");
  const searchInput = document.querySelector("#feed-search");

  document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isModalOpen()) return;
    if (window.Libredesk?.isVisible?.()) return;

    const tag = e.target?.tagName;
    const isTyping =
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      Boolean(e.target?.isContentEditable);
    if (isTyping) return;

    if (e.key === "/") {
      e.preventDefault();
      e.stopPropagation();
      if (!location.pathname.startsWith("/feed")) {
        router.navigate("feed");
      }
      window.setTimeout(() => {
        searchInput?.focus();
        searchInput?.select?.();
      }, 25);
      return;
    }

    if (e.key === " " && !e.target?.closest?.("button, a, video, audio, summary, [role='button'], [tabindex]")) {
      e.preventDefault();
      player?.togglePlayback?.("keyboard");
      return;
    }

    if (postDetailView && !postDetailView.hidden) {
      if (e.key === "ArrowLeft") {
        const newer = document.querySelector("#post-detail-pager .pager-btn:not(.next)");
        if (newer) {
          e.preventDefault();
          newer.click();
        }
      } else if (e.key === "ArrowRight") {
        const older = document.querySelector("#post-detail-pager .pager-btn.next");
        if (older) {
          e.preventDefault();
          older.click();
        }
      }
    }
  });
}

async function boot() {
  initDisablePinchZoom();
  initTheme();
  initTooltips();
  initOutboundTracking();
  const { openModal, closeModal, isOpen } = initModal();

  const player = initPlayerWidget({ openModal });

  const [portfolio, experiments, bookmarks, gh, siteConfig] = await Promise.all([
    loadJson("/data/portfolio.json"),
    loadJson("/data/experiments.json"),
    loadJson("/data/bookmarks.json"),
    loadJson("/data/github-stats.json"),
    loadJson("/data/site-config.json"),
  ]);

  initChatWidget(siteConfig);

  if (portfolio) renderPortfolio(portfolio);
  renderVelocitySection(gh);

  let feedApi;
  const router = createRouter({
    onRoute: (section, slug, params) => {
      if (!feedApi) return;
      let pageTitle = "Ali Yalcin Kaya";

      if (section === "play" && slug) {
        const exp = feedApi.openPlayableBySlug(slug);
        if (exp?.title) {
          pageTitle = `${exp.title} · Ali Yalcin Kaya`;
        } else {
          pageTitle = "Feed · Ali Yalcin Kaya";
        }
      } else {
        closeModal({ silent: true });
        if (section === "post" && slug) {
          const item = feedApi.renderPostDetail(slug);
          if (item?.notFound) pageTitle = "Not Found · Ali Yalcin Kaya";
          else if (item?.title) pageTitle = `${item.title} · Ali Yalcin Kaya`;
        } else if (section === "feed") {
          pageTitle = "Feed · Ali Yalcin Kaya";
          feedApi.applyQueryParams(params);
        }
      }

      document.title = pageTitle;
      trackPageView({ section, slug, title: pageTitle });
    },
  });

  feedApi = initFeed({
    portfolioData: portfolio,
    bookmarksData: bookmarks,
    experimentsData: experiments,
    player,
    openModal,
    navigate: router.navigate,
  });

  initKeyboardShortcuts({ player, router, isModalOpen: isOpen });
  router.applyRoute();
}

boot();
