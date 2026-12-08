import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as economy from "../lib/economy.js";
import { startRun, ripPack, finishRun, leaderboard, cleanName, RUN_SIZE, RUNS_PER_HOUR } from "../lib/runs.js";

const WALL = JSON.parse(readFileSync(new URL("../site/photos/wall.json", import.meta.url), "utf8"));

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_runs.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes) } };
    },
  });
  return { db, prepare: (sql) => stmt(sql) };
}

let env;
beforeEach(() => {
  env = {
    DB: fakeD1(),
    ASSETS: { fetch: async () => new Response(JSON.stringify(WALL)) },
  };
});

const post = (path, body, ip = "1.2.3.4") =>
  new Request(`https://example.com/packs/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify(body),
  });
const get = (qs) => new Request(`https://example.com/packs/api/leaderboard?${qs}`);
const call = async (fn, request, ...rest) => {
  const res = await fn({ request, env }, ...rest);
  return { status: res.status, body: await res.json() };
};

async function playRun(name, random, ip) {
  const { body } = await call(startRun, post("run", {}, ip));
  for (let i = 0; i < RUN_SIZE; i += 1) await call(ripPack, post("rip", { id: body.id, src: WALL[i].src }), random);
  if (name) await call(finishRun, post("finish", { id: body.id, name }));
  return body.id;
}

test("server odds match the browser's site/packs/economy.js", () => {
  const ctx = { location: { host: "" } };
  vm.createContext(ctx);
  vm.runInContext(
    readFileSync(new URL("../site/packs/economy.js", import.meta.url), "utf8") +
      "\nthis.out = { PRICE_TIERS, PULL_ODDS, packPrice };",
    ctx,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.out.PRICE_TIERS)), economy.PRICE_TIERS);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.out.PULL_ODDS)), economy.PULL_ODDS);
  for (const photo of WALL) assert.equal(ctx.out.packPrice({ ...photo }), economy.packPrice(photo.src));
});

test("a run is 5 server-rolled rips, then it can be posted once", async () => {
  const { body: run } = await call(startRun, post("run", {}));
  let last;
  for (let i = 0; i < RUN_SIZE; i += 1) {
    last = await call(ripPack, post("rip", { id: run.id, src: WALL[i].src }), () => 0.5);
    assert.equal(last.status, 200);
    assert.equal(last.body.cost, economy.packPrice(WALL[i].src));
    assert.equal(last.body.rips, i + 1);
  }
  assert.equal((await call(ripPack, post("rip", { id: run.id, src: WALL[0].src }))).status, 409);
  const done = await call(finishRun, post("finish", { id: run.id, name: "  Sam  " }));
  assert.equal(done.status, 200);
  assert.equal(done.body.name, "Sam");
  assert.deepEqual(done.body.ranks, { day: 1, week: 1, all: 1 });
  assert.ok(Math.abs(done.body.roi - (last.body.total - last.body.spent) / last.body.spent) < 1e-9);
  assert.equal((await call(finishRun, post("finish", { id: run.id, name: "Again" }))).status, 409);
});

test("a run can't be posted before its 5th rip, and only real photos can be ripped", async () => {
  const { body: run } = await call(startRun, post("run", {}));
  assert.equal((await call(ripPack, post("rip", { id: run.id, src: "/photos/wall/fake.jpg" }))).status, 400);
  await call(ripPack, post("rip", { id: run.id, src: WALL[0].src }));
  assert.equal((await call(finishRun, post("finish", { id: run.id, name: "Sam" }))).status, 409);
});

test("the board ranks by ROI, windows by period, and finds your run outside the top 10", async () => {
  const low = await playRun("Low", () => 0.01);
  const high = await playRun("High", () => 0.9999);
  for (let i = 0; i < 10; i += 1) await playRun(`Mid${i}`, () => 0.6, `9.9.9.${i}`);
  const { body } = await call(leaderboard, get(`period=day&me=${low}`));
  assert.equal(body.rows.length, 10);
  assert.equal(body.rows[0].name, "High");
  assert.ok(body.rows.every((row, i) => i === 0 || row.roi <= body.rows[i - 1].roi));
  assert.equal(body.me.name, "Low");
  assert.equal(body.me.rank, 12);
  // Push "High" out of the daily window: still all-time.
  env.DB.db.prepare("UPDATE runs SET finished_at = finished_at - 2 * 86400000 WHERE id = ?").run(high);
  assert.notEqual((await call(leaderboard, get("period=day"))).body.rows[0].name, "High");
  assert.equal((await call(leaderboard, get("period=week"))).body.rows[0].name, "High");
  assert.equal((await call(leaderboard, get("period=all"))).body.rows[0].name, "High");
  assert.equal((await call(leaderboard, get("period=year"))).status, 400);
});

test("unposted runs stay off the board", async () => {
  await playRun(null, () => 0.9999);
  assert.equal((await call(leaderboard, get("period=all"))).body.rows.length, 0);
});

test("runs per hour are limited per IP", async () => {
  for (let i = 0; i < RUNS_PER_HOUR; i += 1) assert.equal((await call(startRun, post("run", {}))).status, 200);
  assert.equal((await call(startRun, post("run", {}))).status, 429);
  assert.equal((await call(startRun, post("run", {}, "5.6.7.8"))).status, 200);
});

test("names are 1-16 plain characters and not slurs", () => {
  assert.equal(cleanName("Sam K."), "Sam K.");
  assert.equal(cleanName("José"), "José");
  assert.equal(cleanName(""), null);
  assert.equal(cleanName("x".repeat(17)), null);
  assert.equal(cleanName("<script>"), null);
  assert.equal(cleanName("n1gg3r"), null);
});

test("without a database the API says there's no leaderboard", async () => {
  env = { ASSETS: env.ASSETS };
  assert.equal((await call(leaderboard, get("period=day"))).status, 404);
  assert.equal((await call(startRun, post("run", {}))).status, 404);
});
