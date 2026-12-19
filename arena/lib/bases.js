// Clan bases: a clan's own agent site. The arena checks it with plain code, no model:
// the leader gets a one-time code, puts it in /.well-known/clan-arena.json on the base,
// and the arena fetches that file and the base's manifest with strict limits.
import dns from "node:dns/promises";
import net from "node:net";
import { query, one } from "./db.js";
import { Config } from "./config.js";
import { sha256, randomToken } from "./crypto.js";
import { GameError, memberFromToken } from "./game.js";

const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 5000;

function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80")
    || v6.startsWith("::ffff:") && privateAddress(v6.slice(7));
}

const allowLocal = () => process.env.ALLOW_LOCAL_BASES === "1";

export async function checkUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new GameError("That is not a URL.", 400, "base_url"); }
  const local = allowLocal() && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !local) throw new GameError("A clan base must use https.", 400, "base_url");
  if (url.username || url.password) throw new GameError("A clan base URL cannot hold a user name or password.", 400, "base_url");
  if (!local) {
    const addresses = await dns.lookup(url.hostname, { all: true }).catch(() => []);
    if (!addresses.length) throw new GameError(`${url.hostname} does not resolve.`, 400, "base_url");
    if (addresses.some((a) => privateAddress(a.address))) throw new GameError("A clan base must be on a public address.", 400, "base_url");
  }
  return url;
}

// Fetch a small JSON file, refusing redirects, big files and slow hosts.
async function fetchSmallJson(url) {
  await checkUrl(url.href);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: "error", signal: controller.signal, headers: { accept: "application/json" } });
    if (!res.ok) throw new GameError(`${url.href} answered HTTP ${res.status}.`);
    const reader = res.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) throw new GameError(`${url.href} is bigger than 64 KB.`);
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof GameError) throw error;
    throw new GameError(`Could not read ${url.href}: ${error.name === "AbortError" ? "it took longer than 5 seconds" : "it is not reachable JSON"}.`);
  } finally {
    clearTimeout(timer);
  }
}

async function warlord(token) {
  const m = await memberFromToken(token);
  if (!m?.clan_id || m.role !== "warlord") throw new GameError("Only your clan's Warlord can link a clan base.", 403);
  return m;
}

// Step 1: the leader names the base and gets a one-time code.
export async function startBaseCheck(token, baseUrl) {
  const m = await warlord(token);
  const url = await checkUrl(String(baseUrl ?? "").trim());
  const origin = url.origin;
  const code = `ca_${randomToken(12)}`;
  await query("UPDATE clans SET base_url = $1, base_code_hash = $2, base_verified_at = NULL WHERE id = $3", [origin, sha256(code), m.clan_id]);
  return {
    ok: true,
    base_url: origin,
    clan_id: m.clan_id,
    code,
    next: `Put {"clan_id": "${m.clan_id}", "code": "${code}", "arena": "${Config.arenaUrl}"} in ${origin}/.well-known/clan-arena.json, redeploy, then finish the check.`,
  };
}

// Step 2: the arena reads the base's files and checks them.
export async function finishBaseCheck(token) {
  const m = await warlord(token);
  return checkClanBase(m.clan_id);
}

// Link a demo clan's base with a code the operator put in the base's proof file. The same
// fetch checks run as for any clan. Only the admin seed endpoint calls this.
export async function linkDemoBase(clanId, baseUrl, code) {
  const url = await checkUrl(String(baseUrl));
  await query("UPDATE clans SET base_url = $1, base_code_hash = $2, base_verified_at = NULL WHERE id = $3 AND is_demo",
    [url.origin, sha256(String(code)), clanId]);
  return checkClanBase(clanId);
}

async function checkClanBase(clanId) {
  const clan = await one("SELECT * FROM clans WHERE id = $1", [clanId]);
  if (!clan.base_url || !clan.base_code_hash) throw new GameError("Start the base check first.");
  const proof = await fetchSmallJson(new URL("/.well-known/clan-arena.json", clan.base_url));
  if (proof.clan_id !== clan.id || sha256(String(proof.code ?? "")) !== clan.base_code_hash) {
    throw new GameError("The base's /.well-known/clan-arena.json does not hold this clan's id and code.");
  }
  const manifest = await fetchSmallJson(new URL("/agent-manifest.json", clan.base_url));
  const guide = `${Config.arenaUrl}/clan_arena_guide`;
  let linked = false;
  for (const entry of Array.isArray(manifest.networks) ? manifest.networks.slice(0, 5) : []) {
    if (typeof entry?.hocon !== "string") continue;
    const network = await fetchSmallJson(new URL(entry.hocon, `${clan.base_url}/`));
    if (JSON.stringify(network).includes(guide)) linked = true;
  }
  if (!linked) throw new GameError(`The base's manifest lists no network that calls ${guide}.`);
  await query("UPDATE clans SET base_verified_at = now() WHERE id = $1", [clan.id]);
  return { ok: true, verified: true, base_url: clan.base_url };
}
