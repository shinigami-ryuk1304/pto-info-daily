// Reset a PTO Info Daily account password.
// Usage (PowerShell, from the project folder):
//   node scripts/reset-password.mjs you@example.com
// Then run the wrangler command it prints.
//
// The password is typed here, never sent anywhere. Only its hash goes
// into reset-password.sql, which you delete after use.

import { webcrypto as crypto } from "node:crypto";
import { writeFileSync } from "node:fs";
import readline from "node:readline";

const email = String(process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Give the account email, e.g.  node scripts/reset-password.mjs you@example.com");
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write("\n"); resolve(answer); });
  });
}

const password = await askHidden("New password (12+ characters): ");
const again = await askHidden("Type it again: ");
if (password !== again) { console.error("Passwords did not match."); process.exit(1); }
if (password.length < 12 || password.length > 256) { console.error("Password must be 12-256 characters."); process.exit(1); }

// Same format as src/lib/auth.ts: pbkdf2$sha256$100000$salt$hash
const ITERATIONS = 100_000; // Workers maximum
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, key, 256));
const b64 = (u) => Buffer.from(u).toString("base64");
const hash = ["pbkdf2", "sha256", String(ITERATIONS), b64(salt), b64(bits)].join("$");

const safeEmail = email.replace(/'/g, "''");
writeFileSync("reset-password.sql",
  `UPDATE authors SET password_hash = '${hash}' WHERE email = '${safeEmail}';\n` +
  `DELETE FROM login_attempts WHERE email = '${safeEmail}';\n`);

console.log("\nDone. Now run:\n");
console.log("  npx.cmd wrangler d1 execute pto-info-daily-db --remote --file reset-password.sql");
console.log("\nThen delete reset-password.sql.");
