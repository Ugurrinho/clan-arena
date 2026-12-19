import crypto from "node:crypto";

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (text) => crypto.createHash("sha256").update(String(text)).digest("hex");
export const randomId = (prefix) => `${prefix}_${crypto.randomBytes(6).toString("base64url").replace(/[-_]/g, "x")}`;

// Invite codes are short and easy to read aloud: no 0/O or 1/I.
export function inviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) out += alphabet[crypto.randomInt(0, alphabet.length)];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

// The signing key: an Ed25519 private key in PKCS#8 PEM, or its base64 DER.
let signingKey = null;
function privateKey() {
  if (signingKey) return signingKey;
  const raw = (process.env.ARENA_SIGNING_KEY || "").trim();
  if (!raw) {
    throw new Error("ARENA_SIGNING_KEY is not set. Run: node scripts/keygen.mjs");
  }
  signingKey = raw.includes("BEGIN")
    ? crypto.createPrivateKey(raw.replace(/\\n/g, "\n"))
    : crypto.createPrivateKey({ key: Buffer.from(raw, "base64"), format: "der", type: "pkcs8" });
  return signingKey;
}

export function publicKeyRaw() {
  const spki = crypto.createPublicKey(privateKey()).export({ format: "der", type: "spki" });
  // The last 32 bytes of an Ed25519 SPKI are the raw public key.
  return spki.subarray(spki.length - 32);
}

// Canonical JSON: object keys sorted at every level, no spaces.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function signRecord(record) {
  const text = canonical(record);
  const signature = crypto.sign(null, Buffer.from(text), privateKey()).toString("base64url");
  return { signature, recordHash: sha256(text) };
}

export function verifyRecord(record, signature, rawPublicKey) {
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), rawPublicKey]);
  const key = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
  return crypto.verify(null, Buffer.from(canonical(record)), key, Buffer.from(signature, "base64url"));
}

// Answers and solutions are sealed with AES-256-GCM, so a database leak shows none.
function sealKey() {
  const secret = process.env.ANSWER_SECRET || process.env.ARENA_SIGNING_KEY || "";
  if (!secret) throw new Error("ANSWER_SECRET or ARENA_SIGNING_KEY must be set.");
  return crypto.createHash("sha256").update(`clan-arena-seal:${secret}`).digest();
}

export function seal(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", sealKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function unseal(text) {
  const buf = Buffer.from(text, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", sealKey(), buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8"));
}

// A keyed hash of the normalized answer, for exact-match answers.
export function answerHash(duelId, normalized) {
  return crypto.createHmac("sha256", sealKey()).update(`${duelId}:${normalized}`).digest("hex");
}
