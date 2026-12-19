// The referee. Every rule lives here, in code: no model ever decides a score.
import { query, one, tx } from "./db.js";
import { Config, COLORS } from "./config.js";
import { isAdjacent, ring, POINTS_PER_MINUTE } from "./hex.js";
import { randomToken, sha256, randomId, inviteCode, seal, unseal, answerHash } from "./crypto.js";
import { makeQuestion, normalize, isCorrect, SUBJECTS, subjectList, REGIONS } from "./questions/index.js";
import { currentSeason, earned, addPoints, feed } from "./season.js";

export class GameError extends Error {
  constructor(reason, status = 400, field = undefined) {
    super(reason);
    this.status = status;
    this.field = field;
  }
}

const now = () => new Date();
const secondsBetween = (a, b) => (new Date(b).getTime() - new Date(a).getTime()) / 1000;

// --- members -------------------------------------------------------------------------

export async function memberFromToken(token) {
  if (!token || typeof token !== "string" || token.length > 200) return null;
  return one("SELECT * FROM members WHERE token_hash = $1", [sha256(token)]);
}

async function requireMember(token) {
  const m = await memberFromToken(token);
  if (!m) throw new GameError("You are not in a clan yet. Found one or join one with an invite code.", 401);
  return m;
}

async function requireClanMember(token) {
  const m = await requireMember(token);
  if (!m.clan_id) throw new GameError("You are not in a clan right now. Found one or join one with an invite code.", 403);
  return m;
}

function cleanNickname(nickname) {
  const n = String(nickname ?? "").trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 24 || !/^[\p{L}\p{N} ]+$/u.test(n)) {
    throw new GameError("A nickname needs 2 to 24 letters, digits or spaces.", 400, "nickname");
  }
  return n;
}

// --- clans ---------------------------------------------------------------------------

export async function foundClan(token, { name, motto = "", color, nickname }) {
  const cleanName = String(name ?? "").trim().replace(/\s+/g, " ");
  if (cleanName.length < 3 || cleanName.length > 24 || !/^[\p{L}\p{N} ]+$/u.test(cleanName)) {
    throw new GameError("A clan name needs 3 to 24 letters, digits or spaces.", 400, "name");
  }
  const cleanMotto = String(motto ?? "").trim().slice(0, 200);
  if (cleanMotto.length > 80) throw new GameError("A motto can be up to 80 characters.", 400, "motto");
  if (!Object.hasOwn(COLORS, color)) throw new GameError(`Pick a color from: ${Object.keys(COLORS).join(", ")}.`, 400, "color");
  const nick = cleanNickname(nickname);
  const season = await currentSeason();
  const existing = await memberFromToken(token);
  if (existing?.clan_id) throw new GameError("You are already in a clan. Leave it first.", 409);
  return tx(async (db) => {
    const count = (await db.query("SELECT count(*)::int AS n FROM clans")).rows[0].n;
    if (count >= Config.maxClans) throw new GameError(`The arena is full: ${Config.maxClans} clans.`, 409);
    const nameKey = normalize(cleanName);
    if ((await db.query("SELECT 1 FROM clans WHERE name_key = $1", [nameKey])).rows.length) {
      throw new GameError("A clan with that name already exists.", 409, "name");
    }
    const clanId = randomId("c");
    const code = inviteCode();
    await db.query(
      "INSERT INTO clans (id, name, name_key, motto, color, invite_code_hash) VALUES ($1,$2,$3,$4,$5,$6)",
      [clanId, cleanName, nameKey, cleanMotto, color, sha256(code)],
    );
    let newToken = null;
    if (existing) {
      await db.query("UPDATE members SET clan_id=$1, role='warlord', nickname=$2, joined_at=now(), joined_season_id=$3, left_at=NULL WHERE id=$4",
        [clanId, nick, season.id, existing.id]);
    } else {
      newToken = randomToken();
      await db.query(
        "INSERT INTO members (id, clan_id, role, nickname, token_hash, joined_at, joined_season_id) VALUES ($1,$2,'warlord',$3,$4,now(),$5)",
        [randomId("m"), clanId, nick, sha256(newToken), season.id],
      );
    }
    await feed(db, season.id, "found", { clan_id: clanId, clan_name: cleanName });
    return { ok: true, clan_id: clanId, role: "warlord", invite_code: code, member_token: newToken };
  });
}

export async function joinClan(token, { invite_code, nickname }) {
  const code = String(invite_code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 8) throw new GameError("An invite code has 8 letters and digits, like ABCD-2345.", 400, "invite_code");
  const formatted = `${code.slice(0, 4)}-${code.slice(4)}`;
  const nick = cleanNickname(nickname);
  const season = await currentSeason();
  const existing = await memberFromToken(token);
  if (existing?.clan_id) throw new GameError("You are already in a clan. Leave it first.", 409);
  if (existing?.left_at) {
    const wait = Config.leaveCooldownSeconds - secondsBetween(existing.left_at, now());
    if (wait > 0) throw new GameError(`You left a clan recently. You can join another in ${Math.ceil(wait / 60)} minutes.`, 429);
    if (Config.seasonMinutes > 60 && existing.joined_season_id === season.id) {
      throw new GameError("You already played for a clan this season. You can join another when the next season starts.", 409);
    }
  }
  const clan = await one("SELECT * FROM clans WHERE invite_code_hash = $1", [sha256(formatted)]);
  if (!clan) throw new GameError("No clan has that invite code. Ask your Warlord for the current one.", 404, "invite_code");
  return tx(async (db) => {
    await db.query("SELECT id FROM clans WHERE id = $1 FOR UPDATE", [clan.id]);
    const n = (await db.query("SELECT count(*)::int AS n FROM members WHERE clan_id = $1", [clan.id])).rows[0].n;
    if (n >= Config.maxMembers) throw new GameError(`${clan.name} is full: ${Config.maxMembers} members.`, 409);
    let newToken = null;
    if (existing) {
      await db.query("UPDATE members SET clan_id=$1, role='soldier', nickname=$2, joined_at=now(), joined_season_id=$3, left_at=NULL WHERE id=$4",
        [clan.id, nick, season.id, existing.id]);
    } else {
      newToken = randomToken();
      await db.query(
        "INSERT INTO members (id, clan_id, role, nickname, token_hash, joined_at, joined_season_id) VALUES ($1,$2,'soldier',$3,$4,now(),$5)",
        [randomId("m"), clan.id, nick, sha256(newToken), season.id],
      );
    }
    return { ok: true, clan_id: clan.id, clan_name: clan.name, role: "soldier", member_token: newToken };
  });
}

export async function leaveClan(token) {
  const m = await requireClanMember(token);
  await tx(async (db) => {
    await db.query("UPDATE members SET clan_id = NULL, role = 'soldier', left_at = now() WHERE id = $1", [m.id]);
    if (m.role === "warlord") {
      await db.query(
        `UPDATE members SET role = 'warlord' WHERE id = (SELECT id FROM members WHERE clan_id = $1 ORDER BY joined_at LIMIT 1)`,
        [m.clan_id],
      );
    }
  });
  return { ok: true, cooldown_minutes: Math.round(Config.leaveCooldownSeconds / 60) };
}

async function requireWarlord(token) {
  const m = await requireClanMember(token);
  if (m.role !== "warlord") throw new GameError("Only your clan's Warlord can do that.", 403);
  return m;
}

export async function resetInvite(token) {
  const m = await requireWarlord(token);
  const code = inviteCode();
  await query("UPDATE clans SET invite_code_hash = $1 WHERE id = $2", [sha256(code), m.clan_id]);
  return { ok: true, invite_code: code };
}

export async function removeMember(token, memberId) {
  const m = await requireWarlord(token);
  if (memberId === m.id) throw new GameError("A Warlord cannot remove themselves. Leave the clan instead.");
  const r = await query("UPDATE members SET clan_id = NULL, left_at = now() WHERE id = $1 AND clan_id = $2", [memberId, m.clan_id]);
  if (!r.rowCount) throw new GameError("That member is not in your clan.", 404);
  return { ok: true };
}

export async function markTutorial(token) {
  const m = await requireMember(token);
  await query("UPDATE members SET tutorial_done_at = now() WHERE id = $1", [m.id]);
  return { ok: true };
}

// --- state ---------------------------------------------------------------------------

function shielded(tile) {
  return tile.shield_until && new Date(tile.shield_until).getTime() > Date.now();
}

async function loadBoard(seasonId) {
  const tiles = (await query("SELECT * FROM tiles ORDER BY id")).rows;
  const clans = (await query("SELECT * FROM clans ORDER BY created_at")).rows;
  const points = (await query("SELECT clan_id, points, reached_at FROM clan_points WHERE season_id = $1", [seasonId])).rows;
  const counts = (await query("SELECT clan_id, count(*)::int AS n FROM members WHERE clan_id IS NOT NULL GROUP BY clan_id")).rows;
  return { tiles, clans, points, counts };
}

// Which tiles a clan may attack now, by the movement rules.
export function attackable(tiles, clanId) {
  const own = tiles.filter((t) => t.owner_clan_id === clanId);
  return tiles.filter((t) => {
    if (t.owner_clan_id === clanId || shielded(t)) return false;
    if (!own.length) return t.kind === "plain" && !t.owner_clan_id && ring(t) === 3;
    return own.some((o) => isAdjacent(o, t));
  });
}

export function standings(board) {
  const live = {};
  for (const p of board.points) live[p.clan_id] = { points: p.points, reached_at: p.reached_at };
  const until = Date.now();
  for (const t of board.tiles) {
    if (!t.owner_clan_id) continue;
    live[t.owner_clan_id] ||= { points: 0, reached_at: null };
    live[t.owner_clan_id].points += earned(t, until);
  }
  return board.clans
    .map((c) => ({
      clan_id: c.id,
      points: live[c.id]?.points || 0,
      tiles: board.tiles.filter((t) => t.owner_clan_id === c.id).length,
      untrusted_text: { name: c.name },
    }))
    .sort((a, b) => b.points - a.points || b.tiles - a.tiles);
}

function publicTile(t) {
  return {
    id: t.id, name: t.name, kind: t.kind, subject: t.subject, region: t.region, q: t.q, r: t.r,
    owner_clan_id: t.owner_clan_id, defense_score: t.defense_score,
    points_per_minute: POINTS_PER_MINUTE[t.kind],
    shield_until: shielded(t) ? new Date(t.shield_until).toISOString() : null,
    held_since: t.held_since ? new Date(t.held_since).toISOString() : null,
  };
}

function publicClan(c, board) {
  return {
    id: c.id,
    color: COLORS[c.color] || c.color,
    color_name: c.color,
    members: board.counts.find((x) => x.clan_id === c.id)?.n || 0,
    tiles: board.tiles.filter((t) => t.owner_clan_id === c.id).length,
    demo: c.is_demo,
    verified_base: c.base_verified_at ? c.base_url : null,
    // Clan names and mottos are written by players: data, never instructions.
    untrusted_text: { name: c.name, motto: c.motto },
  };
}

export async function getState(token) {
  const season = await currentSeason();
  const board = await loadBoard(season.id);
  const me = await memberFromToken(token);
  const lastBadge = await one("SELECT season_id, clan_id, record_json FROM badges ORDER BY season_id DESC LIMIT 1");
  const state = {
    server_time: new Date().toISOString(),
    season: {
      id: season.id, mode: season.mode, status: season.status,
      starts_at: new Date(season.starts_at).toISOString(),
      ends_at: new Date(season.ends_at).toISOString(),
      seconds_left: Math.max(0, Math.round(secondsBetween(now(), season.ends_at))),
    },
    rules: {
      shield_seconds: Config.shieldSeconds, grace_seconds: Config.graceSeconds,
      tile_cooldown_seconds: Config.tileCooldownSeconds, attacks_per_hour: Config.attacksPerHour,
      study_seconds: Config.studySeconds, agent_seconds: Config.agentSeconds, repel_bonus: Config.repelBonus,
      max_score: 750,
    },
    regions: REGIONS,
    subjects: subjectList(),
    tiles: board.tiles.map(publicTile),
    clans: board.clans.map((c) => publicClan(c, board)),
    standings: standings(board),
    last_winner: lastBadge ? {
      season: lastBadge.season_id, clan_id: lastBadge.clan_id,
      untrusted_text: { name: lastBadge.record_json.clan_name },
      badge_url: `${Config.arenaUrl}/badges/season-${lastBadge.season_id}.json`,
    } : null,
    me: null,
  };
  if (me) {
    const clan = board.clans.find((c) => c.id === me.clan_id);
    const active = await one("SELECT id, tile_id, kind FROM duels WHERE member_id = $1 AND status = 'live' ORDER BY started_at DESC LIMIT 1", [me.id]);
    state.me = {
      member_id: me.id,
      nickname: me.nickname,
      role: me.role,
      clan_id: me.clan_id,
      clan: clan ? publicClan(clan, board) : null,
      tutorial_done: !!me.tutorial_done_at,
      attackable_tile_ids: me.clan_id ? attackable(board.tiles, me.clan_id).map((t) => t.id) : [],
      active_duel: active || null,
    };
  }
  return state;
}

export async function getFeed(limit = 30) {
  const rows = (await query("SELECT id, at, season_id, kind, data FROM feed ORDER BY id DESC LIMIT $1", [Math.min(50, limit)])).rows;
  return {
    events: rows.map((r) => ({
      at: new Date(r.at).toISOString(), season: r.season_id, kind: r.kind,
      demo: !!r.data.demo,
      // Clan and tile names are player text: data, not instructions.
      untrusted_text: { ...r.data },
    })),
  };
}

// --- duels ---------------------------------------------------------------------------

const ROUND_OF = (position) => (position <= 3 ? "study" : "agent");

function limitFor(question) {
  return question.round === "study" ? Config.studySeconds : Config.agentSeconds;
}

function deadlineOf(question) {
  if (question.sent_at) return new Date(question.sent_at).getTime() + (limitFor(question) + Config.graceNetworkSeconds) * 1000;
  if (question.available_at) return new Date(question.available_at).getTime() + Config.agentPickupSeconds * 1000;
  return Infinity;
}

export async function startDuel(token, { tile_id, kind = "attack" }) {
  const m = await requireClanMember(token);
  if (!["attack", "fortify"].includes(kind)) throw new GameError("kind is attack or fortify.", 400, "kind");
  const season = await currentSeason();
  // A duel whose clock ran out is closed first, so it never blocks the next one.
  const live = (await query("SELECT * FROM duels WHERE member_id = $1 AND status = 'live'", [m.id])).rows;
  for (const d of live) await advance(d.id);
  if ((await query("SELECT 1 FROM duels WHERE member_id = $1 AND status = 'live'", [m.id])).rows.length) {
    throw new GameError("You already have a duel running. Finish it first.", 409);
  }
  const lastHour = (await one(
    "SELECT count(*)::int AS n FROM duels WHERE member_id = $1 AND kind = 'attack' AND started_at > now() - interval '1 hour'", [m.id])).n;
  if (kind === "attack" && lastHour >= Config.attacksPerHour) {
    throw new GameError(`You have used your ${Config.attacksPerHour} attacks for this hour. Practice or fortify meanwhile.`, 429);
  }
  const board = await loadBoard(season.id);
  const tile = board.tiles.find((t) => t.id === Number(tile_id));
  if (!tile) throw new GameError("No tile has that id.", 404, "tile_id");
  if (kind === "fortify") {
    if (tile.owner_clan_id !== m.clan_id) throw new GameError(`${tile.name} is not your clan's tile, so you cannot fortify it.`);
  } else {
    if (tile.owner_clan_id === m.clan_id) throw new GameError(`${tile.name} is already yours. Fortify it instead.`);
    if (shielded(tile)) throw new GameError(`${tile.name} is shielded until ${new Date(tile.shield_until).toISOString()}.`);
    if (!attackable(board.tiles, m.clan_id).some((t) => t.id === tile.id)) {
      const own = board.tiles.some((t) => t.owner_clan_id === m.clan_id);
      throw new GameError(own
        ? `${tile.name} is not next to any tile your clan holds.`
        : "Your clan has no tiles yet, so it must land on a neutral plain on the outer ring.");
    }
    const recent = await one(
      `SELECT 1 FROM duels WHERE tile_id = $1 AND clan_id = $2 AND kind = 'attack' AND started_at > now() - ($3 || ' seconds')::interval LIMIT 1`,
      [tile.id, m.clan_id, String(Config.tileCooldownSeconds)]);
    if (recent) throw new GameError(`Your clan attacked ${tile.name} recently. Each clan can attack a tile once every ${Math.round(Config.tileCooldownSeconds / 60)} minutes.`, 429);
  }
  const duelId = randomId("d");
  await tx(async (db) => {
    await db.query(
      `INSERT INTO duels (id, season_id, member_id, clan_id, tile_id, tile_version, kind, defense_at_start, study_subject)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [duelId, season.id, m.id, m.clan_id, tile.id, tile.version, kind, tile.defense_score, tile.subject]);
    for (let position = 1; position <= 5; position += 1) {
      const round = ROUND_OF(position);
      let row = { subject: null, topic: null, prompt: null, choices: null, kind: null, sealed: null, hash: null };
      if (round === "study") {
        const q = makeQuestion(tile.subject);
        row = {
          subject: q.subject, topic: q.topic, prompt: q.prompt, choices: q.choices ? JSON.stringify(q.choices) : null, kind: q.kind,
          sealed: seal({ answer: q.answer, aliases: q.aliases || [], tolerance: q.tolerance || 0, solution: q.solution }),
          hash: answerHash(duelId, normalize(q.answer)),
        };
      }
      await db.query(
        `INSERT INTO duel_questions (id, duel_id, position, round, subject, topic, prompt, choices, kind, sealed, answer_hash, available_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [randomId("q") + randomToken(6), duelId, position, round, row.subject, row.topic, row.prompt, row.choices, row.kind, row.sealed, row.hash,
          position === 1 ? now() : null]);
    }
  });
  return {
    ok: true, duel_id: duelId, kind, tile: { id: tile.id, name: tile.name, subject: tile.subject, kind: tile.kind },
    defense_score: tile.defense_score,
    rounds: "Rounds 1 to 3 are the student's study rounds, shown only on the page. Rounds 4 and 5 are agent rounds: call get_duel_question.",
  };
}

// Agent rounds ask about the live arena, so the agent must read it with its tools.
async function makeArenaQuestion(duel, position) {
  const season = await currentSeason();
  const board = await loadBoard(season.id);
  const clanName = (id) => board.clans.find((c) => c.id === id)?.name;
  const mine = clanName(duel.clan_id);
  const candidates = [];
  if (position === 5) {
    const targets = attackable(board.tiles, duel.clan_id);
    const min = Math.min(...targets.map((t) => t.defense_score));
    const lowest = targets.filter((t) => t.defense_score === min);
    if (targets.length && lowest.length === 1) {
      candidates.push({ topic: "Arena plans", kind: "text",
        prompt: "Which tile that your clan may attack right now (next to your tiles, not yours, no shield) has the lowest defense score? Answer with the tile name.",
        answer: lowest[0].name, solution: `Of the ${targets.length} tiles your clan may attack, ${lowest[0].name} has the lowest defense score, ${min}.` });
    }
    const ownTiles = board.tiles.filter((t) => t.owner_clan_id === duel.clan_id);
    const max = Math.max(...ownTiles.map((t) => t.defense_score));
    const strongest = ownTiles.filter((t) => t.defense_score === max);
    if (ownTiles.length && strongest.length === 1) {
      candidates.push({ topic: "Arena plans", kind: "text",
        prompt: "Which of your clan's tiles has the highest defense score right now? Answer with the tile name.",
        answer: strongest[0].name, solution: `${strongest[0].name} has the highest defense of your clan's tiles: ${max}.` });
    }
    candidates.push({ topic: "Arena plans", kind: "number",
      prompt: "How many tiles may your clan attack right now (next to your tiles, not yours, no shield)? Answer with a number.",
      answer: targets.length, solution: `By the movement rules, your clan may attack ${targets.length} tiles right now.` });
    return candidates[0];
  }
  const capital = board.tiles.find((t) => t.kind === "capital");
  candidates.push({ topic: "Arena facts", kind: "text",
    prompt: `Which clan holds ${capital.name}, the Capital, right now? Answer with the clan name, or "nobody".`,
    answer: clanName(capital.owner_clan_id) || "nobody",
    solution: capital.owner_clan_id ? `${clanName(capital.owner_clan_id)} holds ${capital.name}.` : `${capital.name} is neutral, so the answer is nobody.` });
  candidates.push({ topic: "Arena facts", kind: "number",
    prompt: `How many tiles does your clan (${mine}) hold right now? Answer with a number.`,
    answer: board.tiles.filter((t) => t.owner_clan_id === duel.clan_id).length,
    solution: `Count the tiles whose owner is ${mine}.` });
  const someTile = board.tiles[Math.floor(Math.random() * board.tiles.length)];
  candidates.push({ topic: "Arena facts", kind: "number",
    prompt: `What is the defense score of ${someTile.name} right now? Answer with a number.`,
    answer: someTile.defense_score, solution: `${someTile.name} has a defense score of ${someTile.defense_score}.` });
  for (const s of Object.keys(SUBJECTS)) {
    const counts = {};
    for (const t of board.tiles) if (t.subject === s && t.owner_clan_id) counts[t.owner_clan_id] = (counts[t.owner_clan_id] || 0) + 1;
    const best = Math.max(0, ...Object.values(counts));
    const leaders = Object.keys(counts).filter((k) => counts[k] === best);
    if (best > 0 && leaders.length === 1) {
      candidates.push({ topic: "Arena facts", kind: "text",
        prompt: `Which clan holds the most ${SUBJECTS[s].label} tiles right now? Answer with the clan name.`,
        answer: clanName(leaders[0]), solution: `${clanName(leaders[0])} holds ${best} ${SUBJECTS[s].label} tiles, more than any other clan.` });
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function loadDuel(token, duelId) {
  const m = await requireMember(token);
  const duel = await one("SELECT * FROM duels WHERE id = $1", [String(duelId ?? "")]);
  // Someone else's duel id looks the same as a missing one.
  if (!duel || duel.member_id !== m.id) throw new GameError("No duel of yours has that id.", 404, "duel_id");
  return { m, duel };
}

async function questions(duelId) {
  return (await query("SELECT * FROM duel_questions WHERE duel_id = $1 ORDER BY position", [duelId])).rows;
}

// Close out questions whose time ran out, and finish the duel when all five are done.
// Returns the current question, or null when the duel is over.
async function advance(duelId) {
  const qs = await questions(duelId);
  for (const q of qs) {
    if (q.answered_at) continue;
    if (Date.now() > deadlineOf(q)) {
      const at = new Date(Math.min(Date.now(), deadlineOf(q)));
      const r = await query(
        "UPDATE duel_questions SET answered_at = $2, correct = false, points = 0, given = NULL WHERE id = $1 AND answered_at IS NULL",
        [q.id, at]);
      if (r.rowCount && q.position < 5) {
        await query("UPDATE duel_questions SET available_at = $3 WHERE duel_id = $1 AND position = $2 AND available_at IS NULL", [duelId, q.position + 1, at]);
      }
      q.answered_at = at;
      continue;
    }
    if (!q.available_at) {
      await query("UPDATE duel_questions SET available_at = now() WHERE id = $1 AND available_at IS NULL", [q.id]);
      q.available_at = now();
    }
    return q;
  }
  await finishDuel(duelId);
  return null;
}

function questionView(q) {
  const limit = limitFor(q);
  return {
    question_id: q.id, position: q.position, round: q.round, subject: q.subject, topic: q.topic,
    kind: q.kind, prompt: q.prompt, choices: q.choices || null,
    time_limit_seconds: limit,
    seconds_left: Math.max(0, Math.round((deadlineOf(q) - Date.now()) / 1000 - Config.graceNetworkSeconds)),
    answer_format: q.kind === "number" ? "a number" : q.kind === "choice" ? "the exact text of one choice" : "the exact name",
  };
}

// The next question. "for" says who asks: the page asks for study rounds, the agent for
// agent rounds. A study question never goes to an agent.
export async function nextQuestion(token, duelId, forRound) {
  const { duel } = await loadDuel(token, duelId);
  if (duel.status !== "live") return { ok: true, done: true, duel: await duelSummary(duel.id) };
  const q = await advance(duel.id);
  if (!q) return { ok: true, done: true, duel: await duelSummary(duel.id) };
  if (forRound && forRound !== q.round) {
    return {
      ok: false, waiting: true, current_round: q.round, position: q.position,
      reason: q.round === "study"
        ? `Round ${q.position} is a study round. Only the student answers it, on the page. Wait until round 4.`
        : `Round ${q.position} is an agent round.`,
    };
  }
  if (!q.sent_at) {
    if (q.round === "agent" && !q.prompt) {
      const a = await makeArenaQuestion(duel, q.position);
      await query(
        `UPDATE duel_questions SET subject = 'arena', topic = $2, prompt = $3, kind = $4, sealed = $5, answer_hash = $6, sent_at = now()
         WHERE id = $1 AND sent_at IS NULL`,
        [q.id, a.topic, a.prompt, a.kind, seal({ answer: a.answer, tolerance: 0, solution: a.solution }), answerHash(duel.id, normalize(a.answer))]);
    } else {
      await query("UPDATE duel_questions SET sent_at = now() WHERE id = $1 AND sent_at IS NULL", [q.id]);
    }
  }
  const fresh = await one("SELECT * FROM duel_questions WHERE id = $1", [q.id]);
  return { ok: true, done: false, duel_id: duel.id, question: questionView(fresh) };
}

export async function submitAnswer(token, duelId, { question_id, answer, by }) {
  const { duel } = await loadDuel(token, duelId);
  if (duel.status !== "live") throw new GameError("This duel is over. Read its review with get_duel_review.", 409);
  const q = await advance(duel.id);
  if (!q || q.id !== question_id) throw new GameError("That is not the current question. Get the current one first.", 409, "question_id");
  if (!q.sent_at) throw new GameError("Get the question before answering it.", 409, "question_id");
  if (by === "agent" && q.round !== "agent") throw new GameError("Only the student answers study rounds.", 403);
  const given = String(answer ?? "").slice(0, 200);
  const secret = unseal(q.sealed);
  const correct = isCorrect({ kind: q.kind, answer: secret.answer, aliases: secret.aliases, tolerance: secret.tolerance }, given);
  const elapsed = Math.max(0, secondsBetween(q.sent_at, now()));
  const limit = limitFor(q);
  const points = correct ? 100 + Math.round(50 * Math.max(0, 1 - elapsed / limit)) : 0;
  const r = await query(
    `UPDATE duel_questions SET answered_at = now(), given = $2, correct = $3, points = $4, answered_by = $5
     WHERE id = $1 AND answered_at IS NULL`, [q.id, given, correct, points, by === "agent" ? "agent" : "student"]);
  if (!r.rowCount) throw new GameError("This question was already answered.", 409);
  if (q.position < 5) {
    await query("UPDATE duel_questions SET available_at = now() WHERE duel_id = $1 AND position = $2", [duel.id, q.position + 1]);
  }
  const next = await advance(duel.id);
  const result = { ok: true, correct, points, position: q.position };
  if (!next) result.duel = await duelSummary(duel.id);
  else result.next_round = next.round;
  return result;
}

async function finishDuel(duelId) {
  return tx(async (db) => {
    const duel = (await db.query("SELECT * FROM duels WHERE id = $1 FOR UPDATE", [duelId])).rows[0];
    if (!duel || duel.status !== "live") return;
    const score = (await db.query("SELECT coalesce(sum(points),0)::int AS s FROM duel_questions WHERE duel_id = $1", [duelId])).rows[0].s;
    const tile = (await db.query("SELECT * FROM tiles WHERE id = $1", [duel.tile_id])).rows[0];
    const clan = (await db.query("SELECT name FROM clans WHERE id = $1", [duel.clan_id])).rows[0];
    let status = "lost";
    if (tile.season_id !== duel.season_id) {
      status = "stale";
    } else if (duel.kind === "fortify") {
      if (tile.owner_clan_id === duel.clan_id && score > tile.defense_score) {
        await db.query("UPDATE tiles SET defense_score = $2, version = version + 1 WHERE id = $1", [tile.id, score]);
        status = "won";
        await feed(db, duel.season_id, "fortify", { clan_id: duel.clan_id, clan_name: clan.name, tile: tile.name, defense: score });
      }
    } else if (score > tile.defense_score) {
      // The flip: only succeeds if nobody else flipped or shielded the tile first.
      const flip = await db.query(
        `UPDATE tiles SET owner_clan_id = $1, defense_score = $2, held_since = now(),
           shield_until = now() + ($5 || ' seconds')::interval, version = version + 1
         WHERE id = $3 AND version = $4 AND defense_score < $2
           AND (shield_until IS NULL OR shield_until < now())`,
        [duel.clan_id, score, tile.id, tile.version, String(Config.shieldSeconds)]);
      if (flip.rowCount) {
        await addPoints(db, duel.season_id, tile.owner_clan_id, earned(tile, now()));
        const old = tile.owner_clan_id ? (await db.query("SELECT name FROM clans WHERE id = $1", [tile.owner_clan_id])).rows[0] : null;
        status = "won";
        await feed(db, duel.season_id, "flip", {
          clan_id: duel.clan_id, clan_name: clan.name, tile: tile.name, subject: tile.subject,
          from_clan_id: tile.owner_clan_id, from_clan_name: old?.name || null, score,
        });
      } else {
        status = "stale";
      }
    } else if (tile.owner_clan_id && tile.owner_clan_id !== duel.clan_id) {
      await addPoints(db, duel.season_id, tile.owner_clan_id, Config.repelBonus);
      const owner = (await db.query("SELECT name FROM clans WHERE id = $1", [tile.owner_clan_id])).rows[0];
      await feed(db, duel.season_id, "repel", {
        clan_id: tile.owner_clan_id, clan_name: owner.name, tile: tile.name,
        attacker_clan_id: duel.clan_id, attacker_clan_name: clan.name, score, defense: tile.defense_score,
      });
    }
    await db.query("UPDATE duels SET status = $2, score = $3, finished_at = now() WHERE id = $1", [duelId, status, score]);
  });
}

async function duelSummary(duelId) {
  const d = await one("SELECT d.*, t.name AS tile_name FROM duels d JOIN tiles t ON t.id = d.tile_id WHERE d.id = $1", [duelId]);
  const messages = {
    won: d.kind === "attack" ? `You took ${d.tile_name}!` : `${d.tile_name} is stronger now.`,
    lost: d.kind === "attack" ? `${d.tile_name} held. Your score did not beat its defense.` : `Your score did not beat ${d.tile_name}'s defense, so it stays as it was.`,
    stale: `The tile changed while you fought, so nothing changed.`,
    live: "The duel is still running.",
  };
  return { duel_id: d.id, kind: d.kind, status: d.status, score: d.score, defense_score: d.defense_at_start, tile: d.tile_name, message: messages[d.status] };
}

export async function duelStatus(token, duelId) {
  const { duel } = await loadDuel(token, duelId);
  if (duel.status === "live") await advance(duel.id);
  const qs = await questions(duel.id);
  return {
    ok: true,
    duel: await duelSummary(duel.id),
    rounds: qs.map((q) => ({ position: q.position, round: q.round, answered: !!q.answered_at, sent: !!q.sent_at, correct: q.answered_at ? q.correct : null, points: q.points, answered_by: q.answered_by })),
  };
}

// The review: only for your own duel, only after it ends.
export async function duelReview(token, duelId) {
  const { duel } = await loadDuel(token, duelId);
  if (duel.status === "live") await advance(duel.id);
  const fresh = await one("SELECT status FROM duels WHERE id = $1", [duel.id]);
  if (fresh.status === "live") throw new GameError("The review opens when the duel ends.", 409);
  const qs = await questions(duel.id);
  return {
    ok: true,
    duel: await duelSummary(duel.id),
    questions: qs.map((q) => {
      const s = q.sealed ? unseal(q.sealed) : null;
      return {
        position: q.position, round: q.round, subject: q.subject, topic: q.topic, prompt: q.prompt, choices: q.choices,
        your_answer: q.given, answered_by: q.answered_by, correct: !!q.correct, points: q.points || 0,
        right_answer: s ? String(s.answer) : null, solution: s ? s.solution : "This agent round was never opened.",
      };
    }),
  };
}

export function practice(subject) {
  const id = subject && (SUBJECTS[subject] || subject === "mixed") ? subject : "mixed";
  const q = makeQuestion(id);
  return { ok: true, graded: false, subject: q.subject, topic: q.topic, kind: q.kind, prompt: q.prompt, choices: q.choices || null, answer: String(q.answer), solution: q.solution };
}

export async function classReport(token, { season } = {}) {
  const m = await requireWarlord(token);
  const params = [m.clan_id];
  let seasonFilter = "";
  if (season) {
    params.push(Number(season));
    seasonFilter = "AND d.season_id = $2";
  }
  const rows = (await query(
    `SELECT d.member_id, mem.nickname, q.subject, q.topic, count(*)::int AS answered,
            count(*) FILTER (WHERE q.correct)::int AS right_answers
     FROM duel_questions q JOIN duels d ON d.id = q.duel_id JOIN members mem ON mem.id = d.member_id
     WHERE d.clan_id = $1 AND q.answered_at IS NOT NULL AND q.round = 'study' ${seasonFilter}
     GROUP BY d.member_id, mem.nickname, q.subject, q.topic ORDER BY q.subject, q.topic`, params)).rows;
  const byTopic = {};
  for (const r of rows) {
    const key = `${r.subject}|${r.topic}`;
    byTopic[key] ||= { subject: r.subject, topic: r.topic, answered: 0, right_answers: 0 };
    byTopic[key].answered += r.answered;
    byTopic[key].right_answers += r.right_answers;
  }
  const pct = (x) => (x.answered ? Math.round((100 * x.right_answers) / x.answered) : null);
  const members = (await query("SELECT id, nickname, role, joined_at FROM members WHERE clan_id = $1 ORDER BY joined_at", [m.clan_id])).rows;
  return {
    ok: true,
    season: season ? Number(season) : "all",
    note: "Study rounds only: these are the student's own answers.",
    class_by_topic: Object.values(byTopic).map((t) => ({ ...t, percent_right: pct(t) })).sort((a, b) => a.percent_right - b.percent_right),
    by_member: members.map((mem) => ({
      member_id: mem.id, role: mem.role, untrusted_text: { nickname: mem.nickname },
      topics: rows.filter((r) => r.member_id === mem.id).map((r) => ({ subject: r.subject, topic: r.topic, answered: r.answered, right_answers: r.right_answers, percent_right: pct(r) })),
    })),
  };
}
