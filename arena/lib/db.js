import pg from "pg";
import { readFileSync } from "node:fs";

let pool = null;
let migrated = null;

function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL is not set.");
    const local = /localhost|127\.0\.0\.1|host=\/|@\/|\/tmp/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      max: 5,
      ssl: local ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

// Create the tables on first use. Safe to run many times.
async function migrate() {
  if (!migrated) {
    const sql = readFileSync(new URL("../schema.sql", import.meta.url), "utf8");
    migrated = getPool().query(sql).catch((error) => { migrated = null; throw error; });
  }
  return migrated;
}

export async function query(text, params = []) {
  await migrate();
  return getPool().query(text, params);
}

export async function one(text, params = []) {
  return (await query(text, params)).rows[0] || null;
}

// Run fn(client) in one transaction.
export async function tx(fn) {
  await migrate();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function close() {
  if (pool) await pool.end();
  pool = null;
  migrated = null;
}
