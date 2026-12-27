// Vendo Web Tracking helper for aliyalcinkaya.com / kayayalc.in
// Routes Page Viewed, Outbound Link Clicked, Track Played, and Experiment Opened
// to Vendo Company HQ (track-staging.vendodata.com).

const TZ_COUNTRY_EXACT = {
  // Oceania
  "Pacific/Auckland": "NZ",
  "Pacific/Chatham": "NZ",
  "Pacific/Fiji": "FJ",
  "Pacific/Port_Moresby": "PG",
  "Pacific/Honolulu": "US",
  "Pacific/Guam": "GU",
  // Europe
  "Europe/London": "GB",
  "Europe/Belfast": "GB",
  "Europe/Dublin": "IE",
  "Europe/Istanbul": "TR",
  "Asia/Istanbul": "TR",
  "Europe/Berlin": "DE",
  "Europe/Munich": "DE",
  "Europe/Paris": "FR",
  "Europe/Amsterdam": "NL",
  "Europe/Brussels": "BE",
  "Europe/Zurich": "CH",
  "Europe/Vienna": "AT",
  "Europe/Madrid": "ES",
  "Atlantic/Canary": "ES",
  "Europe/Lisbon": "PT",
  "Europe/Rome": "IT",
  "Europe/Stockholm": "SE",
  "Europe/Oslo": "NO",
  "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI",
  "Europe/Warsaw": "PL",
  "Europe/Prague": "CZ",
  "Europe/Budapest": "HU",
  "Europe/Bucharest": "RO",
  "Europe/Sofia": "BG",
  "Europe/Athens": "GR",
  "Europe/Kyiv": "UA",
  "Europe/Kiev": "UA",
  "Europe/Moscow": "RU",
  "Europe/Belgrade": "RS",
  "Europe/Zagreb": "HR",
  "Europe/Ljubljana": "SI",
  "Europe/Bratislava": "SK",
  "Europe/Tallinn": "EE",
  "Europe/Riga": "LV",
  "Europe/Vilnius": "LT",
  "Europe/Luxembourg": "LU",
  "Atlantic/Reykjavik": "IS",
  // Americas (US, Canada, LATAM)
  "America/New_York": "US",
  "America/Detroit": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Phoenix": "US",
  "America/Los_Angeles": "US",
  "America/Anchorage": "US",
  "America/Juneau": "US",
  "America/Boise": "US",
  "America/Indiana/Indianapolis": "US",
  "America/Kentucky/Louisville": "US",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/Montreal": "CA",
  "America/Regina": "CA",
  "America/Mexico_City": "MX",
  "America/Monterrey": "MX",
  "America/Tijuana": "MX",
  "America/Cancun": "MX",
  "America/Sao_Paulo": "BR",
  "America/Fortaleza": "BR",
  "America/Recife": "BR",
  "America/Manaus": "BR",
  "America/Buenos_Aires": "AR",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Santiago": "CL",
  "America/Bogota": "CO",
  "America/Lima": "PE",
  "America/Caracas": "VE",
  "America/Montevideo": "UY",
  "America/Costa_Rica": "CR",
  "America/Panama": "PA",
  // Asia
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Asia/Singapore": "SG",
  "Asia/Hong_Kong": "HK",
  "Asia/Taipei": "TW",
  "Asia/Shanghai": "CN",
  "Asia/Chongqing": "CN",
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA",
  "Asia/Qatar": "QA",
  "Asia/Kuwait": "KW",
  "Asia/Bahrain": "BH",
  "Asia/Muscat": "OM",
  "Asia/Jerusalem": "IL",
  "Asia/Tel_Aviv": "IL",
  "Asia/Amman": "JO",
  "Asia/Beirut": "LB",
  "Asia/Bangkok": "TH",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Saigon": "VN",
  "Asia/Jakarta": "ID",
  "Asia/Makassar": "ID",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Manila": "PH",
  "Asia/Karachi": "PK",
  "Asia/Dhaka": "BD",
  "Asia/Colombo": "LK",
  "Asia/Kathmandu": "NP",
  "Asia/Almaty": "KZ",
  "Asia/Tashkent": "UZ",
  "Asia/Baku": "AZ",
  "Asia/Tbilisi": "GE",
  "Asia/Yerevan": "AM",
  "Asia/Nicosia": "CY",
  // Africa
  "Africa/Johannesburg": "ZA",
  "Africa/Cairo": "EG",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Casablanca": "MA",
  "Africa/Accra": "GH",
  "Africa/Tunis": "TN",
  "Africa/Algiers": "DZ",
  "Africa/Addis_Ababa": "ET",
};

const TZ_PREFIX_COUNTRY = [
  ["Australia/", "AU"],
  ["US/", "US"],
  ["Canada/", "CA"],
  ["Brazil/", "BR"],
  ["Mexico/", "MX"],
  ["Chile/", "CL"],
  ["America/Indiana/", "US"],
  ["America/Kentucky/", "US"],
  ["America/North_Dakota/", "US"],
  ["America/Argentina/", "AR"],
  ["Turkey", "TR"],
  ["NZ", "NZ"],
  ["Japan", "JP"],
  ["Singapore", "SG"],
  ["Hongkong", "HK"],
  ["GB", "GB"],
  ["Eire", "IE"],
  ["Portugal", "PT"],
  ["Poland", "PL"],
  ["Israel", "IL"],
  ["Egypt", "EG"],
];

let cachedGeo = null;

function regionNameFromCode(code) {
  if (!code || code === "XX") return "Unknown";
  try {
    if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
      const dn = new Intl.DisplayNames(["en"], { type: "region" });
      return dn.of(code) || code;
    }
  } catch {
    // Fallback to ISO code
  }
  return code;
}

export function detectVisitorGeo() {
  if (cachedGeo) return cachedGeo;
  let timezone = "";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    timezone = "";
  }

  let countryCode = TZ_COUNTRY_EXACT[timezone] || "";
  let countrySource = countryCode ? "timezone" : "";

  if (!countryCode && timezone) {
    for (const [prefix, code] of TZ_PREFIX_COUNTRY) {
      if (timezone === prefix || timezone.startsWith(prefix)) {
        countryCode = code;
        countrySource = "timezone";
        break;
      }
    }
  }

  if (!countryCode && typeof navigator !== "undefined" && navigator.language) {
    const m = navigator.language.match(/[-_]([A-Za-z]{2})\b/);
    if (m) {
      countryCode = m[1].toUpperCase();
      countrySource = "locale";
    }
  }

  if (!countryCode) {
    countryCode = "XX";
    countrySource = "unknown";
  }

  cachedGeo = {
    country: regionNameFromCode(countryCode),
    country_code: countryCode,
    timezone: timezone || "unknown",
    country_source: countrySource,
  };
  return cachedGeo;
}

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
  const geo = detectVisitorGeo();
  return {
    site: location.hostname || "aliyalcinkaya.com",
    country: geo.country,
    country_code: geo.country_code,
    timezone: geo.timezone,
    country_source: geo.country_source,
  };
}

let lastTrackedRoute = null;

export function trackPageView({ section, slug = null, title = document.title }) {
  const routeKey = slug ? `${section}/${slug}` : section;
  if (routeKey === lastTrackedRoute) return;
  lastTrackedRoute = routeKey;

  const routePath =
    section === "overview"
      ? "/"
      : section === "feed"
        ? "/#feed"
        : `/#post/${slug || ""}`;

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
