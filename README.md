# Clan Arena

Competitive learning on the open agentic web. Study groups and school classes form clans,
and each student fights for a shared hex map with their own AI agent as a teammate,
answering real questions in **12 subjects**: Math, Physics, Chemistry, Biology, Geography,
**World Sightseeing**, History, Art & Music, English, Mandarin, Computer Science and
Astronomy. The top clan each season gets a signed Season winner badge that any site can
check.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
following the [agentic-web MVP spec](https://github.com/cognizant-ai-labs/agentic-web).

## What's in the repo

| Folder | What it is |
| --- | --- |
| `arena/` | The arena: one Vercel project. `public/` is the static site and agent files, `api/index.js` the referee, `lib/` the game rules, Postgres schema in `schema.sql`. |
| `clan-base-kit/` | A separate static site a class forks for its own clan base: study notes, a coach agent, live standings from the arena. |
| `demo-bases/` | Two clan bases built from the kit, for the demo. |
| `vendor/agentify-website/` | The agentify-website skill from the spec repo: the browser runtime (copied unchanged into `public/runtime/`), `build_network.mjs`, `serve_site.mjs` and `check_partner.mjs`. |

## The game in one screen

- **Map:** 37 hex tiles, six regions of two subjects each, one fort per region, and The Crown in the middle, which mixes every subject. Plains earn 1 point a minute, forts 2, the Crown 5.
- **Duel:** 3 study rounds the student answers on the page (45 s each; the chat is paused, so the agent never sees them), then 2 agent rounds about the live arena that the agent answers with its tools (40 s each). Up to 150 points a question, 750 a duel. Beat the defense score and the tile flips.
- **After every duel:** a review with each worked solution, and the agent offers 3 practice questions on the missed topic.
- **Teachers:** the Warlord sees the class report, accuracy by topic, weakest first.
- **Seasons:** the first request after the end closes the season under a database lock, banks points, crowns the winner and signs an Ed25519 badge whose record holds the previous season's hash.
- **Security:** the referee is server code, never a model. `tests/attacks.mjs` tries 12 attacks; `/security.html` shows the latest run.

## Agent networks

`arena/public/agent-manifest.json` publishes two networks:

| Network | Front agent | Helper | Who uses it |
| --- | --- | --- | --- |
| `clan_arena_commander` | `war_chief` | `duel_champion` | The arena page: plays the game, with 13 site actions. Irreversible ones (`found_clan`, `join_clan`, `link_clan_base`, `start_attack`) ask the student first. |
| `clan_arena_guide` | `arena_herald` | `badge_clerk` | Any site: read-only standings, map, feed and badge checks, shared through `bridge/bridge-actions.js`. |

Each clan base publishes `<clan>_coach` with a `drill_master` helper. The coach calls
`clan_arena_guide`; the arena's war chief may call featured bases for a study tip. Every
call to another site goes through a consent card first.

## Run it locally

Needs Node.js 22+ and Postgres.

```shell
cd arena
npm install
node scripts/keygen.mjs > .env          # signing key and answer secret
cat >> .env <<'EOF'
DATABASE_URL=postgresql://postgres@localhost:5432/arena
ARENA_URL=http://localhost:3000
ARENA_MODE=demo
SEASON_MINUTES=10
ALLOW_LOCAL_BASES=1
EOF
node scripts/build.mjs                  # networks, manifest, vercel.json
node scripts/seed.mjs --reset           # demo clans, a crowned past season, a feed
node scripts/dev-server.mjs             # http://localhost:3000/
```

The two demo bases, in other terminals:

```shell
node vendor/agentify-website/scripts/serve_site.mjs demo-bases/caspian_wolves --port 8091 --host 127.0.0.1
node vendor/agentify-website/scripts/serve_site.mjs demo-bases/silk_road --port 8092 --host 127.0.0.1
```

## Tests

```shell
cd arena
node --test "tests/*.test.mjs"          # question generators, plus the referee against Postgres (TEST_DATABASE_URL, wiped)
node tests/attacks.mjs http://localhost:3000   # 12 attacks; writes public/security-results.json
```

From a clone of the spec repo:

```shell
node conformance/check_site.mjs https://your-arena.vercel.app/
```

Locally, with `--local-site`, every page check passes (P1, P3–P6). P2 needs network access to Otari and a `CONFORMANCE_OTARI_API_KEY`.

`tests/mock-llm.mjs` is a scripted OpenAI-compatible stand-in for browser tests without a
key: set `EXTRA_CONNECT=http://127.0.0.1:9909` for the dev server, and point ⚙ AI model
settings at `http://127.0.0.1:9909/v1`.

## Deploy

1. **Database.** Create a Neon Postgres database (Vercel Marketplace, free plan). The tables are created on first use.
2. **Arena.** Create a Vercel project with `arena/` as the root directory. Set the environment variables from `.env.example`: `DATABASE_URL`, `ARENA_SIGNING_KEY`, `ANSWER_SECRET`, `ARENA_URL` (your https address), `ARENA_MODE=demo` for judging.
3. **Bases.** For each demo base, copy `demo-bases/*.json`, set `arena_url` and `base_url` to the real https addresses, run `node clan-base-kit/build.mjs --config <file> --out <folder>`, and deploy each folder as its own Vercel project.
4. **Featured bases.** Copy `arena.config.prod.example.json` to `arena.config.prod.json` with the real addresses, then `ARENA_CONFIG=arena.config.prod.json node scripts/build.mjs`, and redeploy the arena.
5. **Seed** once: `DATABASE_URL=... ARENA_URL=... ARENA_SIGNING_KEY=... node scripts/seed.mjs`.
6. **Link the bases.** Seeded demo clans have no Warlord token, so found your own clans on the live arena, put their ids in the base configs, and link each base from the Warlord panel.
7. **Check** with `tests/attacks.mjs <url>` and the conformance check on the exact URL you submit.

## Honest limits

- Write actions (`submit_duel_answer`) run without a dialog, as in the reference runtime; irreversible ones always ask.
- A student could ask another AI for a study-round answer. The 45 s limit and the class report make that a poor plan, but it is not impossible.
- The base check re-resolves DNS when it fetches, so a rebinding host could in theory answer differently from the check; the fetch still refuses redirects, big files and slow hosts.
- In demo mode, demo clans take opening positions each season so the map is never empty. They are marked "demo" everywhere.
