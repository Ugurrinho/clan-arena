// Seasons: lazy closing (the first request after the end closes it, under a row lock),
// points banking, crowning, the signed Season winner badge, and the reset.
import { query, tx } from "./db.js";
import { Config } from "./config.js";
import { layout, POINTS_PER_MINUTE, START_DEFENSE } from "./hex.js";
import { signRecord, publicKeyRaw } from "./crypto.js";

const MS = 60 * 1000;

export function seasonWindow(now = Date.now()) {
  const length = Config.seasonMinutes * MS;
  if (Config.demo) {
    const start = Math.floor(now / length) * length;
    return { starts_at: new Date(start), ends_at: new Date(start + length), mode: "blitz" };
  }
  return { starts_at: new Date(now), ends_at: new Date(now + length), mode: Config.seasonMinutes <= 60 ? "blitz" : "normal" };
}

// Points a tile has earned for its owner since held_since, up to `until`.
export function earned(tile, until) {
  if (!tile.owner_clan_id || !tile.held_since) return 0;
  const from = new Date(tile.held_since).getTime() + Config.graceSeconds * 1000;
  const minutes = Math.floor(Math.max(0, new Date(until).getTime() - from) / MS);
  return minutes * POINTS_PER_MINUTE[tile.kind];
}

export async function addPoints(db, seasonId, clanId, points) {
  if (!clanId || !points) return;
  await db.query(
    `INSERT INTO clan_points (season_id, clan_id, points, reached_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (season_id, clan_id) DO UPDATE SET points = clan_points.points + $3, reached_at = now()`,
    [seasonId, clanId, points],
  );
}

export async function feed(db, seasonId, kind, data) {
  await db.query("INSERT INTO feed (season_id, kind, data) VALUES ($1, $2, $3)", [seasonId, kind, data]);
}

async function resetTiles(db, seasonId) {
  for (const [i, t] of layout().entries()) {
    await db.query(
      `INSERT INTO tiles (id, season_id, name, kind, subject, region, q, r, defense_score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET season_id = $2, name = $3, kind = $4, subject = $5, region = $6,
         q = $7, r = $8, owner_clan_id = NULL, defense_score = $9, held_since = NULL, shield_until = NULL,
         version = tiles.version + 1`,
      [i + 1, seasonId, t.name, t.kind, t.subject, t.region, t.q, t.r, START_DEFENSE[t.kind]],
    );
  }
}

// In demo mode, the demo clans take opening positions each season, so a judge never sees
// an empty map. The feed marks them as demo moves.
export async function demoOpening(db, seasonId, startsAt) {
  const clans = (await db.query("SELECT id FROM clans WHERE is_demo ORDER BY created_at, id")).rows;
  if (!clans.length) return;
  const tiles = (await db.query("SELECT * FROM tiles ORDER BY id")).rows;
  const byRegion = {};
  for (const t of tiles) (byRegion[t.region] ||= []).push(t);
  const regions = ["numbers", "world", "languages", "science", "tech_space", "humanities"];
  for (const [i, clan] of clans.entries()) {
    const list = (byRegion[regions[i % regions.length]] || []).filter((t) => t.kind !== "capital");
    // Take the outer tiles first, like a real landing.
    const taken = list.sort((a, b) => (Math.abs(b.q) + Math.abs(b.r) + Math.abs(b.q + b.r)) - (Math.abs(a.q) + Math.abs(a.r) + Math.abs(a.q + a.r))).slice(0, 5);
    for (const [k, t] of taken.entries()) {
      const defense = 200 + ((i * 97 + k * 53) % 350);
      await db.query(
        `UPDATE tiles SET owner_clan_id = $1, defense_score = $2, held_since = $3, shield_until = NULL, version = version + 1 WHERE id = $4`,
        [clan.id, defense, startsAt, t.id],
      );
    }
  }
  await feed(db, seasonId, "demo_opening", { text: "Demo clans took their opening positions.", demo: true });
}

async function startSeason(db, id, now = Date.now()) {
  const w = seasonWindow(now);
  await db.query(
    "INSERT INTO seasons (id, mode, starts_at, ends_at, status) VALUES ($1, $2, $3, $4, 'live')",
    [id, w.mode, w.starts_at, w.ends_at],
  );
  await resetTiles(db, id);
  if (Config.demo) await demoOpening(db, id, w.starts_at);
  await feed(db, id, "season_start", { season: id, ends_at: w.ends_at });
}

// Close an ended season: bank every tile, rank, sign the badge and start the next one.
async function crown(db, season) {
  const tiles = (await db.query("SELECT * FROM tiles WHERE season_id = $1", [season.id])).rows;
  for (const t of tiles) await addPoints(db, season.id, t.owner_clan_id, earned(t, season.ends_at));
  const ranked = (await db.query(
    `SELECT p.clan_id, p.points, c.name FROM clan_points p JOIN clans c ON c.id = p.clan_id
     WHERE p.season_id = $1 AND p.points > 0 ORDER BY p.points DESC, p.reached_at ASC`, [season.id])).rows;
  const winner = ranked[0] || null;
  if (winner) {
    const prev = (await db.query("SELECT record_hash FROM badges WHERE season_id < $1 ORDER BY season_id DESC LIMIT 1", [season.id])).rows[0];
    const record = {
      type: "clan-arena/season-winner/v1",
      arena: Config.arenaUrl,
      season: season.id,
      clan_id: winner.clan_id,
      clan_name: winner.name,
      points: winner.points,
      tiles_at_end: tiles.filter((t) => t.owner_clan_id === winner.clan_id).length,
      ended_at: new Date(season.ends_at).toISOString(),
      prev_hash: prev ? prev.record_hash : null,
      key_id: Config.keyId,
    };
    const { signature, recordHash } = signRecord(record);
    await db.query(
      "INSERT INTO badges (season_id, clan_id, record_json, signature, record_hash, prev_hash) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
      [season.id, winner.clan_id, record, signature, recordHash, record.prev_hash],
    );
    await feed(db, season.id, "crown", { season: season.id, clan_id: winner.clan_id, clan_name: winner.name, points: winner.points });
  } else {
    await feed(db, season.id, "crown", { season: season.id, clan_id: null, text: "No clan scored this season." });
  }
  await db.query("UPDATE seasons SET status = 'crowned', winner_clan_id = $2 WHERE id = $1", [season.id, winner ? winner.clan_id : null]);
}

// The live season. Creates the first one, and closes an ended one, as needed.
export async function currentSeason() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = (await query("SELECT * FROM seasons ORDER BY id DESC LIMIT 1")).rows[0];
    if (latest && latest.status === "live" && new Date(latest.ends_at).getTime() > Date.now()) return latest;
    await tx(async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(7331)");
      const row = (await db.query("SELECT * FROM seasons ORDER BY id DESC LIMIT 1 FOR UPDATE")).rows[0];
      if (!row) {
        await startSeason(db, 1);
        return;
      }
      if (row.status === "live" && new Date(row.ends_at).getTime() > Date.now()) return;
      if (row.status === "live" || row.status === "closing") {
        await db.query("UPDATE seasons SET status = 'closing' WHERE id = $1", [row.id]);
        await crown(db, row);
      }
      await startSeason(db, row.id + 1);
    });
  }
  return (await query("SELECT * FROM seasons ORDER BY id DESC LIMIT 1")).rows[0];
}

export async function badge(seasonId) {
  const row = (await query("SELECT * FROM badges WHERE season_id = $1", [seasonId])).rows[0];
  if (!row) return null;
  return { record: row.record_json, signature: row.signature, record_hash: row.record_hash, alg: "Ed25519" };
}

export async function badgeIndex() {
  const rows = (await query("SELECT season_id, record_json, record_hash FROM badges ORDER BY season_id DESC")).rows;
  return {
    arena: Config.arenaUrl,
    keys: `${Config.arenaUrl}/.well-known/arena-keys.json`,
    badges: rows.map((r) => ({
      season: r.season_id,
      clan_id: r.record_json.clan_id,
      clan_name: r.record_json.clan_name,
      url: `${Config.arenaUrl}/badges/season-${r.season_id}.json`,
      record_hash: r.record_hash,
    })),
  };
}

export function arenaKeys() {
  return {
    arena: Config.arenaUrl,
    keys: [{ key_id: Config.keyId, alg: "Ed25519", public_key: publicKeyRaw().toString("base64url"), encoding: "raw, base64url" }],
    how_to_verify: "Sort the record's keys at every level, join with no spaces (canonical JSON), and check the base64url signature with this Ed25519 key.",
  };
}
