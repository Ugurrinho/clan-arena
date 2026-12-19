// Make an Ed25519 signing key for Season winner badges.
//   node scripts/keygen.mjs
// Put the printed value in the ARENA_SIGNING_KEY environment variable (Vercel project
// settings, or .env for local runs). Never commit it.
import crypto from "node:crypto";

const { privateKey } = crypto.generateKeyPairSync("ed25519");
const der = privateKey.export({ format: "der", type: "pkcs8" }).toString("base64");
console.log(`ARENA_SIGNING_KEY=${der}`);
console.log(`ANSWER_SECRET=${crypto.randomBytes(32).toString("base64url")}`);
