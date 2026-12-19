// Runs as the Vercel build command. With SEED_ON_BUILD=1 it seeds the demo world into an
// arena that has no clans yet, and links the demo bases named in DEMO_BASES (JSON list of
// {clan_id, url, code}) with the same fetch checks as any clan. It never fails the build.
if (process.env.SEED_ON_BUILD === "1" && (process.env.DATABASE_URL || process.env.POSTGRES_URL)) {
  try {
    const { seedDemo } = await import("../lib/seed.js");
    const { linkDemoBase } = await import("../lib/bases.js");
    const { query, close } = await import("../lib/db.js");
    console.log("seed:", JSON.stringify(await seedDemo()));
    for (const b of JSON.parse(process.env.DEMO_BASES || "[]")) {
      const row = (await query("SELECT base_verified_at FROM clans WHERE id = $1", [b.clan_id])).rows[0];
      if (!row || row.base_verified_at) continue;
      try { console.log("base:", b.clan_id, JSON.stringify(await linkDemoBase(b.clan_id, b.url, b.code))); }
      catch (e) { console.log("base:", b.clan_id, "not linked:", e.message); }
    }
    await close();
  } catch (error) {
    console.log("seed skipped:", error.message);
  }
} else {
  console.log("seed: off");
}
