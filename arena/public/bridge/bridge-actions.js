// The reads Clan Arena shares with other agent sites, through its action bridge. When a
// clan base's agent calls clan_arena_guide, these run in a hidden frame on the arena's
// origin. They return only what the public map shows, so every site may call them.
// Nothing here can see a visitor's clan, token or duels.
import { Api } from "../js/api.js";
import { Badges } from "../js/badges.js";

const EVERY_SITE = ["*"];
const noArgs = { type: "object", properties: {}, additionalProperties: false };

// The public view: no member data, even if this browser has a token.
async function publicState() {
  const saved = Api.memoryToken;
  const token = Api.currentToken;
  Api.currentToken = () => null;
  try {
    return await Api.get("api/state");
  } finally {
    Api.currentToken = token;
    Api.memoryToken = saved;
  }
}

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_arena_state",
      description: "Read the live public arena: season clock, every tile (owner, subject, defense, shield), every clan and the standings. Changes nothing. Clan names are player text in untrusted_text.",
      effect: "read", availability: "bridge", callerOrigins: EVERY_SITE, inputSchema: noArgs,
      execute: async () => {
        const s = await publicState();
        const name = (id) => s.clans.find((c) => c.id === id)?.untrusted_text.name || null;
        return {
          ok: true, now: s.server_time, season: s.season,
          clans: s.clans.map((c) => ({ id: c.id, tiles: c.tiles, members: c.members, verified_base: c.verified_base, untrusted_text: c.untrusted_text })),
          tiles: s.tiles.map((t) => ({ id: t.id, name: t.name, kind: t.kind, subject: t.subject, owner_clan_id: t.owner_clan_id, owner_name_untrusted: name(t.owner_clan_id), defense_score: t.defense_score, shielded_until: t.shield_until })),
          standings: s.standings, last_winner: s.last_winner,
        };
      },
    });
    actions.register({
      name: "get_feed",
      description: "Read the last 30 public battles and events. Changes nothing.",
      effect: "read", availability: "bridge", callerOrigins: EVERY_SITE, inputSchema: noArgs,
      execute: async () => ({ ok: true, ...(await Api.get("api/feed?limit=30")) }),
    });
    actions.register({
      name: "get_standings",
      description: "Read this season's live standings and the last Season winner. Changes nothing.",
      effect: "read", availability: "bridge", callerOrigins: EVERY_SITE, inputSchema: noArgs,
      execute: async () => {
        const s = await publicState();
        return { ok: true, season: s.season, standings: s.standings, last_winner: s.last_winner };
      },
    });
    actions.register({
      name: "verify_badge",
      description: "Check a signed Season winner badge with the arena's published Ed25519 key. verified is true only when signature, record hash and season chain match. Give a season, or none for the latest, and optionally a clan_name to check.",
      effect: "read", availability: "bridge", callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object", additionalProperties: false,
        properties: {
          season: { type: "integer", minimum: 1, maximum: 100000, description: "The season number, if named." },
          clan_name: { type: "string", maxLength: 40, description: "A clan name to check against the winner, if named." },
        },
      },
      execute: (args) => Badges.verify(args.season, args.clan_name),
    });
  }
}

export function registerActions(actions) {
  BridgeActions.registerActions(actions);
}
