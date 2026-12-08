// Pack runs: rip 5 packs, post your ROI, land on a daily / weekly / all-time board.
// The server rolls every pull (lib/economy.js), so a posted score is what was actually ripped.
import { rollPull } from "./economy.js";

export const RUN_SIZE = 5;
export const RUNS_PER_HOUR = 40;
const BOARD_SIZE = 10;
const HOUR = 3600e3;
export const PERIODS = { day: 24 * HOUR, week: 7 * 24 * HOUR, all: null };

// Without a D1 database bound as DB (see the README) there's no leaderboard: the page then
// rolls rips in the browser and skips the board.
const NO_BOARD = () => json({ error: "no-leaderboard" }, 404);

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function changes(result) {
  return result?.meta?.changes ?? result?.changes ?? 0;
}

async function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`packripz:${ip}`));
  return [...new Uint8Array(bytes).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The photo wall, so a pull is only ever for a real photo (its price comes from its path).
let wall = null;
async function findPhoto(env, request, src) {
  if (!wall) {
    const res = await env.ASSETS.fetch(new Request(new URL("/photos/wall.json", request.url)));
    if (!res.ok) throw new Error("wall");
    wall = new Map((await res.json()).map((photo) => [photo.src, photo]));
  }
  return wall.get(src) || null;
}

// Names: 1-16 letters, digits, spaces and a little punctuation; nothing hateful.
const BLOCKED = ["nigger", "nigga", "faggot", "fag", "retard", "kike", "spic", "chink", "tranny", "hitler", "nazi", "rape", "cunt"];
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };
export function cleanName(raw) {
  const name = String(raw ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!name || [...name].length > 16) return null;
  if (!/^[\p{L}\p{N} ._'!?&-]+$/u.test(name)) return null;
  const flat = name.toLowerCase().replace(/[0134578@$!]/g, (c) => LEET[c] || c).replace(/[^a-z]/g, "");
  if (BLOCKED.some((word) => flat.includes(word))) return null;
  return name;
}

// POST /packs/api/run -> {id}
export async function startRun({ request, env }) {
  if (!env.DB) return NO_BOARD();
  const ip = await ipHash(request);
  const now = Date.now();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM runs WHERE ip = ? AND started_at > ?")
    .bind(ip, now - HOUR)
    .first();
  if ((recent?.n || 0) >= RUNS_PER_HOUR) return json({ error: "slow-down" }, 429);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO runs (id, ip, started_at) VALUES (?, ?, ?)").bind(id, ip, now).run();
  return json({ id, size: RUN_SIZE });
}

// POST /packs/api/rip {id, src} -> {cost, value, rarity, rips, spent, value_total}
export async function ripPack({ request, env }, random = Math.random) {
  if (!env.DB) return NO_BOARD();
  const { id, src } = await readBody(request);
  if (typeof id !== "string" || typeof src !== "string") return json({ error: "bad-request" }, 400);
  let photo;
  try {
    photo = await findPhoto(env, request, src);
  } catch {
    return json({ error: "photos-down" }, 503);
  }
  if (!photo) return json({ error: "unknown-photo" }, 400);
  const pull = rollPull(photo, random);
  // One statement, guarded on rips < 5, so two rips at once can't make a 6th.
  const result = await env.DB.prepare(
    `UPDATE runs SET
       rips = rips + 1, spent = spent + ?1, value = value + ?2,
       best_rarity = CASE WHEN best_value IS NULL OR ?2 > best_value THEN ?3 ELSE best_rarity END,
       best_value = CASE WHEN best_value IS NULL OR ?2 > best_value THEN ?2 ELSE best_value END
     WHERE id = ?4 AND rips < ?5 AND finished_at IS NULL`,
  )
    .bind(pull.cost, pull.value, pull.rarity, id, RUN_SIZE)
    .run();
  if (!changes(result)) return json({ error: "run-over" }, 409);
  const run = await env.DB.prepare("SELECT rips, spent, value FROM runs WHERE id = ?").bind(id).first();
  return json({ ...pull, rips: run.rips, spent: run.spent, total: run.value });
}

// POST /packs/api/finish {id, name} -> {roi, ranks: {day, week, all}}
export async function finishRun({ request, env }) {
  if (!env.DB) return NO_BOARD();
  const { id, name: raw } = await readBody(request);
  if (typeof id !== "string") return json({ error: "bad-request" }, 400);
  const name = cleanName(raw);
  if (!name) return json({ error: "bad-name" }, 400);
  const now = Date.now();
  const result = await env.DB.prepare(
    `UPDATE runs SET name = ?1, roi = (value - spent) / spent, finished_at = ?2
     WHERE id = ?3 AND rips = ?4 AND finished_at IS NULL`,
  )
    .bind(name, now, id, RUN_SIZE)
    .run();
  if (!changes(result)) return json({ error: "cannot-post" }, 409);
  const run = await env.DB.prepare("SELECT roi, finished_at FROM runs WHERE id = ?").bind(id).first();
  const ranks = {};
  for (const period of Object.keys(PERIODS)) ranks[period] = await rankOf(env, run, period, now);
  return json({ name, roi: run.roi, ranks });
}

function since(period, now) {
  const span = PERIODS[period];
  return span ? now - span : 0;
}

async function rankOf(env, run, period, now) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM runs
     WHERE finished_at IS NOT NULL AND finished_at > ?1 AND (roi > ?2 OR (roi = ?2 AND finished_at < ?3))`,
  )
    .bind(since(period, now), run.roi, run.finished_at)
    .first();
  return (row?.n || 0) + 1;
}

function boardRow(row, rank, me) {
  return {
    rank,
    name: row.name,
    roi: row.roi,
    pnl: Math.round((row.value - row.spent) * 100) / 100,
    spent: row.spent,
    best: row.best_value == null ? null : { value: row.best_value, rarity: row.best_rarity },
    me: row.id === me || undefined,
  };
}

// GET /packs/api/leaderboard?period=day|week|all&me=<run id> -> {period, rows, me}
export async function leaderboard({ request, env }) {
  if (!env.DB) return NO_BOARD();
  const url = new URL(request.url);
  const period = url.searchParams.get("period") || "day";
  if (!(period in PERIODS)) return json({ error: "bad-period" }, 400);
  const me = url.searchParams.get("me") || "";
  const now = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT id, name, roi, spent, value, best_value, best_rarity FROM runs
     WHERE finished_at IS NOT NULL AND finished_at > ?1
     ORDER BY roi DESC, finished_at ASC LIMIT ?2`,
  )
    .bind(since(period, now), BOARD_SIZE)
    .all();
  const rows = results.map((row, i) => boardRow(row, i + 1, me));
  let mine = null;
  if (me && !rows.some((row) => row.me)) {
    const run = await env.DB.prepare(
      "SELECT id, name, roi, spent, value, best_value, best_rarity, finished_at FROM runs WHERE id = ? AND finished_at > ?",
    )
      .bind(me, since(period, now))
      .first();
    if (run && run.name) mine = boardRow(run, await rankOf(env, run, period, now), me);
  }
  return json({ period, rows, me: mine });
}
