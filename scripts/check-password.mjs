// Check whether a password matches what the live database holds.
// Usage:  node scripts/check-password.mjs you@example.com
// Nothing is changed. The password never leaves this computer.

import { webcrypto as crypto } from "node:crypto";
import { execSync } from "node:child_process";
import readline from "node:readline";

const email = String(process.argv[2] ?? "").trim().toLowerCase();
if (!email.includes("@")) { console.error("Usage: node scripts/check-password.mjs you@example.com"); process.exit(1); }

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

const password = await askHidden("Password to check: ");
console.log(`(${password.length} characters typed)`);

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const sql = `SELECT password_hash FROM authors WHERE email = '${email.replace(/'/g, "''")}'`;
const out = execSync(`${npx} wrangler d1 execute pto-info-daily-db --remote --json --command "${sql}"`, { encoding: "utf8" });
const row = JSON.parse(out.slice(out.indexOf("[")))[0]?.results?.[0];
if (!row) { console.log("No account with that email."); process.exit(1); }

const [, , it, saltB64, hashB64] = row.password_hash.split("$");
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
const bits = Buffer.from(await crypto.subtle.deriveBits(
  { name: "PBKDF2", salt: Buffer.from(saltB64, "base64"), iterations: Number(it), hash: "SHA-256" }, key, 256));
console.log(bits.toString("base64") === hashB64
  ? "MATCH: this password is correct for that account."
  : "NO MATCH: the database holds a different password.");
