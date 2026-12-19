// Check a Season winner badge in the browser, with WebCrypto Ed25519. No library, and no
// trust in the arena's word: the signature is checked against the published key.
import { Api } from "./api.js";

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class Badges {
  // Verify the badge of one season. With clanName, also say whether that clan won it.
  static async verify(season, clanName) {
    const index = await Api.get("badges/index.json");
    const entries = Array.isArray(index.badges) ? index.badges : [];
    const wanted = season ? entries.find((b) => b.season === Number(season)) : entries[0];
    if (!wanted) {
      return { ok: true, verified: false, reason: season ? `No badge exists for season ${season}.` : "No season has been crowned yet." };
    }
    const [badge, keys] = await Promise.all([Api.get(`badges/season-${wanted.season}.json`), Api.get(".well-known/arena-keys.json")]);
    const key = (keys.keys || []).find((k) => k.key_id === badge.record?.key_id);
    if (!key) return { ok: true, verified: false, reason: "The badge names a key the arena does not publish." };
    let valid = false;
    try {
      const publicKey = await crypto.subtle.importKey("raw", fromBase64Url(key.public_key), { name: "Ed25519" }, false, ["verify"]);
      valid = await crypto.subtle.verify({ name: "Ed25519" }, publicKey, fromBase64Url(badge.signature), new TextEncoder().encode(canonical(badge.record)));
    } catch (error) {
      return { ok: true, verified: false, reason: `This browser could not check Ed25519 signatures (${error.name}).` };
    }
    const hashMatches = (await sha256Hex(canonical(badge.record))) === badge.record_hash;
    // The chain: this season's prev_hash must be the previous badge's hash.
    const previous = entries.find((b) => b.season < wanted.season);
    const chainOk = previous ? badge.record.prev_hash === previous.record_hash : badge.record.prev_hash === null;
    const result = {
      ok: true,
      verified: valid && hashMatches && chainOk,
      signature_valid: valid,
      hash_matches: hashMatches,
      chain_ok: chainOk,
      season: badge.record.season,
      winner: { clan_id: badge.record.clan_id, points: badge.record.points, tiles_at_end: badge.record.tiles_at_end, untrusted_text: { clan_name: badge.record.clan_name } },
      ended_at: badge.record.ended_at,
      key_id: key.key_id,
      badge_url: wanted.url,
    };
    if (clanName) {
      const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
      result.asked_clan_won = result.verified && norm(clanName) === norm(badge.record.clan_name);
    }
    return result;
  }
}
