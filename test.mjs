import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mainTs = path.join(here, "main.ts");

function runOnce(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "news25-" + label + "-"));
  execFileSync(process.execPath, [mainTs], {
    cwd: here,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: dir },
    stdio: "pipe",
  });
  const file = path.join(dir, "entry.png");
  const bytes = fs.readFileSync(file);
  return { dir, bytes };
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

let ok = true;
function check(name, cond) {
  console.log(name + ": " + cond);
  if (!cond) ok = false;
}

const a = runOnce("a");
const b = runOnce("b");
const ha = sha256(a.bytes);
const hb = sha256(b.bytes);
console.log("run A bytes: " + a.bytes.length + " sha256: " + ha);
console.log("run B bytes: " + b.bytes.length + " sha256: " + hb);
check("deterministic (identical bytes)", ha === hb && a.bytes.length === b.bytes.length);

const sig = [137, 80, 78, 71, 13, 10, 26, 10];
let sigOk = a.bytes.length > 24;
for (let i = 0; i < 8; i++) if (a.bytes[i] !== sig[i]) sigOk = false;
check("PNG signature ok", sigOk);

const width = a.bytes.readUInt32BE(16);
const height = a.bytes.readUInt32BE(20);
console.log("dimensions: " + width + "x" + height);
check("dimensions exactly 1024x1024", width === 1024 && height === 1024);
check("under/equal 1024x1024", width <= 1024 && height <= 1024);
check("under 1 MiB", a.bytes.length <= 1024 * 1024);

console.log(ok ? "TEST PASS" : "TEST FAIL");
process.exit(ok ? 0 : 1);
