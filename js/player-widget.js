import { tracks as publishedTracks } from "../tracks.js";
import { createListeningStats } from "../listening-stats.js";
import { trackAudioPlay } from "./tracking.js";

const spore = {
  title: "Spore",
  path: "16/?quality=low&seed=spore&palette=pollen&auto=false",
};

const sketches = new Map([
  [
    "assets/music/maze-vocoder.mp3",
    {
      title: "Tesseract",
      path: "8/?quality=low&seed=maze&auto=false&animation=chase&pattern=gradient&lights=ocean",
    },
  ],
  ["assets/music/music-to-soul.mp3", spore],
  [
    "assets/music/music-to.mp3",
    {
      title: "Feather",
      path: "12/?quality=low&seed=feather&auto=false&look=dark&palette=snowy&feathers=4500",
    },
  ],
]);

const PLAY_SVG = `<polygon points="6,4 20,12 6,20"/>`;
const PAUSE_SVG = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
const VOL_ON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const VOL_MUTE_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

function formatTime(seconds) {
  const total = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function initPlayerWidget({ openModal }) {
  const audio = document.querySelector("#site-audio");
  const stage = document.querySelector("#stage");
  const stageLabel = document.querySelector("#stage-sketch-label");
  const stagePlayOverlay = document.querySelector("#stage-play-overlay");
  const toggleVisualBtn = document.querySelector("#toggle-visual");
  const expandBtn = document.querySelector("#expand-stage");
  const titleEl = document.querySelector("#title");
  const subEl = document.querySelector("#track-sub");
  const statePill = document.querySelector("#player-state-pill");
  const prevBtn = document.querySelector("#prev");
  const playBtn = document.querySelector("#play");
  const playSvg = document.querySelector("#play-svg");
  const nextBtn = document.querySelector("#next");
  const muteBtn = document.querySelector("#mute");
  const volumeSlider = document.querySelector("#volume");
  const seek = document.querySelector("#seek");
  const elapsed = document.querySelector("#elapsed");
  const duration = document.querySelector("#duration");
  const queueEl = document.querySelector("#queue");
  const fileInput = document.querySelector("#file");
  const statusEl = document.querySelector("#playback-status");
  const miniPill = document.querySelector("#mini-audio-pill");
  const miniIcon = document.querySelector("#mini-audio-icon");
  const miniLabel = document.querySelector("#mini-audio-label");

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const selectForStats = createListeningStats(audio);
  const tracks = [...publishedTracks];

  let current = 0;
  let activeClip = null;
  let localUrl;
  let visualEnabled = false;
  let activeSketch;
  let hasInteracted = false;
  let pendingPlayTrigger = "deck";
  let lastLoggedTrackKey = null;
  let lastPausedAt = 0;
  let lastBroadcastKey = "";
  let lastMediaSessionKey = "";

  function syncMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const media = getCurrentMedia();
    const playing = !audio.paused && !audio.ended;
    try {
      navigator.mediaSession.playbackState = playing ? "playing" : hasInteracted ? "paused" : "none";
      const key = `${media?.id || ""}|${media?.title || ""}|${activeClip ? 1 : 0}`;
      if (media && key !== lastMediaSessionKey && typeof MediaMetadata === "function") {
        lastMediaSessionKey = key;
        const posterPath = media.poster || media.image || "assets/og-card.png";
        const artworkSrc = new URL(posterPath, location.origin).href;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: media.title || "Ali Yalcin Kaya",
          artist: "Ali Yalcin Kaya",
          album: activeClip ? activeClip.subtitle || "Interactive Book" : "Original Tracks",
          artwork: [{ src: artworkSrc }],
        });
      }
      if (typeof navigator.mediaSession.setPositionState === "function" && Number.isFinite(audio.duration) && audio.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration),
        });
      }
    } catch {
      // Ignore unsupported Media Session properties on older browsers
    }
  }

  audio.volume = 1;
  audio.muted = false;

  function getCurrentMedia() {
    return activeClip || tracks[current] || null;
  }

  function currentSketch() {
    const src = audio.getAttribute("src");
    return sketches.get(src) ?? spore;
  }

  function buildSketchUrl(sketch, targetEl) {
    const url = new URL("assets/spore/" + sketch.path, document.baseURI);
    const w = Math.max(320, targetEl?.clientWidth || 480);
    const h = Math.max(200, targetEl?.clientHeight || 260);
    const dpr = Math.min(1, 1400 / w, 900 / h);
    url.searchParams.set("dpr", dpr.toFixed(3));
    return url.href;
  }

  function syncVisualStage() {
    const src = audio.getAttribute("src");
    const sketch = currentSketch();
    const poster = tracks.find(t => t.src === src)?.poster ?? "assets/spore/poster.jpg";
    stage.style.setProperty("--visual-poster", `url("${poster}")`);

    const canAnimate = visualEnabled && !reducedMotion.matches;
    toggleVisualBtn.setAttribute("aria-pressed", String(canAnimate));
    toggleVisualBtn.textContent = canAnimate ? "Visual On" : "Visual";
    stageLabel.textContent = canAnimate ? `${sketch.title} · Live` : sketch.title;

    const existingFrame = stage.querySelector("iframe");
    if (!canAnimate) {
      if (existingFrame) existingFrame.remove();
      activeSketch = null;
      return;
    }

    if (sketch !== activeSketch || !existingFrame) {
      activeSketch = sketch;
      const frame = existingFrame ?? document.createElement("iframe");
      frame.classList.remove("ready");
      frame.title = `${sketch.title}, a Three.js animation by Jaume Sanchez Elias`;
      frame.src = buildSketchUrl(sketch, stage);
      if (!existingFrame) stage.prepend(frame);
    }
  }

  function updateTimeline() {
    const len = Number.isFinite(audio.duration) ? audio.duration : 0;
    seek.disabled = len === 0;
    seek.max = len;
    seek.value = audio.currentTime;
    elapsed.textContent = formatTime(audio.currentTime);
    duration.textContent = formatTime(len);
    seek.setAttribute("aria-valuetext", `${elapsed.textContent} of ${duration.textContent}`);
    if (!audio.paused && !audio.ended && "mediaSession" in navigator && typeof navigator.mediaSession.setPositionState === "function" && len > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: len,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, len),
        });
      } catch {
        // Ignore transient seek/duration mismatches
      }
    }
  }

  function updateVolumeUi() {
    const isMuted = audio.muted || audio.volume === 0;
    muteBtn.innerHTML = isMuted ? VOL_MUTE_SVG : VOL_ON_SVG;
    muteBtn.setAttribute("aria-label", isMuted ? "Unmute" : "Mute");
    volumeSlider.value = String(audio.muted ? 0 : audio.volume);
  }

  function updateUI() {
    const playing = !audio.paused && !audio.ended;
    const media = getCurrentMedia();
    playSvg.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    stagePlayOverlay.classList.toggle("is-playing", playing && !activeClip);
    prevBtn.disabled = !activeClip && current === 0;
    nextBtn.disabled = !activeClip && current === tracks.length - 1;

    if (playing) {
      statePill.className = "deck-status-badge is-playing";
      statePill.innerHTML = `<span class="led-dot" aria-hidden="true"></span>Playing`;
    } else {
      statePill.className = "deck-status-badge";
      statePill.innerHTML = `<span class="led-dot" aria-hidden="true"></span>Idle`;
    }

    if (hasInteracted) {
      miniPill.hidden = false;
      miniPill.classList.toggle("paused", !playing);
      miniIcon.textContent = playing ? "❚❚" : "▶";
      miniLabel.textContent = media?.title ?? "";
    }

    const rows = queueEl.querySelectorAll(".queue-row");
    rows.forEach((row, idx) => {
      const isCurrent = !activeClip && idx === current;
      row.setAttribute("aria-current", isCurrent ? "true" : "false");
      const meta = row.querySelector(".queue-row-state");
      if (meta) {
        meta.textContent = isCurrent ? (playing ? "Playing" : "Paused") : tracks[idx]?.file ? "Local" : "";
      }
    });

    updateTimeline();
    updateVolumeUi();
    syncMediaSession();
    const broadcastKey = `${media?.id || ""}|${playing ? 1 : 0}|${activeClip ? 1 : 0}`;
    if (broadcastKey !== lastBroadcastKey) {
      lastBroadcastKey = broadcastKey;
      window.dispatchEvent(
        new CustomEvent("site-audio-state", {
          detail: { trackId: media?.id || null, playing, isClip: Boolean(activeClip) },
        })
      );
    }
  }

  async function startPlayback() {
    hasInteracted = true;
    statusEl.textContent = "";
    try {
      const media = getCurrentMedia();
      // Recover cleanly if initial preload errored or source was reset
      if (audio.error || audio.readyState === 0 || !audio.getAttribute("src")) {
        if (media) {
          audio.src = activeClip ? activeClip.src : localUrl || media.src;
          audio.load();
        }
      }
      if (audio.muted) audio.muted = false;
      if (audio.volume === 0) audio.volume = 0.85;
      await audio.play();
      const trackKey = media?.id || media?.title || String(current);
      const isFreshPlay =
        trackKey !== lastLoggedTrackKey ||
        audio.currentTime < 2 ||
        (lastPausedAt > 0 && Date.now() - lastPausedAt > 30000);
      if (media && isFreshPlay) {
        lastLoggedTrackKey = trackKey;
        lastPausedAt = 0;
        trackAudioPlay({
          trackId: media.id || "local",
          trackTitle: media.title,
          trigger: pendingPlayTrigger,
        });
      }
      if (!activeClip && !visualEnabled && !reducedMotion.matches) {
        visualEnabled = true;
        syncVisualStage();
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        statusEl.textContent = `Audio could not start (${err?.name || "error"}). Try clicking Play again or open in Chrome/Safari.`;
      }
    }
    updateUI();
  }

  function togglePlayback(trigger = "deck") {
    hasInteracted = true;
    if (audio.paused || audio.ended) {
      pendingPlayTrigger = trigger;
      startPlayback();
    } else {
      audio.pause();
      lastPausedAt = Date.now();
      updateUI();
    }
  }

  function renderQueueRow(track, idx) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "queue-row";
    btn.setAttribute("role", "listitem");
    const left = document.createElement("span");
    const num = document.createElement("span");
    num.className = "queue-idx";
    num.textContent = String(idx + 1).padStart(2, "0");
    left.append(num, document.createTextNode(track.title));

    const state = document.createElement("span");
    state.className = "queue-row-state mono";
    state.style.fontSize = "10.5px";
    btn.append(left, state);
    btn.addEventListener("click", () => {
      pendingPlayTrigger = "deck_queue";
      if (!activeClip && idx === current) togglePlayback("deck_queue");
      else selectTrack(idx, true);
    });
    queueEl.append(btn);
  }

  function selectTrack(index, shouldPlay) {
    const track = tracks[index];
    if (!track) return;
    const wasClip = Boolean(activeClip);
    activeClip = null;
    if (!wasClip && index === current && audio.getAttribute("src") && !audio.error) {
      if (shouldPlay) startPlayback();
      return;
    }
    current = index;
    const oldUrl = localUrl;
    localUrl = track.file ? URL.createObjectURL(track.file) : undefined;
    selectForStats(track.id);
    audio.src = localUrl || track.src;
    audio.load();
    audio.dispatchEvent(new Event("trackchange"));
    if (oldUrl) URL.revokeObjectURL(oldUrl);

    titleEl.textContent = track.title;
    subEl.textContent = track.file ? "Local audio file" : "Original track · Ali Yalcin Kaya";
    statusEl.textContent = "";
    syncVisualStage();
    updateUI();
    if (shouldPlay) startPlayback();
  }

  function toggleAudioClip({ id, title, src, image = null, subtitle = "Audio Narration · Ali Yalcin Kaya", trigger = "feed" }) {
    if (!id || !src) return;
    hasInteracted = true;
    if (activeClip && activeClip.id === id) {
      togglePlayback(trigger);
      return;
    }
    activeClip = { id, title, src, image, subtitle };
    pendingPlayTrigger = trigger;
    if (visualEnabled) {
      visualEnabled = false;
      syncVisualStage();
    }
    audio.src = src;
    audio.load();
    titleEl.textContent = title;
    subEl.textContent = subtitle;
    statusEl.textContent = "";
    updateUI();
    startPlayback();
  }

  function pause() {
    if (!audio.paused) {
      audio.pause();
      lastPausedAt = Date.now();
      updateUI();
    }
  }

  tracks.forEach(renderQueueRow);

  fileInput.addEventListener("change", () => {
    for (const file of fileInput.files) {
      const track = { file, title: file.name.replace(/\.[^.]+$/, "") };
      tracks.push(track);
      renderQueueRow(track, tracks.length - 1);
    }
    fileInput.value = "";
    updateUI();
  });

  playBtn.addEventListener("click", () => togglePlayback("deck"));
  miniPill.addEventListener("click", () => togglePlayback("mini_player"));
  stagePlayOverlay.addEventListener("click", () => {
    if (activeClip) {
      pendingPlayTrigger = "stage";
      selectTrack(current, true);
    } else {
      togglePlayback("stage");
    }
  });

  prevBtn.addEventListener("click", () => {
    pendingPlayTrigger = "deck_prev";
    if (activeClip) selectTrack(current, !audio.paused);
    else selectTrack(current - 1, !audio.paused);
  });
  nextBtn.addEventListener("click", () => {
    pendingPlayTrigger = "deck_next";
    if (activeClip) selectTrack(current, !audio.paused);
    else selectTrack(current + 1, !audio.paused);
  });
  audio.addEventListener("ended", () => {
    lastLoggedTrackKey = null;
    if (!activeClip && current + 1 < tracks.length) {
      pendingPlayTrigger = "autoplay_next";
      selectTrack(current + 1, true);
    } else updateUI();
  });

  seek.addEventListener("input", () => {
    audio.currentTime = Number(seek.value);
    updateTimeline();
  });

  muteBtn.addEventListener("click", () => {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.volume === 0) audio.volume = 0.85;
    updateVolumeUi();
  });

  volumeSlider.addEventListener("input", () => {
    const v = Number(volumeSlider.value);
    audio.volume = v;
    audio.muted = v === 0;
    updateVolumeUi();
  });

  toggleVisualBtn.addEventListener("click", e => {
    e.stopPropagation();
    visualEnabled = !visualEnabled;
    syncVisualStage();
  });

  expandBtn.addEventListener("click", e => {
    e.stopPropagation();
    const sketch = currentSketch();
    const wasInline = visualEnabled;
    if (wasInline) {
      visualEnabled = false;
      syncVisualStage();
    }
    const url = buildSketchUrl(sketch, { clientWidth: 1120, clientHeight: 700 });
    openModal({
      title: `${sketch.title} — ${tracks[current]?.title ?? ""}`,
      url,
      slug: tracks[current]?.id || sketch.title.toLowerCase(),
      kind: "visualizer",
      onClose: () => {
        if (wasInline) {
          visualEnabled = true;
          syncVisualStage();
        }
      },
    });
  });

  for (const ev of ["loadedmetadata", "canplay", "emptied", "durationchange", "play", "pause", "ended", "volumechange"]) {
    audio.addEventListener(ev, updateUI);
  }
  audio.addEventListener("timeupdate", updateTimeline);
  audio.addEventListener("error", () => {
    statusEl.textContent = "This track could not load. Choose another song or try again.";
  });
  reducedMotion.addEventListener("change", syncVisualStage);

  if ("mediaSession" in navigator) {
    const bindAction = (action, handler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported Media Session action
      }
    };
    bindAction("play", () => {
      pendingPlayTrigger = "media_session";
      startPlayback();
    });
    bindAction("pause", () => pause());
    bindAction("previoustrack", () => {
      if (activeClip) selectTrack(current, true);
      else if (current > 0) selectTrack(current - 1, true);
    });
    bindAction("nexttrack", () => {
      if (activeClip) selectTrack(current, true);
      else if (current + 1 < tracks.length) selectTrack(current + 1, true);
    });
    bindAction("seekto", details => {
      if (Number.isFinite(details?.seekTime) && Number.isFinite(audio.duration)) {
        audio.currentTime = Math.max(0, Math.min(details.seekTime, audio.duration));
        updateTimeline();
      }
    });
  }

  selectTrack(0, false);

  return {
    tracks,
    getState() {
      const media = getCurrentMedia();
      return {
        trackId: media?.id || null,
        playing: !audio.paused && !audio.ended,
        isClip: Boolean(activeClip),
      };
    },
    pause,
    togglePlayback,
    toggleAudioClip,
    toggleTrackById(id, trigger = "feed") {
      const idx = tracks.findIndex(t => t.id === id);
      if (idx < 0) return;
      pendingPlayTrigger = trigger;
      if (!activeClip && idx === current) togglePlayback(trigger);
      else selectTrack(idx, true);
    },
    openTrackVisualById(id) {
      const idx = tracks.findIndex(t => t.id === id);
      pendingPlayTrigger = "post_detail";
      if (idx >= 0 && (activeClip || idx !== current)) selectTrack(idx, true);
      else if (audio.paused) startPlayback();
      expandBtn.click();
    },
  };
}
