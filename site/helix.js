const stage = document.getElementById("stage");
const cursorEl = document.getElementById("cursor");
const statusEl = document.getElementById("status");
const viewer = document.getElementById("viewer");
const viewerImg = document.getElementById("viewer-img");
const viewerPrev = document.getElementById("viewer-prev");
const viewerNext = document.getElementById("viewer-next");
const themeButtons = document.querySelectorAll("[data-theme-choice]");
const shapeButtons = document.querySelectorAll("[data-shape]");

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const POOL = 64;
const DESKTOP_SPEED = -0.38;
const COAST_DECAY = 2.4;
const COAST_CAP = 14;
const ZOOM_EASE = "cubic-bezier(0.2, 0.8, 0.4, 1)";
const PHOTO_REV = "2";

const pointer = { x: 0, y: 0, inside: false, overChrome: false, drag: false, lastY: 0 };
const cursor = { x: 0, y: 0 };
const state = {
  photos: { landscape: [], portrait: [] },
  shape: "portrait",
  scroll: 0,
  vel: 0,
  baseSpeed: reduced ? 0 : DESKTOP_SPEED,
  pull: 0,
  hoverIndex: null,
  width: 0,
  height: 0,
  cardW: 220,
  cardH: 300,
  zoom: false,
  metrics: null,
};

let coast = 0;
let wheelUntil = 0;
let lastWheelT = 0;
const samples = [];

if (finePointer) document.documentElement.classList.add("has-cursor");

function readShape() {
  try {
    return localStorage.getItem("shape") === "landscape" ? "landscape" : "portrait";
  } catch (error) {
    return "portrait";
  }
}

state.shape = readShape();

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch (error) {
    /* storage can be blocked */
  }
  themeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
  });
}

function setShape(shape, animate) {
  state.shape = shape;
  try {
    localStorage.setItem("shape", shape);
  } catch (error) {
    /* storage can be blocked */
  }
  shapeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.shape === shape));
  });
  measure();
  if (!animate) return;
  stage.classList.add("is-hidden");
  window.setTimeout(() => {
    stage.classList.remove("is-hidden");
    assignSources(true);
  }, reduced ? 0 : 180);
}

themeButtons.forEach((button) => {
  button.addEventListener("click", () => setTheme(button.dataset.themeChoice));
});
shapeButtons.forEach((button) => {
  button.addEventListener("click", () => setShape(button.dataset.shape, true));
});
setTheme(document.documentElement.dataset.theme || "dark");

const cards = [];
for (let i = 0; i < POOL; i += 1) {
  const card = document.createElement("div");
  card.className = "card";
  const front = document.createElement("img");
  const back = document.createElement("img");
  front.className = "face front";
  back.className = "face back";
  front.alt = "";
  back.alt = "";
  front.draggable = false;
  back.draggable = false;
  front.decoding = "async";
  back.decoding = "async";
  const tag = document.createElement("span");
  tag.className = "price";
  card.append(front, back, tag);
  card.hidden = true;
  stage.append(card);
  cards.push({ el: card, front, back, tag, index: null, src: "", transform: "", opacity: "", z: "" });
}
setShape(state.shape, false);

function isPhone() {
  const short = Math.min(state.width, state.height);
  if (short <= 520) return true;
  return matchMedia("(pointer: coarse)").matches && short <= 900;
}

function computeMetrics() {
  const phone = isPhone();
  const portraitCard = state.shape === "portrait";
  if (!phone) {
    const radius = Math.min(state.width * 0.36, state.height * 0.5, 560);
    const cardsPerTurn = portraitCard ? 23.1 : 16.8;
    const step = (Math.PI * 2) / cardsPerTurn;
    const sizeStep = (Math.PI * 2) / 20;
    const neighbor = 2 * radius * Math.sin(sizeStep / 2);
    const cardW = portraitCard
      ? Math.min(neighbor / 1.26, state.width * 0.15)
      : Math.min(neighbor / 1.12, state.width * 0.2) * 1.25;
    const cardH = portraitCard ? cardW / 0.7 : cardW / 1.42;
    const pitch = Math.max(26, state.height * 0.03) * (15 / 21);
    return {
      phone,
      radius,
      pitch,
      cardsPerTurn,
      step,
      cardW,
      cardH,
      perspective: radius * 3.1,
      baseSpeed: reduced ? 0 : DESKTOP_SPEED,
    };
  }
  const short = Math.min(state.width, state.height);
  const tall = state.height >= state.width;
  const radius = short * (tall ? 0.5 : 0.46);
  const cardsPerTurn = portraitCard ? 15.3 : 12.93;
  const step = (Math.PI * 2) / cardsPerTurn;
  const sizedStep = (Math.PI * 2) / 18;
  const neighbor = 2 * radius * Math.sin(sizedStep / 2);
  const cardW = portraitCard
    ? Math.min(neighbor / 0.98, state.width * 0.32)
    : Math.min(neighbor / 1.02, state.width * 0.36) * 1.25;
  const cardH = portraitCard ? cardW / 0.7 : cardW / 1.45;
  const pitch = short * (tall ? 0.058 : 0.05);
  const perspective = radius * 2.7;
  const frontScale = perspective / Math.max(80, perspective - radius);
  const driftPx = 14.5;
  return {
    phone,
    radius,
    pitch,
    cardsPerTurn,
    step,
    cardW,
    cardH,
    perspective,
    baseSpeed: reduced ? 0 : -driftPx / Math.max(1, pitch * frontScale),
  };
}

function measure() {
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  const metrics = computeMetrics();
  state.metrics = metrics;
  state.cardW = metrics.cardW;
  state.cardH = metrics.cardH;
  state.baseSpeed = metrics.baseSpeed;
  stage.style.perspective = `${Math.round(metrics.perspective)}px`;
  cards.forEach((card) => {
    card.el.style.width = `${state.cardW}px`;
    card.el.style.height = `${state.cardH}px`;
    card.el.style.marginLeft = `${-state.cardW / 2}px`;
    card.el.style.marginTop = `${-state.cardH / 2}px`;
    card.el.style.fontSize = `${Math.max(10, Math.min(state.cardW, state.cardH) * 0.085).toFixed(1)}px`;
    card.transform = "";
  });
}

function activePhotos() {
  return state.photos[state.shape];
}

function photoUrl(src) {
  return `${src}?v=${PHOTO_REV}`;
}

function place(u) {
  const metrics = state.metrics;
  const step = metrics.pitch;
  const radius = metrics.radius;
  const y = u * step;
  const angle = u * metrics.step;
  let x = Math.sin(angle) * radius;
  let z = Math.cos(angle) * radius;
  let fade;
  if (metrics.phone) {
    const bow = Math.min(1, Math.abs(y) / (metrics.pitch * metrics.cardsPerTurn * 1.05));
    const fall = bow * bow;
    z -= fall * radius * 1.15;
    x *= 1 - fall * 0.08;
    fade = bow < 0.62 ? 1 : Math.max(0, 1 - (bow - 0.62) / 0.38);
  } else {
    const edge = Math.min(1, Math.abs(y) / (state.height * 0.52));
    fade = edge < 0.9 ? 1 : Math.max(0, 1 - (edge - 0.9) / 0.1);
  }
  return { x, y, z, angle, fade, pitch: step };
}

function mod(index) {
  return ((index % POOL) + POOL) % POOL;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function pickHover(laid) {
  if (!finePointer || !pointer.inside || state.zoom) return null;
  const hit = Math.max(state.cardW, state.cardH) * 0.42;
  const points = laid.map((item) => ({
    index: item.index,
    x: state.width / 2 + item.x,
    y: state.height / 2 + item.y,
  }));
  if (state.hoverIndex != null) {
    const current = points.find((item) => item.index === state.hoverIndex);
    if (current && Math.hypot(current.x - pointer.x, current.y - pointer.y) < hit * 1.4) {
      return state.hoverIndex;
    }
  }
  let best = null;
  let bestDist = hit;
  points.forEach((item) => {
    const dist = Math.hypot(item.x - pointer.x, item.y - pointer.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = item.index;
    }
  });
  return best;
}

/* PACK_NAME, PACK_COIN, SET_NAME and SITE come from /packs/economy.js. */
/* Prices, odds and the EV math live in /packs/economy.js (shared with /pricing/).
   A run is RUN_SIZE rips. On Cloudflare Pages with the leaderboard set up (see the README), the server
   rolls each one (/packs/api/, lib/runs.js) so the board can't be faked. Anywhere else, or if the
   server can't be reached, rips roll here in the browser and the run isn't ranked. */
const RUN_SIZE = 5;
const RUN_KEY = "packripz:run";
const NAME_KEY = "packripz:name";
const API = "/packs/api/";

function money(value, signed) {
  const abs = Math.abs(value);
  const cents = abs < 100 && Math.round(abs) !== abs;
  const text = abs.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  if (!signed) return value < 0 ? `-${text}` : text;
  return `${value < 0 ? "-" : "+"}${text}`;
}

function newRun() {
  return { id: null, offline: false, started: 0, packs: 0, spent: 0, value: 0, best: null, posted: null };
}

function readRun() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(RUN_KEY) || "null");
    if (saved && Number.isFinite(saved.spent) && Number.isFinite(saved.value)) {
      /* a rip still in flight when the page closed may have counted on the server: rank it no longer */
      if (saved.started !== saved.packs) saved.offline = true;
      saved.started = saved.packs;
      return saved;
    }
  } catch (error) {
    /* storage can be blocked */
  }
  return newRun();
}

let run = readRun();
let runQueue = Promise.resolve();

function saveRun() {
  try {
    sessionStorage.setItem(RUN_KEY, JSON.stringify(run));
  } catch (error) {
    /* storage can be blocked */
  }
}

async function api(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
  const response = await fetch(API + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "api"), { status: response.status, data });
  return data;
}

function localPull(photo) {
  const cost = packPrice(photo);
  const { band, mult } = rollMultiple(oddsFor(photo));
  return { value: Math.max(0.01, Math.round(cost * mult * 100) / 100), rarity: band.name };
}

async function serverPull(owner, photo) {
  await boardCheck;
  if (!boardOn) owner.offline = true;
  if (owner.offline) return localPull(photo);
  if (!owner.id) owner.id = (await api("run", {})).id;
  return api("rip", { id: owner.id, src: photo.src });
}

/* Starts a rip. The price is known now; value and rarity land when the roll comes back (result.ready). */
function startPull(photo) {
  const owner = run;
  const result = { cost: packPrice(photo), photo, value: null, rarity: null, mult: 0, n: 0, session: owner };
  owner.started += 1;
  saveRun();
  result.ready = runQueue = runQueue
    .then(() =>
      serverPull(owner, photo).catch(() => {
        owner.offline = true;
        return localPull(photo);
      }),
    )
    .then((pull) => {
      result.value = pull.value;
      result.rarity = pull.rarity;
      result.mult = pull.value / result.cost;
      owner.packs += 1;
      owner.spent += result.cost;
      owner.value += pull.value;
      result.n = owner.packs;
      if (!owner.best || pull.value > owner.best.value) {
        owner.best = { value: pull.value, cost: result.cost, rarity: pull.rarity, src: photo.src, no: photo.no, of: photo.of };
      }
      if (owner === run) {
        saveRun();
        updateHud();
      }
      return result;
    });
  return result;
}

function assignSources(force) {
  cards.forEach((card) => {
    if (card.index == null) return;
    const photos = activePhotos();
    if (!photos.length) return;
    const wrapped = ((card.index % photos.length) + photos.length) % photos.length;
    const photo = photos[wrapped];
    const src = photoUrl(photo.src);
    if (!force && card.src === src) return;
    card.src = src;
    card.front.src = src;
    card.back.src = src;
    const price = packPrice(photo);
    card.tag.textContent = money(price);
    card.tag.dataset.tier = String(price);
  });
}

function writeStyle(card, transform, opacity, zIndex) {
  if (card.transform !== transform) {
    card.transform = transform;
    card.el.style.transform = transform;
  }
  if (card.opacity !== opacity) {
    card.opacity = opacity;
    card.el.style.opacity = opacity;
  }
  if (card.z !== zIndex) {
    card.z = zIndex;
    card.el.style.zIndex = zIndex;
  }
}

let last = performance.now();

function paint(dt) {
  const sample = place(0);
  const span = Math.ceil((state.height * 0.48) / sample.pitch) + 1;
  const base = Math.floor(state.scroll);
  const used = new Array(POOL).fill(false);
  const laid = [];
  const yLimit = state.metrics.phone
    ? sample.pitch * state.metrics.cardsPerTurn * 1.2
    : sample.pitch * state.metrics.cardsPerTurn * 0.58;

  for (let i = -span; i <= span; i += 1) {
    const index = base + i;
    const u = index - state.scroll;
    const posed = place(u);
    if (Math.abs(posed.y) > yLimit) continue;
    const slot = mod(index);
    if (used[slot]) continue;
    used[slot] = true;
    laid.push({ slot, index, u, ...posed });
  }

  const hover = pickHover(laid);
  if (hover !== state.hoverIndex) state.hoverIndex = hover;
  const pullTarget = state.hoverIndex == null ? 0 : 1;
  state.pull += (pullTarget - state.pull) * (1 - Math.exp(-dt * (reduced ? 24 : 3.2)));

  for (let slot = 0; slot < POOL; slot += 1) {
    if (used[slot]) continue;
    const card = cards[slot];
    card.el.hidden = true;
    card.index = null;
  }

  laid.forEach((item) => {
    const card = cards[item.slot];
    const lift = item.index === state.hoverIndex ? state.pull * 36 : 0;
    const turn = (item.angle * 180) / Math.PI;
    const alpha = Math.max(0, Math.min(1, item.fade));
    const far = Math.abs(item.angle) > 1.05;
    if (card.far !== far) {
      card.far = far;
      card.el.classList.toggle("is-far", far);
    }
    card.el.hidden = false;
    card.index = item.index;
    writeStyle(
      card,
      `translate3d(${item.x}px, ${item.y}px, ${item.z + lift}px) rotateY(${turn}deg)`,
      alpha.toFixed(3),
      String(Math.round(item.z + lift + 4000)),
    );
  });
  assignSources(false);

  if (finePointer) {
    const show = pointer.inside && !state.zoom && !board.open;
    cursorEl.hidden = !show;
    if (show) {
      const follow = reduced ? 1 : 1 - Math.exp(-dt * 16);
      cursor.x += (pointer.x - cursor.x) * follow;
      cursor.y += (pointer.y - cursor.y) * follow;
      cursorEl.style.transform = `translate(${cursor.x}px, ${cursor.y}px)`;
    }
  }
}

function frame(now) {
  const dt = Math.min(0.034, Math.max(0, (now - last) / 1000));
  last = now;

  if (state.zoom) {
    coast = 0;
    requestAnimationFrame(frame);
    return;
  }

  if (!reduced && !document.hidden && !press.active && now >= wheelUntil) {
    coast *= Math.exp(-dt * COAST_DECAY);
    if (Math.abs(coast) < 0.012) coast = 0;
    state.vel = state.baseSpeed + coast;
    state.scroll += state.vel * dt;
  }

  paint(dt);
  requestAnimationFrame(frame);
}

function onChrome(target) {
  return Boolean(target && target.closest && target.closest("a, button, .pill, .viewer, .board"));
}

function photoAt(index) {
  const photos = activePhotos();
  if (!photos.length || index == null) return null;
  const wrapped = ((index % photos.length) + photos.length) % photos.length;
  return photos[wrapped];
}

let zoomAnim = null;
let zoomDir = "open";
let openStamp = 0;
let stepAnim = null;
let viewerToken = 0;
const REST = "translate3d(0px, 0px, 0) scale(1, 1)";

function cardBox(index) {
  const card = cards.find((item) => item.index === index && !item.el.hidden);
  if (!card) return null;
  const box = card.el.getBoundingClientRect();
  if (box.width < 2 || box.height < 2) return null;
  return {
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
    w: box.width,
    h: box.height,
  };
}

function fittedBox(width, height) {
  const maxW = Math.min(state.width * 0.9, 1400);
  const maxH = state.height * 0.86;
  const aspect = width / height;
  let boxW = maxW;
  let boxH = boxW / aspect;
  if (boxH > maxH) {
    boxH = maxH;
    boxW = boxH * aspect;
  }
  return {
    left: (state.width - boxW) / 2,
    top: (state.height - boxH) / 2,
    width: boxW,
    height: boxH,
  };
}

function flightTransform(from, to) {
  const dx = from.cx - (to.left + to.width / 2);
  const dy = from.cy - (to.top + to.height / 2);
  const sx = from.w / to.width;
  const sy = from.h / to.height;
  return `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

function layoutViewer(box) {
  viewerImg.style.left = `${box.left}px`;
  viewerImg.style.top = `${box.top}px`;
  viewerImg.style.width = `${box.width}px`;
  viewerImg.style.height = `${box.height}px`;
}

function dropZoomAnim() {
  if (!zoomAnim) return;
  zoomAnim.onfinish = null;
  zoomAnim.cancel();
  zoomAnim = null;
}

function markSource(on) {
  cards.forEach((card) => card.el.classList.remove("is-source"));
  if (!on || state.zoomIndex == null) return;
  const card = cards.find((item) => item.index === state.zoomIndex);
  if (card) card.el.classList.add("is-source");
}

function cancelStep() {
  if (!stepAnim) return;
  stepAnim.onfinish = null;
  stepAnim.cancel();
  stepAnim = null;
  viewerImg.style.opacity = "1";
  viewerImg.style.transform = REST;
}

function syncNav() {
  const many = activePhotos().length > 1;
  viewerPrev.hidden = !many;
  viewerNext.hidden = !many;
}

function finishClose() {
  if (game && run.started >= RUN_SIZE && pullResult) openResults();
  endPack();
  hidePull();
  dropZoomAnim();
  cancelStep();
  viewerToken += 1;
  state.zoom = false;
  state.zoomClosing = false;
  state.zoomIndex = null;
  markSource(false);
  viewer.classList.remove("is-open");
  viewer.hidden = true;
  viewerImg.removeAttribute("src");
  viewerImg.style.opacity = "1";
  viewerImg.style.transform = "none";
  document.documentElement.classList.remove("is-zoomed");
}

function setViewerSource(photo) {
  const token = (viewerToken += 1);
  const full = photoUrl(photo.src.replace("/photos/wall/", "/photos/images/"));
  viewerImg.dataset.fallback = photoUrl(photo.src);
  viewerImg.dataset.usedFallback = "";
  const upgrade = () => {
    if (token !== viewerToken || !state.zoom || state.zoomClosing) return;
    if (viewerImg.src.endsWith(full.slice(full.lastIndexOf("/")))) return;
    viewerImg.src = full;
  };
  viewerImg.src = photoUrl(photo.src);
  if (full === photo.src) return;
  const pre = new Image();
  pre.decoding = "async";
  pre.onload = () => {
    if (token !== viewerToken) return;
    if (typeof pre.decode === "function") {
      pre.decode().then(upgrade).catch(upgrade);
      return;
    }
    upgrade();
  };
  pre.src = full;
}

function showPhoto(index, dir) {
  const photo = photoAt(index);
  if (!photo) return;
  state.zoomIndex = index;
  layoutViewer(fittedBox(photo.w || state.cardW, photo.h || state.cardH));
  setViewerSource(photo);
  paint(0.016);
  markSource(true);
  viewerImg.style.opacity = "1";
  viewerImg.style.transform = REST;
  if (reduced || !dir) return;
  const enter = dir > 0 ? "14%" : "-14%";
  stepAnim = viewerImg.animate(
    [
      { transform: `translate3d(${enter}, 0, 0)`, opacity: 0 },
      { transform: REST, opacity: 1 },
    ],
    { duration: 260, easing: ZOOM_EASE, fill: "both" },
  );
  stepAnim.onfinish = () => {
    viewerImg.style.opacity = "1";
    viewerImg.style.transform = REST;
    stepAnim = null;
  };
}

function stepZoom(dir) {
  if (!state.zoom || state.zoomClosing || state.zoomIndex == null) return;
  if (activePhotos().length < 2) return;
  const nextIndex = state.zoomIndex + dir;
  if (!photoAt(nextIndex)) return;
  endPack();
  hidePull();
  if (zoomAnim && zoomDir === "open") {
    dropZoomAnim();
    viewerImg.style.transform = REST;
  }
  cancelStep();
  state.scroll += dir;
  showPhoto(nextIndex, dir);
}

const TEAR = 0.075;

function makeEl(className, parent, tag = "div") {
  const node = document.createElement(tag);
  node.className = className;
  if (parent) parent.append(node);
  return node;
}

const packScene = makeEl("pack-scene");
const pack = makeEl("pack");
pack.hidden = true;
packScene.hidden = true;
const packShake = makeEl("pack-shake", pack);
const packBeam = makeEl("pack-beam", packShake);
const packBack = makeEl("pack-back", packShake);
const packCard = makeEl("pack-card", packShake);
const PACK_FACE = `
  <div class="pk-scene"></div>
  <div class="pk-vignette"></div>
  <div class="pk-logo"><span class="pk-name">${PACK_NAME}</span><span class="pk-tcg">Trading Card Game</span></div>
  <div class="pk-age">18+</div>
  <div class="pk-price"></div>
  <div class="pk-set"><span class="pk-set-sub"><span>Photo Evolution</span></span><span class="pk-set-a">${SET_NAME.split(" ")[0]}</span><span class="pk-set-b">${SET_NAME.split(" ").slice(1).join(" ")}</span></div>
  <div class="pk-foot"><div class="pk-foot-band"><span class="pk-one">1</span><span>Additional photo card</span></div><span class="pk-coin">${PACK_COIN}</span></div>
  <div class="pk-holo"></div>
  <div class="pk-pillow"></div>
  <div class="pk-crimp top"></div>
  <div class="pk-crimp bottom"></div>
  <div class="pk-rainbow top"></div>
  <div class="pk-rainbow bottom"></div>`;
function packPiece(name) {
  const piece = makeEl(`pack-piece ${name}`, packShake);
  piece.innerHTML = PACK_FACE;
  return piece;
}
const packBody = packPiece("pack-body");
const packFlap = packPiece("pack-flap");
const packSpark = makeEl("pack-spark", packShake);
const packBurst = makeEl("pack-burst", packShake);
const sparkCanvas = makeEl("pack-sparks", null, "canvas");
const sparkCtx = sparkCanvas.getContext("2d");
viewer.prepend(packScene);
viewer.append(pack, sparkCanvas);

const rip = { phase: "idle", box: null, to: null, anims: [], timers: [] };

/* sound: a few synthesized foil crinkles, only ever right after a click */
let audioCtx = null;
let noise = null;
function audio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      noise = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  } catch (error) {
    return null;
  }
}

function hiss(volume, duration, freq, q, type) {
  const ctx = audio();
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.7 + Math.random() * 0.7;
  const filter = ctx.createBiquadFilter();
  filter.type = type || "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t, Math.random() * 0.5, duration + 0.05);
}

function crinkle(strength) {
  hiss(0.045 * strength, 0.02 + Math.random() * 0.045, 2400 + Math.random() * 5200, 0.8 + Math.random());
}

function later(ms, fn) {
  rip.timers.push(window.setTimeout(fn, ms));
}

function tearEdge() {
  const points = [];
  const teeth = 40;
  for (let i = 0; i <= teeth; i += 1) {
    const x = (i / teeth) * 100;
    const end = i === 0 || i === teeth;
    const wobble = end ? 0 : (Math.random() - 0.5) * 0.7 + (i % 2 ? 0.2 : -0.2);
    points.push(`${x.toFixed(2)}% ${(TEAR * 100 + wobble).toFixed(2)}%`);
  }
  return points;
}

function packBox(to) {
  let height = Math.min(state.height * 0.8, 720);
  let width = height * 0.56;
  if (width > state.width * 0.84) {
    width = state.width * 0.84;
    height = width / 0.56;
  }
  const cx = to.left + to.width / 2;
  const cy = to.top + to.height / 2;
  return { left: cx - width / 2, top: cy - height / 2, width, height };
}

function track(anim) {
  rip.anims.push(anim);
  return anim;
}

function burstSparks() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  sparkCanvas.width = Math.round(state.width * dpr);
  sparkCanvas.height = Math.round(state.height * dpr);
  const box = rip.box;
  const y = box.top + box.height * TEAR;
  const mid = box.left + box.width / 2;
  const colors = ["#ffffff", "#ffe36b", "#bff6ff", "#ffc4ef", "#ffd23f", "#ffffff"];
  let list = [];
  for (let i = 0; i < 110; i += 1) {
    const x = box.left + Math.random() * box.width;
    list.push({
      x,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 260 + (x - mid) * 1.3,
      vy: -(260 + Math.random() * 700),
      life: 0,
      max: 0.6 + Math.random() * 0.7,
      size: 1.4 + Math.random() * 3.2,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 14,
      glint: i % 6 === 0,
    });
  }
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    sparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sparkCtx.clearRect(0, 0, state.width, state.height);
    list = list.filter((spark) => {
      spark.life += dt;
      if (spark.life > spark.max) return false;
      spark.vy += 950 * dt;
      spark.vx *= Math.exp(-dt * 1.6);
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.rot += spark.vr * dt;
      sparkCtx.globalAlpha = 1 - spark.life / spark.max;
      sparkCtx.fillStyle = spark.color;
      sparkCtx.save();
      sparkCtx.translate(spark.x, spark.y);
      if (spark.glint) {
        const r = spark.size * 2.6;
        sparkCtx.beginPath();
        sparkCtx.moveTo(0, -r);
        sparkCtx.quadraticCurveTo(0, 0, r, 0);
        sparkCtx.quadraticCurveTo(0, 0, 0, r);
        sparkCtx.quadraticCurveTo(0, 0, -r, 0);
        sparkCtx.quadraticCurveTo(0, 0, 0, -r);
        sparkCtx.fill();
      } else {
        sparkCtx.rotate(spark.rot);
        sparkCtx.fillRect(-spark.size, -spark.size * 0.35, spark.size * 2, spark.size * 0.7);
      }
      sparkCtx.restore();
      return true;
    });
    if (list.length) requestAnimationFrame(tick);
    else sparkCtx.clearRect(0, 0, state.width, state.height);
  };
  requestAnimationFrame(tick);
}

/* Timeline, in ms: fly in and flip (0-340), wiggle, auto-tear left to right
   (360-560), pop: beam, sparks, flap flies off, photo shoots out and grows
   while the wrapper drops (560-1100). Any click skips to the end. */
const T_FLY = 340;
const T_TEAR = 360;
const T_TEAR_LEN = 200;
const T_POP = T_TEAR + T_TEAR_LEN;
const T_CARD = 520;

function ripPack(photo, from, to, number, count, cost) {
  endPack();
  const box = packBox(to);
  rip.box = box;
  rip.to = to;
  rip.phase = "opening";
  const art = `url("${photoUrl(photo.src)}")`;
  packCard.style.backgroundImage = art;
  pack.querySelectorAll(".pk-price").forEach((node) => {
    node.textContent = money(cost);
  });
  const edge = tearEdge();
  packFlap.style.clipPath = `polygon(0% 0%, 100% 0%, ${edge.slice().reverse().join(", ")})`;
  packBody.style.clipPath = `polygon(${edge.join(", ")}, 100% 100%, 0% 100%)`;
  packCard.style.left = `${to.left - box.left}px`;
  packCard.style.top = `${to.top - box.top}px`;
  packCard.style.width = `${to.width}px`;
  packCard.style.height = `${to.height}px`;
  pack.style.left = `${box.left}px`;
  pack.style.top = `${box.top}px`;
  pack.style.width = `${box.width}px`;
  pack.style.height = `${box.height}px`;
  pack.style.setProperty("--tear", `${TEAR * 100}%`);
  pack.className = "pack";
  pack.hidden = false;
  packScene.hidden = false;
  viewerPrev.hidden = true;
  viewerNext.hidden = true;
  viewerImg.style.opacity = "0";
  viewerImg.style.transform = REST;

  const ease = ZOOM_EASE;
  const both = (duration, delay, easing) => ({ duration, delay, easing: easing || ease, fill: "both" });

  track(packScene.animate([{ opacity: 0 }, { opacity: 1 }], both(260, 0, "ease-out")));

  const depth = Math.round(box.height * 3);
  const fly = flightTransform(from, box);
  track(
    pack.animate(
      [
        { transform: `perspective(${depth}px) ${fly} rotateY(-180deg) rotate(-6deg)`, opacity: 0.3 },
        { opacity: 1, offset: 0.25 },
        { transform: `perspective(${depth}px) ${REST} rotateY(0deg) rotate(0deg)`, opacity: 1 },
      ],
      both(T_FLY, 0, "cubic-bezier(0.2, 0.85, 0.25, 1.08)"),
    ),
  );
  track(
    packShake.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(-2.2deg) scale(1.03)", offset: 0.3 },
        { transform: "rotate(1.6deg) scale(1.03)", offset: 0.65 },
        { transform: "rotate(0deg) scale(1)" },
      ],
      both(T_TEAR_LEN + 40, T_TEAR - 20, "ease-in-out"),
    ),
  );
  pack.querySelectorAll(".pk-holo").forEach((node) => {
    track(
      node.animate(
        [{ backgroundPosition: "0% 50%" }, { backgroundPosition: "100% 50%" }],
        both(T_POP, 0, "ease-in-out"),
      ),
    );
  });

  /* the tear runs left to right */
  track(
    packSpark.animate(
      [
        { left: "0%", opacity: 0 },
        { left: "6%", opacity: 1, offset: 0.1 },
        { left: "100%", opacity: 1, offset: 0.95 },
        { left: "100%", opacity: 0 },
      ],
      both(T_TEAR_LEN, T_TEAR, "cubic-bezier(0.5, 0, 0.6, 1)"),
    ),
  );
  for (let i = 0; i < 7; i += 1) later(T_TEAR + i * (T_TEAR_LEN / 7), () => crinkle(0.9 + Math.random() * 0.5));

  /* pop */
  track(
    packFlap.animate(
      [
        { transform: "translate3d(0, 0, 0) rotate(0deg)", opacity: 1 },
        { transform: "translate3d(0.4%, -1.2%, 0) rotate(-2.5deg)", opacity: 1, offset: 0.22, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
        { transform: "translate3d(-1%, -14%, 0) rotate(-6deg)", opacity: 1, offset: 0.55 },
        { transform: "translate3d(3%, -24%, 0) rotate(-9deg)", opacity: 0 },
      ],
      both(T_TEAR_LEN + 700, T_TEAR, "linear"),
    ),
  );
  track(
    packBeam.animate(
      [
        { opacity: 0, transform: "translateX(-50%) scale(0.5, 0.2)" },
        { opacity: 1, transform: "translateX(-50%) scale(1.15, 1.25)", offset: 0.25 },
        { opacity: 0, transform: "translateX(-50%) scale(1.3, 1.6)" },
      ],
      both(800, T_POP - 40, "ease-out"),
    ),
  );
  track(
    packBurst.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.15) rotate(0deg)", opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: "translate(-50%, -50%) scale(2) rotate(30deg)", opacity: 0 },
      ],
      both(700, T_POP, "cubic-bezier(0.1, 0.7, 0.3, 1)"),
    ),
  );
  later(T_POP, () => {
    hiss(0.08, 0.22, 3200, 0.5, "highpass");
    burstSparks();
    try {
      if (navigator.vibrate) navigator.vibrate([8, 24, 16]);
    } catch (error) {
      /* vibration is optional */
    }
  });

  /* the photo shoots up out of the pack, then settles into the viewer */
  const toCy = to.top + to.height / 2;
  const s0 = Math.min((box.width * 0.84) / to.width, (box.height * 0.66) / to.height);
  const below = box.top + box.height * 0.6 - toCy;
  const above = box.top + box.height * 0.04 - toCy;
  const card = track(
    packCard.animate(
      [
        { transform: `translate3d(0, ${below.toFixed(1)}px, 0) scale(${s0.toFixed(4)})`, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
        {
          transform: `translate3d(0, ${above.toFixed(1)}px, 0) scale(${s0.toFixed(4)}) rotate(-1.5deg)`,
          offset: 0.38,
          easing: ease,
        },
        { transform: "translate3d(0, 0, 0) scale(1.025) rotate(0deg)", offset: 0.82, easing: "ease-in-out" },
        { transform: REST },
      ],
      both(T_CARD, T_POP + 20, "linear"),
    ),
  );
  const fall = both(380, T_POP + 140, "cubic-bezier(0.5, 0, 0.85, 0.4)");
  [packBody, packBack].forEach((node) => {
    track(
      node.animate(
        [
          { transform: "translate3d(0, 0, 0) rotate(0deg)", opacity: 1 },
          { transform: "translate3d(0, 70%, 0) rotate(5deg)", opacity: 0 },
        ],
        fall,
      ),
    );
  });
  card.onfinish = finishRip;
  crinkle(0.8);
}

function finishRip() {
  if (rip.phase === "idle") return;
  endPack();
  showPull();
  packScene.hidden = false;
  const scene = packScene.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: "ease-in-out" });
  scene.onfinish = () => {
    if (rip.phase === "idle") packScene.hidden = true;
  };
}

function endPack() {
  if (rip.phase === "idle") return;
  rip.phase = "idle";
  rip.timers.forEach((id) => window.clearTimeout(id));
  rip.timers = [];
  const anims = rip.anims;
  rip.anims = [];
  anims.forEach((anim) => {
    anim.onfinish = null;
    anim.cancel();
  });
  pack.hidden = true;
  packScene.hidden = true;
  viewerImg.style.opacity = "1";
  viewerImg.style.transform = REST;
  syncNav();
}

function ripDown() {
  if (rip.phase === "idle") return false;
  rip.click = true;
  finishRip();
  return true;
}

const pull = document.createElement("div");
pull.className = "pull";
pull.hidden = true;
pull.innerHTML = `
  <div class="pull-top"><span class="pull-rarity"></span><span class="pull-label">Pulled</span><b class="pull-value"></b></div>
  <div class="pull-stats">
    <div><small>Pack</small><b class="pull-cost"></b></div>
    <div><small>PnL</small><b class="pull-pnl"></b></div>
    <div><small>ROI</small><b class="pull-roi"></b></div>
    <div><small>Run</small><b class="pull-total"></b></div>
  </div>
  <div class="pull-foot"><span class="pull-step"></span><span class="pull-card"></span></div>`;
viewer.append(pull);
const pullEls = {
  rarity: pull.querySelector(".pull-rarity"),
  value: pull.querySelector(".pull-value"),
  cost: pull.querySelector(".pull-cost"),
  pnl: pull.querySelector(".pull-pnl"),
  roi: pull.querySelector(".pull-roi"),
  total: pull.querySelector(".pull-total"),
  step: pull.querySelector(".pull-step"),
  card: pull.querySelector(".pull-card"),
};
const TROPHY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zm0 2H5v1.5A3.5 3.5 0 0 0 8.5 11M16 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 13v4m-4 3h8m-6.5 0 .5-3h4l.5 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const hud = document.createElement("div");
hud.className = "hud";
hud.hidden = true;
hud.innerHTML = `
  <div><small>Rips</small><b class="hud-packs"></b></div>
  <div><small>Spent</small><b class="hud-spent"></b></div>
  <div><small>PnL</small><b class="hud-pnl"></b></div>
  <div><small>ROI</small><b class="hud-roi"></b></div>
  <button type="button" class="hud-board" aria-label="Leaderboard" hidden>${TROPHY}<span>Board</span></button>`;
document.body.append(hud);
const hudEls = {
  packs: hud.querySelector(".hud-packs"),
  spent: hud.querySelector(".hud-spent"),
  pnl: hud.querySelector(".hud-pnl"),
  roi: hud.querySelector(".hud-roi"),
  board: hud.querySelector(".hud-board"),
};

function roiText(pnl, cost) {
  if (!cost) return "0%";
  const roi = (pnl / cost) * 100;
  return `${roi >= 0 ? "+" : ""}${roi.toFixed(Math.abs(roi) < 1000 ? 1 : 0)}%`;
}

function updateHud() {
  if (!game) {
    hud.hidden = true;
    return;
  }
  const pnl = run.value - run.spent;
  hudEls.packs.textContent = `${run.packs}/${RUN_SIZE}`;
  hudEls.spent.textContent = money(run.spent);
  hudEls.pnl.textContent = money(pnl, true);
  hudEls.roi.textContent = roiText(pnl, run.spent);
  [hudEls.pnl, hudEls.roi].forEach((el) => {
    el.classList.toggle("up", pnl > 0);
    el.classList.toggle("down", pnl < 0);
  });
  hud.hidden = false;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitFont(ctx, text, maxWidth, size, family) {
  let px = size;
  ctx.font = `800 ${px}px ${family}`;
  while (px > 12 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `800 ${px}px ${family}`;
  }
  return px;
}

/* 9:16 story-sized card (1080x1920) built for iMessage / WhatsApp / Stories.
   Everything stacks top-to-bottom in its own row: no text over the photo. */
async function shareImage(session) {
  const W = 1080;
  const H = 1920;
  const PAD = 90;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const MONT = "Montserrat, system-ui, sans-serif";
  await Promise.all([
    document.fonts.load('120px "Pokemon Solid"'),
    document.fonts.load("800 40px Montserrat"),
  ]).catch(() => {});

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0b1230");
  bg.addColorStop(1, "#05070f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  try {
    const art = await loadImage("/packs/pack-art.webp");
    const k = Math.max(W / art.naturalWidth, H / art.naturalHeight);
    const aw = art.naturalWidth * k;
    const ah = art.naturalHeight * k;
    ctx.globalAlpha = 0.45;
    ctx.drawImage(art, (W - aw) / 2, (H - ah) / 2, aw, ah);
    ctx.globalAlpha = 1;
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, "rgba(8,8,24,0.6)");
    veil.addColorStop(0.5, "rgba(8,8,24,0.62)");
    veil.addColorStop(1, "rgba(5,5,14,0.96)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
  } catch (error) {
    /* plain background */
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";

  /* Header: kept below the status bar / story chrome */
  const logoY = 250;
  let logoPx = 150;
  ctx.font = `${logoPx}px "Pokemon Solid", "Luckiest Guy", sans-serif`;
  while (logoPx > 60 && ctx.measureText(PACK_NAME).width > W - 200) {
    logoPx -= 4;
    ctx.font = `${logoPx}px "Pokemon Solid", "Luckiest Guy", sans-serif`;
  }
  ctx.lineWidth = 30;
  ctx.strokeStyle = "#172f78";
  ctx.strokeText(PACK_NAME, W / 2, logoY);
  ctx.lineWidth = 16;
  ctx.strokeStyle = "#2a54b8";
  ctx.strokeText(PACK_NAME, W / 2, logoY);
  ctx.fillStyle = "#ffcb05";
  ctx.fillText(PACK_NAME, W / 2, logoY);
  ctx.font = `800 32px ${MONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText("P A C K   R I P   S E S S I O N", W / 2, logoY + 104);

  /* Load the best pull first so the layout can be measured */
  const best = session.best;
  let img = null;
  if (best) {
    img = await loadImage(photoUrl(best.src.replace("/photos/wall/", "/photos/images/"))).catch(() => null);
  }
  const LABEL = 60;
  const META = best ? 290 : 0;
  const chh = 150;
  const gap = 24;
  const STATS = 2 * chh + gap;
  const areaTop = logoY + 160;
  const areaBot = H - 210;
  const maxW = W - PAD * 2 - 20;
  const maxH = Math.min(760, areaBot - areaTop - LABEL - 40 - META - STATS);
  let pw = 0;
  let ph = 0;
  if (img) {
    const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    pw = img.naturalWidth * k;
    ph = img.naturalHeight * k;
  }
  const PHOTO = img ? ph + 40 : 0;
  const blockH = (best ? LABEL : 0) + PHOTO + META + STATS;
  let y = areaTop + Math.max(0, (areaBot - areaTop - blockH) / 2);

  if (best) {
    ctx.font = `800 30px ${MONT}`;
    ctx.fillStyle = "#ffd23f";
    ctx.fillText("★  BEST PULL  ★", W / 2, y + 30);
    y += LABEL;
  }

  if (img) {
    const x = (W - pw) / 2;
    const py = y + 10;
    const glow = ctx.createRadialGradient(W / 2, py + ph / 2, 40, W / 2, py + ph / 2, Math.max(pw, ph));
    glow.addColorStop(0, "rgba(255,190,60,0.35)");
    glow.addColorStop(1, "rgba(255,190,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.shadowColor = "rgba(255,200,60,0.7)";
    ctx.shadowBlur = 60;
    roundRect(ctx, x - 12, py - 12, pw + 24, ph + 24, 28);
    const gold = ctx.createLinearGradient(x, py, x + pw, py + ph);
    gold.addColorStop(0, "#fff3b0");
    gold.addColorStop(0.5, "#f2c443");
    gold.addColorStop(1, "#c98d16");
    ctx.fillStyle = gold;
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, x, py, pw, ph, 18);
    ctx.clip();
    ctx.drawImage(img, x, py, pw, ph);
    ctx.restore();
    y += PHOTO;
  }

  if (best) {
    /* rarity pill */
    const rarity = best.rarity.toUpperCase();
    ctx.font = `800 30px ${MONT}`;
    const rw = ctx.measureText(rarity).width + 64;
    const ry = y + 24;
    roundRect(ctx, (W - rw) / 2, ry, rw, 58, 29);
    ctx.fillStyle = "rgba(255,210,63,0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,210,63,0.7)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(rarity, W / 2, ry + 40);
    /* pulled value */
    const value = money(best.value);
    fitFont(ctx, value, W - PAD * 2, 112, MONT);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(255,200,60,0.55)";
    ctx.shadowBlur = 30;
    ctx.fillText(value, W / 2, ry + 172);
    ctx.shadowBlur = 0;
    /* context line */
    const mult = best.cost ? best.value / best.cost : 0;
    const sub = `from a ${money(best.cost)} pack  ·  ${mult.toFixed(1)}x`;
    fitFont(ctx, sub, W - PAD * 2, 34, MONT);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(sub, W / 2, ry + 232);
    y += META;
  }

  /* Session stats: 2x2 panels */
  const pnl = session.value - session.spent;
  const tone = pnl >= 0 ? "#4ade80" : "#f87171";
  const stats = [
    ["PACKS RIPPED", String(session.packs), "#ffffff"],
    ["TOTAL SPENT", money(session.spent), "#ffffff"],
    ["PNL", money(pnl, true), tone],
    ["ROI", roiText(pnl, session.spent), tone],
  ];
  const cw = (W - PAD * 2 - gap) / 2;
  stats.forEach(([label, value, color], i) => {
    const cx = PAD + (i % 2) * (cw + gap);
    const cy = y + Math.floor(i / 2) * (chh + gap);
    roundRect(ctx, cx, cy, cw, chh, 24);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `800 24px ${MONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText(label, cx + cw / 2, cy + 48);
    fitFont(ctx, value, cw - 40, 64, MONT);
    ctx.fillStyle = color;
    ctx.fillText(value, cx + cw / 2, cy + 120);
  });

  /* Footer */
  ctx.font = `800 26px ${MONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(best && best.no ? `${SET_NAME.toUpperCase()}  ·  CARD #${best.no}/${best.of}` : SET_NAME.toUpperCase(), W / 2, H - 150);
  ctx.font = `800 40px ${MONT}`;
  ctx.fillStyle = "#ffcb05";
  ctx.fillText(`RIP YOUR OWN AT ${SITE.toUpperCase()}`, W / 2, H - 92);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function shareRun(button) {
  const session = run;
  if (!session.packs) return;
  button.disabled = true;
  try {
    const blob = await shareImage(session);
    if (!blob) return;
    const pnl = session.value - session.spent;
    const text = `I ripped ${session.packs} ${PACK_NAME} pack${session.packs === 1 ? "" : "s"}: ${money(pnl, true)} PnL (${roiText(pnl, session.spent)} ROI). Best pull ${money(session.best ? session.best.value : 0)}.`;
    const file = new File([blob], "pack-ripz-pnl.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: PACK_NAME, text: `${text} ${location.origin}` });
    } else {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "pack-ripz-pnl.png";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  } catch (error) {
    /* share sheet dismissed */
  } finally {
    button.disabled = false;
  }
}

/* The board: run results (post your name), the daily / weekly / all-time leaderboard, play again. */
const PERIOD_NAMES = { day: "today", week: "this week", all: "all-time" };
const board = document.createElement("dialog");
board.className = "board";
board.setAttribute("aria-labelledby", "board-title");
board.innerHTML = `
  <div class="board-card" tabindex="-1" autofocus>
    <button type="button" class="board-x" aria-label="Close">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    </button>
    <section class="board-result">
      <p class="board-kicker">${RUN_SIZE} packs ripped</p>
      <div class="board-score">
        <div><small>ROI</small><b class="br-roi"></b></div>
        <div><small>PnL</small><b class="br-pnl"></b></div>
        <div><small>Spent</small><b class="br-spent"></b></div>
      </div>
      <p class="board-best"></p>
      <form class="board-form">
        <input name="name" maxlength="16" placeholder="Your name" autocomplete="nickname" aria-label="Your name" required />
        <button type="submit">Post score</button>
      </form>
      <p class="board-note" aria-live="polite"></p>
    </section>
    <h2 id="board-title">${TROPHY}Leaderboard <span>by ROI</span></h2>
    <div class="board-tabs" role="group" aria-label="Period">
      <button type="button" data-period="day">Daily</button>
      <button type="button" data-period="week">Weekly</button>
      <button type="button" data-period="all">All-time</button>
    </div>
    <ol class="board-list"></ol>
    <div class="board-actions">
      <button type="button" class="board-share">Share</button>
      <button type="button" class="board-again">Play again</button>
    </div>
  </div>`;
document.body.append(board);
const boardEls = {
  result: board.querySelector(".board-result"),
  roi: board.querySelector(".br-roi"),
  pnl: board.querySelector(".br-pnl"),
  spent: board.querySelector(".br-spent"),
  best: board.querySelector(".board-best"),
  form: board.querySelector(".board-form"),
  name: board.querySelector(".board-form input"),
  post: board.querySelector(".board-form button"),
  note: board.querySelector(".board-note"),
  tabs: board.querySelectorAll(".board-tabs button"),
  list: board.querySelector(".board-list"),
  actions: board.querySelector(".board-actions"),
  share: board.querySelector(".board-share"),
  again: board.querySelector(".board-again"),
};
let boardPeriod = "day";
let boardToken = 0;

/* Is the leaderboard API here? On a plain static host it isn't: runs roll in the browser, and the
   results screen shows the score, Share and Play again without a board. */
let boardOn = false;
const boardCheck = api("leaderboard?period=day")
  .then(() => {
    boardOn = true;
  })
  .catch(() => {})
  .then(() => {
    hudEls.board.hidden = !boardOn;
    board.classList.toggle("no-board", !boardOn);
  });

function runDone() {
  return run.packs >= RUN_SIZE;
}

function boardRow(row) {
  const item = document.createElement("li");
  item.classList.toggle("is-me", Boolean(row.me));
  const rank = document.createElement("span");
  rank.className = "bl-rank";
  rank.textContent = String(row.rank);
  const name = document.createElement("span");
  name.className = "bl-name";
  name.textContent = row.name;
  const sub = document.createElement("small");
  sub.textContent = `${money(row.pnl, true)} on ${money(row.spent)}${row.best ? ` · best ${row.best.rarity}` : ""}`;
  name.append(sub);
  const roi = document.createElement("b");
  roi.className = `bl-roi ${row.roi > 0 ? "up" : row.roi < 0 ? "down" : ""}`;
  roi.textContent = roiText(row.roi, 1);
  item.append(rank, name, roi);
  return item;
}

async function loadBoard(period) {
  boardPeriod = period;
  boardEls.tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.period === period)));
  const token = (boardToken += 1);
  boardEls.list.setAttribute("aria-busy", "true");
  let data;
  try {
    const me = run.posted && run.id ? `&me=${encodeURIComponent(run.id)}` : "";
    data = await api(`leaderboard?period=${period}${me}`);
  } catch (error) {
    data = null;
  }
  if (token !== boardToken) return;
  boardEls.list.removeAttribute("aria-busy");
  boardEls.list.replaceChildren();
  if (!data) {
    boardEls.list.innerHTML = `<li class="bl-empty">The leaderboard didn’t load.</li>`;
    return;
  }
  if (!data.rows.length) {
    boardEls.list.innerHTML = `<li class="bl-empty">No runs ${PERIOD_NAMES[period]} yet. Be the first.</li>`;
    return;
  }
  data.rows.forEach((row) => boardEls.list.append(boardRow(row)));
  if (data.me) {
    const gap = document.createElement("li");
    gap.className = "bl-gap";
    gap.setAttribute("aria-hidden", "true");
    gap.textContent = "···";
    boardEls.list.append(gap, boardRow(data.me));
  }
}

function rankNote(ranks) {
  return `You’re #${ranks.day} today, #${ranks.week} this week and #${ranks.all} all-time.`;
}

function fillResult() {
  const pnl = run.value - run.spent;
  setSigned(boardEls.roi, pnl, roiText(pnl, run.spent));
  setSigned(boardEls.pnl, pnl, money(pnl, true));
  boardEls.spent.textContent = money(run.spent);
  boardEls.best.textContent = run.best ? `Best pull: ${money(run.best.value)} ${run.best.rarity} from a ${money(run.best.cost)} pack` : "";
  boardEls.form.hidden = Boolean(!boardOn || run.offline || run.posted);
  boardEls.post.disabled = false;
  if (run.posted) boardEls.note.textContent = rankNote(run.posted.ranks);
  else if (run.offline && boardOn) boardEls.note.textContent = "This run couldn’t reach the leaderboard, so it isn’t ranked.";
  else boardEls.note.textContent = "";
  if (!boardEls.name.value) {
    try {
      boardEls.name.value = localStorage.getItem(NAME_KEY) || "";
    } catch (error) {}
  }
}

/* results: true after a finished run (score, name, play again); false just shows the board. */
function openBoard(results) {
  const showResults = Boolean(results) && runDone();
  board.classList.toggle("has-result", showResults);
  boardEls.result.hidden = !showResults;
  boardEls.actions.hidden = !showResults;
  if (showResults) fillResult();
  if (!board.open) board.showModal();
  /* type a name straight away on desktop; on phones don't pop the keyboard over the score */
  if (showResults && !boardEls.form.hidden && finePointer) boardEls.name.focus();
  if (boardOn) loadBoard(boardPeriod);
}

function openResults() {
  runQueue.then(() => {
    if (runDone()) openBoard(true);
  });
}

boardEls.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = boardEls.name.value.replace(/\s+/g, " ").trim();
  if (!name || !run.id || run.posted) return;
  boardEls.post.disabled = true;
  boardEls.note.textContent = "Posting…";
  try {
    const data = await api("finish", { id: run.id, name });
    run.posted = { name: data.name, ranks: data.ranks };
    saveRun();
    try {
      localStorage.setItem(NAME_KEY, data.name);
    } catch (error) {}
    fillResult();
    loadBoard(boardPeriod);
  } catch (error) {
    boardEls.post.disabled = false;
    boardEls.note.textContent =
      error.data && error.data.error === "bad-name"
        ? "Pick another name: up to 16 letters, numbers and spaces."
        : "That didn’t post. Try again.";
  }
});

boardEls.tabs.forEach((tab) => tab.addEventListener("click", () => loadBoard(tab.dataset.period)));
board.querySelector(".board-x").addEventListener("click", () => board.close());
board.addEventListener("click", (event) => {
  if (event.target === board) board.close();
});
boardEls.share.addEventListener("click", () => shareRun(boardEls.share));
boardEls.again.addEventListener("click", () => {
  run = newRun();
  runQueue = Promise.resolve();
  saveRun();
  updateHud();
  board.close();
});
hudEls.board.addEventListener("click", (event) => {
  event.stopPropagation();
  openBoard(runDone());
});

/* Until GAME_OPTION_FROM (set in index.html) the site is the pack game only, with no toggle. From then
   on it opens as the plain photo helix, and "I'm feeling lucky" turns on prices, pack rips, the HUD
   and the corner links. */
const GAME_ONLY = Date.now() < GAME_OPTION_FROM.getTime();
const GAME_KEY = "packripz:game";
const gameButton = document.getElementById("game-toggle");
const gameLabel = document.getElementById("game-label");
let game = GAME_ONLY;
if (!GAME_ONLY) {
  try {
    game = localStorage.getItem(GAME_KEY) === "on";
  } catch (error) {}
}

function setGame(on) {
  game = on;
  document.documentElement.classList.toggle("is-game", on);
  gameButton.setAttribute("aria-pressed", String(on));
  gameLabel.textContent = on ? "Back to normal" : "I'm feeling lucky";
  if (!GAME_ONLY) {
    try {
      localStorage.setItem(GAME_KEY, on ? "on" : "off");
    } catch (error) {}
  }
  updateHud();
}

if (!GAME_ONLY) gameButton.addEventListener("click", () => setGame(!game));
setGame(game);

let pullResult = null;
let pullRaf = 0;
let hitGlow = null;

function hidePull() {
  cancelAnimationFrame(pullRaf);
  if (hitGlow) {
    hitGlow.cancel();
    hitGlow = null;
  }
  pull.hidden = true;
}

function setSigned(el, value, text) {
  el.textContent = text;
  el.classList.toggle("up", value > 0);
  el.classList.toggle("down", value < 0);
}

function showPull() {
  const result = pullResult;
  if (!result || !state.zoom) return;
  if (result.value == null) {
    /* the server's roll hasn't come back yet */
    result.ready.then(() => {
      if (pullResult === result && rip.phase === "idle") showPull();
    });
    return;
  }
  const left = parseFloat(viewerImg.style.left);
  const top = parseFloat(viewerImg.style.top);
  const width = parseFloat(viewerImg.style.width);
  const height = parseFloat(viewerImg.style.height);
  pull.style.left = `${left}px`;
  pull.style.width = `${width}px`;
  pull.style.bottom = `${state.height - (top + height)}px`;
  pull.style.fontSize = `${clamp(width * 0.032, 11, 17).toFixed(1)}px`;
  pull.dataset.rarity = result.rarity.toLowerCase().replace(/\s+/g, "-");
  pull.classList.toggle("is-hit", result.mult >= 3);
  pullEls.rarity.textContent = result.rarity;
  pullEls.cost.textContent = money(result.cost);
  const pad = String(result.photo.of || 0).length;
  pullEls.card.textContent = result.photo.no
    ? `${SET_NAME} · #${String(result.photo.no).padStart(pad, "0")}/${result.photo.of}`
    : SET_NAME;
  const pnl = result.value - result.cost;
  setSigned(pullEls.pnl, pnl, money(pnl, true));
  const roi = (pnl / result.cost) * 100;
  setSigned(pullEls.roi, roi, `${roi >= 0 ? "+" : ""}${roi.toFixed(roi > -100 && Math.abs(roi) < 1000 ? 1 : 0)}%`);
  const total = result.session.value - result.session.spent;
  setSigned(pullEls.total, total, money(total, true));
  pullEls.step.textContent = result.n >= RUN_SIZE ? `Rip ${result.n}/${RUN_SIZE} · tap for results` : `Rip ${result.n}/${RUN_SIZE}`;
  pull.hidden = false;
  cancelAnimationFrame(pullRaf);
  if (!reduced && result.mult >= 3) {
    hitGlow = viewerImg.animate(
      [
        { boxShadow: "0 0 0 0 rgb(255 210 63 / 0), 0 24px 70px var(--shadow)" },
        { boxShadow: "0 0 0 4px rgb(255 210 63 / 1), 0 0 90px 20px rgb(255 190 40 / 0.75)", offset: 0.3 },
        { boxShadow: "0 0 0 2px rgb(255 210 63 / 0.8), 0 0 40px 6px rgb(255 190 40 / 0.35)" },
      ],
      { duration: 1400, easing: "ease-out", fill: "forwards" },
    );
  }
  if (reduced) {
    pullEls.value.textContent = money(result.value);
    return;
  }
  const start = performance.now();
  const duration = result.mult >= 3 ? 900 : 550;
  const tick = (now) => {
    const k = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - k, 3);
    pullEls.value.textContent = money(k < 1 ? Math.round(result.value * eased * 100) / 100 : result.value);
    if (k < 1) pullRaf = requestAnimationFrame(tick);
  };
  pullRaf = requestAnimationFrame(tick);
  pull.animate(
    [
      { opacity: 0, transform: "translateY(12px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
    { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
  );
}

function openZoom(index) {
  const photo = photoAt(index);
  if (!photo) return;
  if (game && run.started >= RUN_SIZE) {
    openResults();
    return;
  }
  const from = cardBox(index);
  if (!from) return;
  dropZoomAnim();
  cancelStep();
  openStamp = performance.now();
  state.zoomClosing = false;
  state.zoom = true;
  state.zoomIndex = index;
  coast = 0;
  hidePull();
  pullResult = game ? startPull(photo) : null;
  const to = fittedBox(photo.w || state.cardW, photo.h || state.cardH);
  const fromT = flightTransform(from, to);
  const rest = REST;
  layoutViewer(to);
  viewerImg.style.transform = fromT;
  setViewerSource(photo);
  viewer.hidden = false;
  syncNav();
  markSource(true);
  document.documentElement.classList.add("is-zoomed");
  cursorEl.hidden = true;
  if (reduced) {
    viewerImg.style.transform = rest;
    viewer.classList.add("is-open");
    if (pullResult) showPull();
    return;
  }
  zoomDir = "open";
  viewer.classList.add("is-open");
  if (!game) {
    zoomAnim = viewerImg.animate([{ transform: fromT }, { transform: rest }], {
      duration: 400,
      easing: ZOOM_EASE,
      fill: "both",
    });
    zoomAnim.onfinish = () => {
      if (zoomDir === "close") {
        finishClose();
        return;
      }
      viewerImg.style.transform = rest;
      dropZoomAnim();
    };
    return;
  }
  const list = activePhotos();
  ripPack(photo, from, to, list.indexOf(photo) + 1, list.length, pullResult.cost);
}

function closeZoom() {
  if (!state.zoom || state.zoomClosing) return;
  endPack();
  hidePull();
  cancelStep();
  const from = cardBox(state.zoomIndex);
  document.documentElement.classList.remove("is-zoomed");
  viewer.classList.remove("is-open");
  if (!from || reduced) {
    finishClose();
    return;
  }
  state.zoomClosing = true;
  zoomDir = "close";
  if (zoomAnim && zoomAnim.playState === "running") {
    zoomAnim.reverse();
    return;
  }
  const to = {
    left: parseFloat(viewerImg.style.left),
    top: parseFloat(viewerImg.style.top),
    width: parseFloat(viewerImg.style.width),
    height: parseFloat(viewerImg.style.height),
  };
  const backT = flightTransform(from, to);
  const current = getComputedStyle(viewerImg).transform;
  viewerImg.style.transform = current === "none" ? REST : current;
  dropZoomAnim();
  zoomAnim = viewerImg.animate(
    [{ transform: viewerImg.style.transform }, { transform: backT }],
    { duration: 340, easing: ZOOM_EASE, fill: "both" },
  );
  zoomAnim.onfinish = () => {
    if (zoomDir === "close") finishClose();
  };
}

viewerImg.addEventListener("error", () => {
  const fallback = viewerImg.dataset.fallback;
  if (!fallback || viewerImg.dataset.usedFallback === "1") return;
  viewerImg.dataset.usedFallback = "1";
  viewerImg.src = fallback;
});

let swipe = null;
let blockClose = false;

viewerPrev.addEventListener("click", (event) => {
  event.stopPropagation();
  stepZoom(-1);
});
viewerNext.addEventListener("click", (event) => {
  event.stopPropagation();
  stepZoom(1);
});

viewer.addEventListener("pointerdown", (event) => {
  if (!state.zoom || state.zoomClosing || event.button !== 0) return;
  if (ripDown(event)) return;
  if (event.target.closest && event.target.closest(".viewer-nav")) return;
  swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    viewer.setPointerCapture(event.pointerId);
  } catch (error) {
    /* capture can fail on a stale pointer */
  }
});

function endSwipe(event) {
  if (!swipe || event.pointerId !== swipe.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.hypot(dx, dy) > 10) blockClose = true;
  if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) stepZoom(dx < 0 ? 1 : -1);
}

viewer.addEventListener("pointerup", endSwipe);
viewer.addEventListener("pointercancel", (event) => {
  if (swipe && event.pointerId === swipe.id) swipe = null;
});

viewer.addEventListener("click", (event) => {
  if (rip.click || rip.phase !== "idle") {
    rip.click = false;
    return;
  }
  if (blockClose) {
    blockClose = false;
    return;
  }
  if (event.target.closest && event.target.closest(".viewer-nav")) return;
  if (performance.now() - openStamp < 320) return;
  closeZoom();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeZoom();
    return;
  }
  if (!state.zoom) return;
  if (rip.phase !== "idle" && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    finishRip();
    return;
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    stepZoom(1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    stepZoom(-1);
  }
});

const press = { active: false, x: 0, y: 0, index: null, moved: false };

function noteSample() {
  const t = performance.now();
  samples.push({ t, scroll: state.scroll });
  while (samples.length && t - samples[0].t > 100) samples.shift();
}

function releaseVelocity() {
  const t = performance.now();
  while (samples.length && t - samples[0].t > 90) samples.shift();
  if (samples.length < 2) return 0;
  const a = samples[0];
  const b = samples[samples.length - 1];
  const dt = (b.t - a.t) / 1000;
  if (dt < 0.012) return 0;
  return clamp((b.scroll - a.scroll) / dt - state.baseSpeed, -COAST_CAP, COAST_CAP);
}

function endPress() {
  if (!press.active) return;
  if (!press.moved && press.index != null) openZoom(press.index);
  else if (press.moved) coast = releaseVelocity();
  press.active = false;
  pointer.drag = false;
  samples.length = 0;
}

window.addEventListener("pointermove", (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.overChrome = onChrome(event.target);
  pointer.inside = !pointer.overChrome && !state.zoom;
  if (!press.active) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
    press.moved = true;
    pointer.drag = true;
  }
  if (!pointer.drag) return;
  const dy = event.clientY - pointer.lastY;
  pointer.lastY = event.clientY;
  state.scroll += -dy / state.metrics.pitch;
  noteSample();
});

window.addEventListener("pointerdown", (event) => {
  if (state.zoom || onChrome(event.target) || event.button !== 0) return;
  press.active = true;
  press.moved = false;
  press.x = event.clientX;
  press.y = event.clientY;
  press.index = null;
  pointer.lastY = event.clientY;
  coast = 0;
  samples.length = 0;
  noteSample();
  try {
    stage.setPointerCapture(event.pointerId);
  } catch (error) {
    /* capture can fail on a stale pointer */
  }
  const cardEl = event.target.closest && event.target.closest(".card");
  if (!cardEl) return;
  const found = cards.find((card) => card.el === cardEl);
  press.index = found ? found.index : null;
});

window.addEventListener("pointerup", endPress);
window.addEventListener("pointercancel", endPress);

window.addEventListener("pointerleave", () => {
  pointer.inside = false;
});

window.addEventListener(
  "wheel",
  (event) => {
    if (state.zoom || onChrome(event.target)) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? state.height : 1;
    const cardsMoved = (event.deltaY * unit) / Math.max(state.metrics.pitch, 1);
    const now = performance.now();
    const dt = clamp((now - lastWheelT) / 1000, 0.008, 0.04);
    lastWheelT = now;
    state.scroll += cardsMoved;
    const inst = cardsMoved / dt;
    coast = clamp((inst - state.baseSpeed) * 0.45, -COAST_CAP, COAST_CAP);
    wheelUntil = now + 80;
    noteSample();
  },
  { passive: false },
);

window.addEventListener("resize", measure);
document.addEventListener("visibilitychange", () => {
  last = performance.now();
});

fetch("/photos/wall.json")
  .then((response) => {
    if (!response.ok) throw new Error("photos");
    return response.json();
  })
  .then((photos) => {
    photos.forEach((photo, i) => {
      photo.no = i + 1;
      photo.of = photos.length;
      const landscape = photo.w >= photo.h;
      state.photos[landscape ? "landscape" : "portrait"].push(photo);
    });
    measure();
    requestAnimationFrame(frame);
  })
  .catch(() => {
    statusEl.textContent = "Photos didn’t load.";
  });
