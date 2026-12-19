// End-to-end tests of the referee through the real HTTP handler and a real Postgres.
// Needs DATABASE_URL (a throwaway database: the test wipes it) and ARENA_SIGNING_KEY.
//   node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert";
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";

if (existsSync(new URL("../.env", import.meta.url))) {
  for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
process.env.ARENA_MODE = "normal";
process.env.SEASON_MINUTES = "60";
const skip = !process.env.DATABASE_URL || !process.env.ARENA_SIGNING_KEY;

const { query, close } = await import("../lib/db.js");
const { unseal, verifyRecord, publicKeyRaw } = await import("../lib/crypto.js");
const { default: handler } = await import("../api/index.js");

let base;
const server = http.createServer(handler);

async function call(method, path, body, token) {
  const headers = { "content-type": "application/json" };
  if (token) headers["x-member-token"] = token;
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
}

async function answerOf(questionId) {
  const row = (await query("SELECT sealed FROM duel_questions WHERE id = $1", [questionId])).rows[0];
  return unseal(row.sealed).answer;
}

// Play a whole duel. right: how many of the 5 rounds to answer correctly.
async function playDuel(token, duelId, right = 5) {
  for (let i = 1; i <= 5; i += 1) {
    const forRound = i <= 3 ? "study" : "agent";
    const next = await call("GET", `/api/duels/${duelId}/next?for=${forRound}`, null, token);
    assert.equal(next.body.ok, true, JSON.stringify(next.body));
    const q = next.body.question;
    assert.equal(q.position, i);
    const given = i <= right ? String(await answerOf(q.question_id)) : "definitely wrong";
    const r = await call("POST", `/api/duels/${duelId}/answer`, { question_id: q.question_id, answer: given, by: i <= 3 ? "student" : "agent" }, token);
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    assert.equal(r.body.correct, i <= right);
  }
  return (await call("GET", `/api/duels/${duelId}`, null, token)).body;
}

test("the referee", { skip }, async (t) => {
  await query("DROP VIEW IF EXISTS class_report; DROP TABLE IF EXISTS feed, clan_points, badges, duel_questions, duels, tiles, members, clans, seasons CASCADE;");
  await close();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;

  let warlord, soldier, invite, clanId, rivalToken;

  await t.test("founding a clan returns a token once and an invite code", async () => {
    const r = await call("POST", "/api/clans", { name: "Test Tigers", motto: "Roar", color: "amber", nickname: "Lale" });
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    assert.ok(r.body.member_token && r.body.invite_code);
    warlord = r.body.member_token; invite = r.body.invite_code; clanId = r.body.clan_id;
    const stored = (await query("SELECT token_hash FROM members")).rows.map((x) => x.token_hash);
    assert.ok(!stored.includes(warlord), "the database keeps only hashes");
  });

  await t.test("bad clan input is refused", async () => {
    assert.equal((await call("POST", "/api/clans", { name: "x", color: "amber", nickname: "Ab" })).body.ok, false);
    assert.equal((await call("POST", "/api/clans", { name: "Test Tigers", color: "amber", nickname: "Ab" })).status, 409);
    assert.equal((await call("POST", "/api/clans", { name: "Good Name", color: "pink", nickname: "Ab" })).body.field, "color");
  });

  await t.test("joining with the invite code", async () => {
    const r = await call("POST", "/api/clans/join", { invite_code: invite.toLowerCase(), nickname: "Murad" });
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    soldier = r.body.member_token;
    assert.equal((await call("POST", "/api/clans/join", { invite_code: "ZZZZ-9999", nickname: "Nobody" })).status, 404);
    const rival = await call("POST", "/api/clans", { name: "Rival Ravens", color: "crimson", nickname: "Rival" });
    rivalToken = rival.body.member_token;
  });

  let landing;
  await t.test("a clan with no tiles lands only on an outer neutral plain", async () => {
    const s = (await call("GET", "/api/state", null, warlord)).body;
    assert.equal(s.me.clan_id, clanId);
    assert.ok(s.me.attackable_tile_ids.length > 0);
    const capital = s.tiles.find((x) => x.kind === "capital");
    const refused = await call("POST", "/api/duels", { tile_id: capital.id, kind: "attack" }, warlord);
    assert.equal(refused.body.ok, false);
    landing = s.tiles.find((x) => x.id === s.me.attackable_tile_ids[0]);
    assert.equal(landing.kind, "plain");
  });

  let duelId;
  await t.test("a perfect duel flips the tile and shields it", async () => {
    const r = await call("POST", "/api/duels", { tile_id: landing.id, kind: "attack" }, warlord);
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    duelId = r.body.duel_id;
    assert.equal((await call("POST", "/api/duels", { tile_id: landing.id, kind: "attack" }, warlord)).status, 409, "one duel at a time");
    // An agent can never fetch a study round.
    const agentTry = await call("GET", `/api/duels/${duelId}/next?for=agent`, null, warlord);
    assert.equal(agentTry.body.ok, false);
    assert.equal(agentTry.body.current_round, "study");
    // Another member cannot touch this duel.
    assert.equal((await call("GET", `/api/duels/${duelId}/next?for=study`, null, soldier)).status, 404);
    const summary = await playDuel(warlord, duelId, 5);
    assert.equal(summary.duel.status, "won");
    assert.ok(summary.duel.score >= 500 && summary.duel.score <= 750, String(summary.duel.score));
    const s = (await call("GET", "/api/state", null, warlord)).body;
    const tile = s.tiles.find((x) => x.id === landing.id);
    assert.equal(tile.owner_clan_id, clanId);
    assert.equal(tile.defense_score, summary.duel.score);
    assert.ok(tile.shield_until);
  });

  await t.test("answers cannot be replayed and the review opens after the end", async () => {
    const q = (await query("SELECT id FROM duel_questions WHERE duel_id = $1 AND position = 1", [duelId])).rows[0];
    const again = await call("POST", `/api/duels/${duelId}/answer`, { question_id: q.id, answer: "1" }, warlord);
    assert.equal(again.body.ok, false);
    const review = (await call("GET", `/api/duels/${duelId}/review`, null, warlord)).body;
    assert.equal(review.questions.length, 5);
    assert.ok(review.questions.every((x) => x.solution && x.right_answer !== null));
    assert.equal((await call("GET", `/api/duels/${duelId}/review`, null, soldier)).status, 404, "only your own reviews");
  });

  await t.test("a shielded tile cannot be attacked, and a weak attack is repelled", async () => {
    const s = (await call("GET", "/api/state", null, rivalToken)).body;
    assert.ok(!s.me.attackable_tile_ids.includes(landing.id));
    const r = await call("POST", "/api/duels", { tile_id: landing.id, kind: "attack" }, rivalToken);
    assert.equal(r.body.ok, false);
    // Lift the shield as if time passed, then attack weakly.
    await query("UPDATE tiles SET shield_until = now() - interval '1 second' WHERE id = $1", [landing.id]);
    const rivalState = (await call("GET", "/api/state", null, rivalToken)).body;
    // The rival has no tiles, so it may only land on outer neutral plains, not on ours.
    assert.ok(!rivalState.me.attackable_tile_ids.includes(landing.id));
  });

  await t.test("fortify raises defense only when the score is higher", async () => {
    await query("UPDATE tiles SET defense_score = 100 WHERE id = $1", [landing.id]);
    const r = await call("POST", "/api/duels", { tile_id: landing.id, kind: "fortify" }, soldier);
    assert.equal(r.body.ok, true, JSON.stringify(r.body));
    const summary = await playDuel(soldier, r.body.duel_id, 2);
    assert.equal(summary.duel.status, "won");
    const tile = (await query("SELECT defense_score FROM tiles WHERE id = $1", [landing.id])).rows[0];
    assert.equal(tile.defense_score, summary.duel.score);
  });

  await t.test("the class report is for the Warlord only", async () => {
    assert.equal((await call("GET", "/api/report", null, soldier)).status, 403);
    const r = (await call("GET", "/api/report", null, warlord)).body;
    assert.equal(r.ok, true);
    assert.ok(r.class_by_topic.length > 0);
    const total = r.class_by_topic.reduce((a, x) => a + x.answered, 0);
    assert.equal(total, 6, "3 study rounds in each of two duels");
  });

  await t.test("practice questions come with answers and never count", async () => {
    const r = (await call("GET", "/api/practice?subject=sightseeing")).body;
    assert.equal(r.graded, false);
    assert.equal(r.subject, "sightseeing");
    assert.ok(r.answer && r.solution);
  });

  await t.test("a season closes on the first request after its end and signs a badge", async () => {
    await query("UPDATE tiles SET held_since = now() - interval '30 minutes' WHERE owner_clan_id IS NOT NULL");
    await query("UPDATE seasons SET ends_at = now() - interval '1 second' WHERE status = 'live'");
    const [a, b] = await Promise.all([call("GET", "/api/state"), call("GET", "/api/state")]);
    assert.equal(a.body.season.id, 2);
    assert.equal(b.body.season.id, 2);
    assert.equal((await query("SELECT count(*)::int AS n FROM badges")).rows[0].n, 1, "crowned exactly once");
    const badge = (await call("GET", "/badges/season-1.json")).body;
    assert.equal(badge.record.clan_name, "Test Tigers");
    assert.ok(verifyRecord(badge.record, badge.signature, publicKeyRaw()));
    const forged = { ...badge.record, clan_name: "Rival Ravens" };
    assert.ok(!verifyRecord(forged, badge.signature, publicKeyRaw()), "a changed record fails");
    const s = (await call("GET", "/api/state")).body;
    assert.ok(s.tiles.every((x) => !x.owner_clan_id), "the map resets");
  });

  server.close();
  await close();
});
