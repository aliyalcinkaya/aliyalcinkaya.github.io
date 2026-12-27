/**
 * Loads the self-hosted Libredesk live chat widget (https://support.vendodata.com/widget.js)
 * when `chat.inboxId` is configured in data/site-config.json.
 * Mirrors Vendo's production website loader pattern (`LibredeskSettings` + Escape close).
 */
const SCRIPT_ID = "libredesk-widget";

export function initChatWidget(siteConfig) {
  const chat = siteConfig?.chat;
  if (!chat || chat.provider !== "libredesk" || !chat.baseUrl || !chat.inboxId) {
    return;
  }

  const baseURL = String(chat.baseUrl).replace(/\/+$/, "");
  const inboxID = String(chat.inboxId).trim();
  if (!inboxID) return;

  function load() {
    if (document.getElementById(SCRIPT_ID)) return;
    window.LibredeskSettings = { baseURL, inboxID };
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = `${baseURL}/widget.js`;
    script.async = true;
    document.head.appendChild(script);
  }

  // Load cleanly after first paint so initial page load & audio stay instant
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(load, { timeout: 2500 });
  } else {
    window.setTimeout(load, 800);
  }

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && window.Libredesk?.isVisible?.()) {
      window.Libredesk.hide?.();
    }
  });
}
