// Seed a living world for judges and the demo video: 5 demo class clans, a closed past
// season with a signed badge, opening positions and a feed. Demo clans and their moves
// are marked "demo" on the page.
//   node scripts/seed.mjs            # add demo data to an empty arena
//   node scripts/seed.mjs --reset    # wipe everything first (local only!)
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (existsSync(path.join(root, ".env"))) {
  for (const line of readFileSync(path.join(root, ".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
const { query, close } = await import("../lib/db.js");
const { seedDemo } = await import("../lib/seed.js");

if (process.argv.includes("--reset")) {
  await query("DROP VIEW IF EXISTS class_report; DROP TABLE IF EXISTS feed, clan_points, badges, duel_questions, duels, tiles, members, clans, seasons CASCADE;");
  await close();
}
console.log(await seedDemo());
await close();
