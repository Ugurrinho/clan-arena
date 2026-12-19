// Game settings. Normal seasons last a week; demo seasons are short so judges and the
// demo video always see a clock and a crown close by.
const env = (name, fallback) => (process.env[name] ?? "").trim() || fallback;

const DEMO = env("ARENA_MODE", "normal") === "demo";

export const Config = {
  demo: DEMO,
  arenaUrl: env("ARENA_URL", "http://localhost:3000").replace(/\/$/, ""),
  // Season length in minutes. Demo seasons are aligned to the clock, so a new one starts
  // on its own every SEASON_MINUTES.
  seasonMinutes: Number(env("SEASON_MINUTES", DEMO ? "60" : String(7 * 24 * 60))),
  // A tile that just changed hands cannot be attacked for this long.
  shieldSeconds: Number(env("SHIELD_SECONDS", DEMO ? "120" : "600")),
  // A tile earns nothing for this long after it changes hands.
  graceSeconds: Number(env("GRACE_SECONDS", DEMO ? "60" : "900")),
  // One attack per tile per clan in this window.
  tileCooldownSeconds: Number(env("TILE_COOLDOWN_SECONDS", DEMO ? "120" : "600")),
  // Leaving a clan costs this long before joining another.
  leaveCooldownSeconds: Number(env("LEAVE_COOLDOWN_SECONDS", "3600")),
  attacksPerHour: 6,
  maxMembers: 12,
  maxClans: 40,
  studySeconds: 45,
  agentSeconds: 40,
  // An agent round that nobody fetches within this long after it opens times out.
  agentPickupSeconds: 60,
  // Network slack added to every deadline, so a slow phone does not lose a right answer.
  graceNetworkSeconds: 2,
  repelBonus: 20,
  keyId: env("ARENA_KEY_ID", "arena-2027-01"),
};

export const COLORS = {
  crimson: "#c0392b",
  amber: "#d68910",
  emerald: "#1e8449",
  teal: "#117a65",
  azure: "#2471a3",
  indigo: "#5b2c6f",
  magenta: "#a93273",
  slate: "#566573",
};
