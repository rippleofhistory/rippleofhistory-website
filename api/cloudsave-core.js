// Cloud save by recovery code for The Rip in History (game v7+). See the game repo store/cloud-save-server.md.
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const CODE_RE = /^RIP-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
const MAX_BYTES = 64 * 1024;
let ready = false;

// The game's own Neon project only. Deliberately no DATABASE_URL fallback (that is ww2hub's database).
export function getRipSql() {
  const url = String(process.env.RIP_DATABASE_URL || "").trim();
  if (!url || url === "undefined" || url === "null") return null;
  return neon(url);
}

export function cleanCode(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^RIP/, "");
  if (s.length !== 12) return null;
  const c = "RIP-" + s.slice(0, 4) + "-" + s.slice(4, 8) + "-" + s.slice(8, 12);
  return CODE_RE.test(c) ? c : null;
}
const keyOf = (code) => createHash("sha256").update("rip-cloud:" + code).digest("hex");

// Run once by hand in the rip-in-history Neon project (SQL editor) instead of on cold starts:
//   CREATE TABLE IF NOT EXISTS cloud_saves (code_hash text PRIMARY KEY, save jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
// Like leaderboard-core.js, this only runs when ENSURE_SCHEMA=1, so cold starts don't wake Neon.
export async function ensureCloudSchema(sql) {
  if (ready || process.env.ENSURE_SCHEMA !== "1") return;
  await sql`
    CREATE TABLE IF NOT EXISTS cloud_saves (
      code_hash text PRIMARY KEY,
      save jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`;
  ready = true;
}

export async function getCloud(sql, rawCode) {
  const code = cleanCode(rawCode);
  if (!code) return { status: 400, body: { error: "invalid code", save: null } };
  await ensureCloudSchema(sql);
  const rows = await sql`
    SELECT save, (EXTRACT(EPOCH FROM updated_at) * 1000)::bigint AS updated_at
    FROM cloud_saves WHERE code_hash = ${keyOf(code)} LIMIT 1`;
  if (!rows.length) return { status: 404, body: { save: null } };
  return { status: 200, body: { save: rows[0].save, updated_at: Number(rows[0].updated_at) } };
}

export async function putCloud(sql, body) {
  const code = cleanCode(body && body.code);
  if (!code) return { status: 400, body: { error: "invalid code" } };
  const save = body && body.save;
  if (!save || typeof save !== "object" || !save.save || typeof save.save !== "object") return { status: 400, body: { error: "invalid save" } };
  const json = JSON.stringify(save);
  if (json.length > MAX_BYTES) return { status: 413, body: { error: "save too large" } };
  // Era cap: seven eras (matches the era-7 change in 38abcd8).
  const u = Number(save.save.unlocked);
  if (!(u >= 1 && u <= 7)) save.save.unlocked = Math.max(1, Math.min(7, Math.floor(u) || 1));
  await ensureCloudSchema(sql);
  const rows = await sql`
    INSERT INTO cloud_saves (code_hash, save, updated_at)
    VALUES (${keyOf(code)}, ${JSON.stringify(save)}::jsonb, now())
    ON CONFLICT (code_hash) DO UPDATE SET save = EXCLUDED.save, updated_at = now()
    RETURNING (EXTRACT(EPOCH FROM updated_at) * 1000)::bigint AS updated_at`;
  return { status: 200, body: { saved: true, updated_at: Number(rows[0].updated_at) } };
}

export async function deleteCloud(sql, body) {
  const code = cleanCode(body && body.code);
  if (!code) return { status: 400, body: { error: "invalid code" } };
  await ensureCloudSchema(sql);
  await sql`DELETE FROM cloud_saves WHERE code_hash = ${keyOf(code)}`;
  return { status: 200, body: { deleted: true } };
}
