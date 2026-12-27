const canvas = document.querySelector("#light-canvas");
const ctx = canvas.getContext("2d", { alpha: false });

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const pointer = {
  x: 0.5,
  y: 0.5,
  tx: 0.5,
  ty: 0.5,
  active: false,
};

const blobs = [
  {
    x: 0.1,
    y: 0.18,
    r: 0.62,
    hue: "65, 126, 255",
    alpha: 0.5,
    vx: 0.0022,
    vy: 0.0015,
    speed: 0.008,
    wander: 0.004,
  },
  {
    x: 0.76,
    y: 0.08,
    r: 0.56,
    hue: "190, 223, 255",
    alpha: 0.56,
    vx: -0.0018,
    vy: 0.0017,
    speed: 0.007,
    wander: 0.0036,
  },
  {
    x: 0.88,
    y: 0.62,
    r: 0.66,
    hue: "71, 110, 255",
    alpha: 0.46,
    vx: -0.0023,
    vy: -0.0014,
    speed: 0.0075,
    wander: 0.0038,
  },
  {
    x: 0.28,
    y: 0.88,
    r: 0.58,
    hue: "250, 232, 255",
    alpha: 0.64,
    vx: 0.0015,
    vy: -0.002,
    speed: 0.0068,
    wander: 0.0032,
  },
  {
    x: 0.48,
    y: 0.46,
    r: 0.78,
    hue: "235, 244, 255",
    alpha: 0.74,
    vx: 0.0012,
    vy: 0.001,
    speed: 0.0058,
    wander: 0.0028,
  },
  {
    x: 0.56,
    y: 0.76,
    r: 0.42,
    hue: "116, 237, 228",
    alpha: 0.22,
    vx: -0.0014,
    vy: 0.0012,
    speed: 0.0072,
    wander: 0.0034,
  },
];

const grainCanvas = document.createElement("canvas");
const grainCtx = grainCanvas.getContext("2d");
let width = 0;
let height = 0;
let pixelRatio = 1;
let frame = 0;
let lastRenderTime = 0;

function resize() {
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.floor(window.innerWidth);
  height = Math.floor(window.innerHeight);
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  createGrain();
}

function createGrain() {
  const size = 180;
  grainCanvas.width = size;
  grainCanvas.height = size;
  const imageData = grainCtx.createImageData(size, size);

  for (let i = 0; i < imageData.data.length; i += 4) {
    const value = 210 + Math.random() * 45;
    const alpha = Math.random() * 18;
    imageData.data[i] = value;
    imageData.data[i + 1] = value;
    imageData.data[i + 2] = value;
    imageData.data[i + 3] = alpha;
  }

  grainCtx.putImageData(imageData, 0, 0);
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function paintBackground() {
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, "#edf4ff");
  base.addColorStop(0.32, "#f9fbff");
  base.addColorStop(0.68, "#edf5ff");
  base.addColorStop(1, "#dfeaff");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
}

function updateBlobs(deltaTime) {
  if (prefersReducedMotion.matches) return;

  const seconds = Math.min(Math.max(deltaTime / 1000, 0), 0.05);
  const edgePadding = 0.22;

  blobs.forEach((blob) => {
    blob.vx += (Math.random() - 0.5) * blob.wander * seconds;
    blob.vy += (Math.random() - 0.5) * blob.wander * seconds;

    const currentSpeed = Math.hypot(blob.vx, blob.vy);
    if (currentSpeed > blob.speed) {
      const scale = blob.speed / currentSpeed;
      blob.vx *= scale;
      blob.vy *= scale;
    }

    blob.x += blob.vx * seconds;
    blob.y += blob.vy * seconds;

    if (blob.x < -edgePadding || blob.x > 1 + edgePadding) {
      blob.x = clamp(blob.x, -edgePadding, 1 + edgePadding);
      blob.vx *= -0.72;
      blob.vy += (Math.random() - 0.5) * blob.wander;
    }

    if (blob.y < -edgePadding || blob.y > 1 + edgePadding) {
      blob.y = clamp(blob.y, -edgePadding, 1 + edgePadding);
      blob.vy *= -0.72;
      blob.vx += (Math.random() - 0.5) * blob.wander;
    }
  });
}

function paintBlob(blob, index) {
  const parallaxX = (pointer.x - 0.5) * (32 + index * 8);
  const parallaxY = (pointer.y - 0.5) * (24 + index * 5);
  const x = blob.x * width + parallaxX;
  const y = blob.y * height + parallaxY;
  const radius = blob.r * Math.max(width, height);

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${blob.hue}, ${blob.alpha})`);
  gradient.addColorStop(0.34, `rgba(${blob.hue}, ${blob.alpha * 0.38})`);
  gradient.addColorStop(0.72, `rgba(${blob.hue}, ${blob.alpha * 0.1})`);
  gradient.addColorStop(1, `rgba(${blob.hue}, 0)`);

  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function paintCursorLight() {
  const x = pointer.x * width;
  const y = pointer.y * height;
  const size = Math.max(width, height) * (pointer.active ? 0.48 : 0.32);
  const intensity = pointer.active ? 0.62 : 0.36;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size);

  glow.addColorStop(0, `rgba(255, 255, 255, ${intensity})`);
  glow.addColorStop(0.22, `rgba(214, 238, 255, ${intensity * 0.56})`);
  glow.addColorStop(0.54, "rgba(145, 183, 255, 0.16)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function paintMesh() {
  const spacing = Math.max(84, Math.min(width, height) * 0.11);
  const offsetX = (pointer.x - 0.5) * 18;
  const offsetY = (pointer.y - 0.5) * 18;

  ctx.globalCompositeOperation = "soft-light";
  ctx.lineWidth = 1;

  for (let y = -spacing; y < height + spacing; y += spacing) {
    ctx.beginPath();
    for (let x = -spacing; x < width + spacing; x += 18) {
      const wave = Math.sin(x * 0.006 + y * 0.012) * 6;
      const px = x + offsetX;
      const py = y + wave + offsetY;
      if (x === -spacing) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.stroke();
  }

  for (let x = -spacing; x < width + spacing; x += spacing) {
    ctx.beginPath();
    for (let y = -spacing; y < height + spacing; y += 18) {
      const wave = Math.cos(y * 0.007 + x * 0.01) * 6;
      const px = x + wave + offsetX;
      const py = y + offsetY;
      if (y === -spacing) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "rgba(102,132,190,0.07)";
    ctx.stroke();
  }
}

function paintVignette() {
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.1,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  );

  vignette.addColorStop(0, "rgba(255, 255, 255, 0)");
  vignette.addColorStop(0.72, "rgba(255, 255, 255, 0.02)");
  vignette.addColorStop(1, "rgba(62, 92, 151, 0.16)");

  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function paintGrain() {
  const pattern = ctx.createPattern(grainCanvas, "repeat");
  if (!pattern) return;

  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;
}

function render(time = 0) {
  frame += 1;
  const deltaTime = lastRenderTime ? time - lastRenderTime : 16.7;
  lastRenderTime = time;

  pointer.x = lerp(pointer.x, pointer.tx, 0.075);
  pointer.y = lerp(pointer.y, pointer.ty, 0.075);
  updateBlobs(deltaTime);

  paintBackground();
  blobs.forEach((blob, index) => paintBlob(blob, index));
  paintCursorLight();
  paintMesh();
  paintVignette();
  paintGrain();

  if (prefersReducedMotion.matches && frame > 2) return;
  requestAnimationFrame(render);
}

function updatePointer(clientX, clientY, active = true) {
  pointer.tx = clientX / Math.max(width, 1);
  pointer.ty = clientY / Math.max(height, 1);
  pointer.active = active;
}

window.addEventListener("resize", resize);

window.addEventListener("pointermove", (event) => {
  updatePointer(event.clientX, event.clientY);
});

window.addEventListener("pointerleave", () => {
  pointer.active = false;
});

window.addEventListener(
  "touchmove",
  (event) => {
    const touch = event.touches[0];
    if (touch) updatePointer(touch.clientX, touch.clientY);
  },
  { passive: true },
);

prefersReducedMotion.addEventListener("change", () => {
  frame = 0;
  lastRenderTime = 0;
  requestAnimationFrame(render);
});

resize();
requestAnimationFrame(render);
