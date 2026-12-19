// Packs a folder into JSON chunks small enough to upload one by one, and lists every file
// to upload with its SHA1 and size. The deployment's build step runs unpack.mjs to write
// the folder back.
//   node tools-pack.mjs <srcDir> <stageDir> <destDirInDeployment> [--direct a,b,...] [--exclude x,y]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync } from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
const [src, stage, dest, ...rest] = process.argv.slice(2);
const opt = (n) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1].split(",").filter(Boolean) : []; };
const direct = opt("direct"), exclude = opt("exclude");
const LIMIT = 44000;
rmSync(stage, { recursive: true, force: true });
mkdirSync(path.join(stage, "files"), { recursive: true });
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = path.join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const sha1 = (buf) => crypto.createHash("sha1").update(buf).digest("hex");
const uploads = [];
const addUpload = (deployPath, buf) => {
  const local = path.join(stage, "files", deployPath.replace(/[\/]/g, "__"));
  writeFileSync(`${local}.b64`, buf.toString("base64"));
  const b64len = Math.ceil(buf.length / 3) * 4;
  uploads.push({ file: deployPath, sha: sha1(buf), size: buf.length, b64: `${path.resolve(local)}.b64`, b64sha256: crypto.createHash("sha256").update(buf.toString("base64")).digest("hex"), inline: b64len < 2000 ? buf.toString("utf8") : null });
};
for (const d of direct) addUpload(d, readFileSync(path.join(src, d)));
const packRoot = path.join(src, dest);
const files = walk(packRoot).map((p) => path.relative(packRoot, p)).filter((r) => !exclude.some((x) => r.includes(x))).sort();
const chunks = [[]];
let size = 2;
for (const rel of files) {
  const text = readFileSync(path.join(packRoot, rel), "utf8");
  for (let i = 0; i < text.length || i === 0; i += 30000) {
    const piece = text.slice(i, i + 30000);
    const entry = [`${dest}/${rel}`, piece];
    const n = Buffer.byteLength(JSON.stringify(entry)) + 1;
    if (size + n > LIMIT && chunks[chunks.length - 1].length) { chunks.push([]); size = 2; }
    chunks[chunks.length - 1].push(entry);
    size += n;
    if (text.length === 0) break;
  }
}
chunks.forEach((c, i) => addUpload(`.pack/pack-${String(i + 1).padStart(3, "0")}.json`, Buffer.from(JSON.stringify(c))));
const unpack = `import{readdirSync,readFileSync,writeFileSync,mkdirSync,existsSync}from"node:fs";import{dirname}from"node:path";const seen=new Set();for(const f of readdirSync(".pack").sort())for(const[p,t]of JSON.parse(readFileSync(".pack/"+f,"utf8"))){mkdirSync(dirname(p),{recursive:true});if(seen.has(p))writeFileSync(p,t,{flag:"a"});else{writeFileSync(p,t);seen.add(p)}}console.log("unpacked",seen.size,"files");\n`;
writeFileSync(path.join(stage, "unpack.mjs"), unpack);
writeFileSync(path.join(stage, "uploads.json"), JSON.stringify(uploads, null, 1));
console.log(`files ${files.length}, chunks ${chunks.length}, uploads ${uploads.length}, inline ${uploads.filter((u) => u.inline).length}, max b64 ${Math.max(...uploads.map((u) => Math.ceil(u.size / 3) * 4))}`);
