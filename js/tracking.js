// Vendo Web Tracking helper for aliyalcinkaya.com / kayayalc.in
// Routes Page Viewed, Outbound Link Clicked, Track Played, and Experiment Opened
// to Vendo Company HQ (track-staging.vendodata.com).
// Country, region, and city geolocation are enriched server-side from client IP
// via MaxMind GeoLite2-City in Vendo ingest-api (VE-7852).

function emitVendo(cmd, ...args) {
  try {
    const w = window;
    w.vendo =
      w.vendo ||
      function () {
        (w.vendo.q = w.vendo.q || []).push(Array.prototype.slice.call(arguments));
      };
    w.vendo(cmd, ...args);
  } catch {
    // Never allow analytics errors to interfere with site UI
  }
}

function baseProps() {
  return {
    site: location.hostname || "kayayalc.in",
  };
}

let lastTrackedRoute = null;

export function trackPageView({ section, slug = null, title = document.title }) {
  const routePath = (location.pathname || "/").replace(/\/+$/, "") || "/";
  const routeKey = `${routePath}${location.search || ""}`;
  if (routeKey === lastTrackedRoute) return;
  lastTrackedRoute = routeKey;

  emitVendo("page", "Page Viewed", {
    ...baseProps(),
    section,
    post_slug: slug || null,
    route_path: routePath,
    page_title: title || document.title,
  });
}

export function trackAudioPlay({ trackId, trackTitle, trigger = "deck" }) {
  emitVendo("track", "Track Played", {
    ...baseProps(),
    track_id: trackId || "local",
    track_title: trackTitle || "Unknown Track",
    trigger,
  });
  emitVendo("flush");
}

export function trackExperimentOpen({ slug, title, demoPath, kind = "experiment" }) {
  emitVendo("track", "Experiment Opened", {
    ...baseProps(),
    slug: slug || null,
    title: title || "Interactive Demo",
    demo_path: demoPath || null,
    kind,
  });
  emitVendo("flush");
}

function detectLinkPlacement(el) {
  if (el.closest("#about-body")) return "about_social";
  if (el.closest("#ventures-list")) return "ventures";
  if (el.closest("#oss-list")) return "open_source";
  if (el.closest("#view-feed")) return "feed";
  if (el.closest("#view-post-detail")) return "post_detail";
  if (el.closest("#sandbox-modal")) return "modal";
  if (el.closest(".card-deck")) return "music_deck";
  if (el.closest(".site-footer")) return "footer";
  return "page";
}

export function initOutboundTracking() {
  function handleClick(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    const anchor = e.target?.closest?.("a[href]");
    if (!anchor) return;
    const rawHref = anchor.getAttribute("href");
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;

    let url;
    try {
      url = new URL(anchor.href, location.href);
    } catch {
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (url.hostname === location.hostname) return;

    const label =
      (anchor.getAttribute("title") ||
        anchor.querySelector(".venture-name, .exp-row-title")?.textContent ||
        anchor.textContent ||
        "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120) || url.hostname;

    emitVendo("track", "Outbound Link Clicked", {
      ...baseProps(),
      destination_url: url.href,
      destination_domain: url.hostname.replace(/^www\./, ""),
      link_text: label,
      placement: detectLinkPlacement(anchor),
    });
    emitVendo("flush");
  }

  document.addEventListener("click", handleClick);
  document.addEventListener("auxclick", handleClick);
}
