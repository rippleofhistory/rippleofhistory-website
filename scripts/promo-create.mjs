// Create a promo code in the game's Neon project (RIP_DATABASE_URL only).
// Usage: node scripts/promo-create.mjs RIPLAUNCH 100 --max 500 --days 30
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPromoCode, getRipSql, cleanPromoCode } from "../api/redeem-core.js";

function loadRipEnv() {
  if (String(process.env.RIP_DATABASE_URL || "").trim()) return;
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  for (const name of [".env.local", ".env", ".env.neon-migrate.local"]) {
    try {
      const text = fs.readFileSync(path.join(root, name), "utf8");
      for (const line of text.split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const i = t.indexOf("=");
        if (i < 0) continue;
        const key = t.slice(0, i).trim();
        if (key !== "RIP_DATABASE_URL") continue;
        let val = t.slice(i + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (val) process.env.RIP_DATABASE_URL = val;
      }
    } catch (err) { /* no file */ }
  }
}

function arg(name) {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return null;
  return process.argv[i + 1];
}

loadRipEnv();
const code = process.argv[2];
const credits = process.argv[3];
if (!code || credits == null || process.argv.includes("--help") || process.argv.includes("-h")) {
  console.error("Usage: node scripts/promo-create.mjs CODE CREDITS [--max N] [--days N (default 30)]");
  console.error("Example: node scripts/promo-create.mjs RIPLAUNCH 100 --max 500 --days 30");
  process.exit(2);
}
if (!cleanPromoCode(code)) {
  console.error("Invalid code. Use 4-24 letters or numbers (hyphens and spaces are ignored).");
  process.exit(2);
}
const sql = getRipSql();
if (!sql) {
  console.error("RIP_DATABASE_URL is not set. Put it in the environment or in .env.local.");
  process.exit(2);
}
try {
  const row = await createPromoCode(sql, { code, credits, max: arg("max"), days: arg("days") });
  console.log("created " + row.code + " " + row.credits + " credits"
    + (row.maxUses != null ? " max " + row.maxUses : " unlimited")
    + (row.expiresAt ? " expires " + row.expiresAt : " no expiry"));
} catch (err) {
  console.error(String(err && err.message ? err.message : err));
  process.exit(1);
}
