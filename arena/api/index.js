// One function serves every API route, the signed badges and the public key.
// Every write checks the member token, the rules and the limits here, whatever an agent
// claims.
import * as Game from "../lib/game.js";
import { GameError } from "../lib/game.js";
import { startBaseCheck, finishBaseCheck, linkDemoBase } from "../lib/bases.js";
import { seedDemo } from "../lib/seed.js";
import { timingSafeEqual } from "node:crypto";
import { badge, badgeIndex, arenaKeys } from "../lib/season.js";

const MAX_BODY = 8 * 1024;

// A small per-address limit on writes, on top of the game's own per-member limits.
const hits = new Map();
function tooMany(key, limit = 60) {
  const minute = Math.floor(Date.now() / 60000);
  const k = `${key}:${minute}`;
  const n = (hits.get(k) || 0) + 1;
  hits.set(k, n);
  if (hits.size > 5000) hits.clear();
  return n > limit;
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new GameError("Request too large.", 413);
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  try { return text ? JSON.parse(text) : {}; } catch { throw new GameError("The body must be JSON.", 400); }
}

function send(res, status, data, extra = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

const PUBLIC = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=30" };

export default async function handler(req, res) {
  const url = new URL(req.url, "http://arena.local");
  // Vercel passes the original path in ?route= through the rewrite in vercel.json.
  const route = url.searchParams.get("route");
  const path = route !== null ? `/${route}` : url.pathname;
  const method = req.method || "GET";
  const token = req.headers["x-member-token"] || null;
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  try {
    if (method === "OPTIONS") return send(res, 204, {}, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET" });

    // Public files any site can read.
    if (path === "/.well-known/arena-keys.json") return send(res, 200, arenaKeys(), PUBLIC);
    if (path === "/badges/index.json") return send(res, 200, await badgeIndex(), PUBLIC);
    const badgeMatch = path.match(/^\/badges\/season-(\d+)\.json$/);
    if (badgeMatch) {
      const b = await badge(Number(badgeMatch[1]));
      return b ? send(res, 200, b, PUBLIC) : send(res, 404, { ok: false, reason: "No badge for that season." }, PUBLIC);
    }

    const api = path.replace(/^\/api/, "");
    if (method === "GET") {
      if (api === "/state") return send(res, 200, await Game.getState(token));
      if (api === "/feed") return send(res, 200, await Game.getFeed(Number(url.searchParams.get("limit")) || 30));
      if (api === "/practice") return send(res, 200, Game.practice(url.searchParams.get("subject")));
      if (api === "/report") return send(res, 200, await Game.classReport(token, { season: url.searchParams.get("season") }));
      let m = api.match(/^\/duels\/([\w-]+)$/);
      if (m) return send(res, 200, await Game.duelStatus(token, m[1]));
      m = api.match(/^\/duels\/([\w-]+)\/next$/);
      if (m) return send(res, 200, await Game.nextQuestion(token, m[1], url.searchParams.get("for")));
      m = api.match(/^\/duels\/([\w-]+)\/review$/);
      if (m) return send(res, 200, await Game.duelReview(token, m[1]));
      return send(res, 404, { ok: false, reason: "No such route." });
    }

    if (method !== "POST") return send(res, 405, { ok: false, reason: "Use GET or POST." });
    // Writes come only from this site's own pages: no CORS header is sent, and a
    // cross-site form post would carry no member token.
    if (tooMany(ip)) return send(res, 429, { ok: false, reason: "Too many requests. Wait a minute." });
    const body = await readBody(req);
    if (api === "/clans") return send(res, 200, await Game.foundClan(token, body));
    if (api === "/clans/join") return send(res, 200, await Game.joinClan(token, body));
    if (api === "/clans/leave") return send(res, 200, await Game.leaveClan(token));
    if (api === "/clans/invite") return send(res, 200, await Game.resetInvite(token));
    if (api === "/clans/remove") return send(res, 200, await Game.removeMember(token, body.member_id));
    if (api === "/clans/base") {
      return send(res, 200, body.step === "finish" ? await finishBaseCheck(token) : await startBaseCheck(token, body.base_url));
    }
    // Operator only: seed the demo world once and link the demo bases.
    if (api === "/admin/seed") {
      const expected = Buffer.from(process.env.ADMIN_TOKEN || "");
      const given = Buffer.from(String(req.headers["x-admin-token"] || ""));
      if (expected.length < 24 || given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return send(res, 403, { ok: false, reason: "Forbidden." });
      }
      const seeded = body.seed === false ? { ok: true, skipped: true } : await seedDemo();
      const bases = [];
      for (const b of Array.isArray(body.bases) ? body.bases.slice(0, 5) : []) {
        try { bases.push(await linkDemoBase(b.clan_id, b.url, b.code)); } catch (e) { bases.push({ ok: false, clan_id: b.clan_id, reason: e.message }); }
      }
      return send(res, 200, { ok: true, seeded, bases });
    }
    if (api === "/me/tutorial") return send(res, 200, await Game.markTutorial(token));
    if (api === "/duels") return send(res, 200, await Game.startDuel(token, body));
    const m = api.match(/^\/duels\/([\w-]+)\/answer$/);
    if (m) return send(res, 200, await Game.submitAnswer(token, m[1], body));
    return send(res, 404, { ok: false, reason: "No such route." });
  } catch (error) {
    if (error instanceof GameError) {
      return send(res, error.status, { ok: false, reason: error.message, ...(error.field ? { field: error.field } : {}) });
    }
    console.error(error);
    return send(res, 500, { ok: false, reason: "The arena had an unexpected error. Try again." });
  }
}
