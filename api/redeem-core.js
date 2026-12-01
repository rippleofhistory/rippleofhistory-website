// Promo-code redemption for The Rip in History. Uses only RIP_DATABASE_URL
// (the game's own Neon project, rip-in-history). No DATABASE_URL fallback:
// that is ww2hub's database.
import { neon } from "@neondatabase/serverless";

export const CODE_RE = /^[A-Z0-9]{4,24}$/;
export const PLAYER_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_CREDITS = 100000;
export const RATE_MAX = 8;
export const RATE_WINDOW_MS = 60 * 1000;

let ready = false;
const attempts = new Map();

export function getRipSql() {
  const url = String(process.env.RIP_DATABASE_URL || "").trim();
  if (!url || url === "undefined" || url === "null") return null;
  return neon(url);
}

export function cleanPromoCode(raw) {
  const s = String(raw || "").toUpperCase().replace(/\s+/g, "").replace(/-/g, "");
  return CODE_RE.test(s) ? s : null;
}

export function cleanPlayerId(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return PLAYER_RE.test(s) ? s : null;
}

function pruneAttempts(now) {
  for (const [key, stamps] of attempts) {
    const keep = stamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (keep.length) attempts.set(key, keep);
    else attempts.delete(key);
  }
}

export function rateLimited(keys) {
  const now = Date.now();
  if (attempts.size > 4000) pruneAttempts(now);
  const list = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
  for (const key of list) {
    const stamps = (attempts.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
    if (stamps.length >= RATE_MAX) return true;
  }
  for (const key of list) {
    const stamps = (attempts.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
    stamps.push(now);
    attempts.set(key, stamps);
  }
  return false;
}

// Like cloudsave-core / leaderboard-core: only runs when ENSURE_SCHEMA=1
// so cold starts don't wake Neon just to CREATE TABLE. Bootstrap with
// `node scripts/promo-create.mjs`, which always ensures the schema.
export async function ensurePromoSchema(sql) {
  if (ready || process.env.ENSURE_SCHEMA !== "1") return;
  await createPromoTables(sql);
  ready = true;
}

export async function createPromoTables(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS promo_codes (
      code text PRIMARY KEY,
      credits integer NOT NULL,
      max_uses integer NULL,
      uses integer NOT NULL DEFAULT 0,
      expires_at timestamptz NULL,
      active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT promo_codes_credits CHECK (credits > 0 AND credits <= 100000),
      CONSTRAINT promo_codes_max CHECK (max_uses IS NULL OR max_uses > 0),
      CONSTRAINT promo_codes_uses CHECK (uses >= 0)
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS promo_redemptions (
      code text NOT NULL REFERENCES promo_codes(code),
      player_id text NOT NULL,
      redeemed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (code, player_id)
    )`;
  await sql`CREATE INDEX IF NOT EXISTS promo_redemptions_player_idx ON promo_redemptions (player_id)`;
  ready = true;
}

export async function redeemCode(sql, body, rateKeys) {
  const code = cleanPromoCode(body && body.code);
  const playerId = cleanPlayerId(body && (body.playerId || body.player_id));
  if (!code || !playerId) return { status: 400, body: { ok: false, error: "invalid" } };
  if (rateLimited(["p:" + playerId].concat((rateKeys || []).map((k) => "k:" + k)))) {
    return { status: 429, body: { ok: false, error: "rate_limited" } };
  }
  await ensurePromoSchema(sql);

  // One statement so it stays atomic on Neon's HTTP driver (sql.transaction
  // only accepts a synchronous array of queries, not an async callback).
  try {
    const rows = await sql`
      WITH existing AS (
        SELECT code, credits, max_uses, uses, expires_at, active
        FROM promo_codes WHERE code = ${code}
      ),
      already AS (
        SELECT 1 FROM promo_redemptions
        WHERE code = ${code} AND player_id = ${playerId}
        LIMIT 1
      ),
      bumped AS (
        UPDATE promo_codes p
        SET uses = p.uses + 1
        FROM existing e
        WHERE p.code = e.code
          AND e.active = true
          AND (e.expires_at IS NULL OR e.expires_at > now())
          AND (p.max_uses IS NULL OR p.uses < p.max_uses)
          AND NOT EXISTS (SELECT 1 FROM already)
        RETURNING p.credits
      ),
      ins AS (
        INSERT INTO promo_redemptions (code, player_id)
        SELECT ${code}, ${playerId} FROM bumped
        RETURNING code
      )
      SELECT
        CASE
          WHEN NOT EXISTS (SELECT 1 FROM existing) OR NOT COALESCE((SELECT active FROM existing), false) THEN 'invalid'
          WHEN (SELECT expires_at FROM existing) IS NOT NULL AND (SELECT expires_at FROM existing) <= now() THEN 'expired'
          WHEN EXISTS (SELECT 1 FROM already) THEN 'already_redeemed'
          WHEN EXISTS (SELECT 1 FROM bumped) THEN 'ok'
          ELSE 'used_up'
        END AS result,
        (SELECT credits FROM bumped) AS credits`;
    const row = rows[0] || {};
    const result = String(row.result || "invalid");
    const statuses = { invalid: 400, expired: 410, used_up: 410, already_redeemed: 409, ok: 200 };
    if (result === "ok") return { status: 200, body: { ok: true, credits: Number(row.credits) } };
    return { status: statuses[result] || 400, body: { ok: false, error: result } };
  } catch (err) {
    const msg = String(err && (err.message || err));
    if (/unique|duplicate/i.test(msg)) return { status: 409, body: { ok: false, error: "already_redeemed" } };
    throw err;
  }
}

export async function createPromoCode(sql, opts) {
  await createPromoTables(sql);
  const code = cleanPromoCode(opts && opts.code);
  const credits = Math.floor(Number(opts && opts.credits));
  if (!code) throw new Error("invalid code (4-24 letters or numbers)");
  if (!Number.isFinite(credits) || credits < 1 || credits > MAX_CREDITS) throw new Error("credits must be 1-" + MAX_CREDITS);
  let maxUses = null;
  if (opts && opts.max != null && opts.max !== "") {
    maxUses = Math.floor(Number(opts.max));
    if (!Number.isFinite(maxUses) || maxUses < 1) throw new Error("max uses must be a positive integer");
  }
  let expiresAt = null;
  {
    // Default: codes expire after 30 days unless --days is given.
    const days = (opts && opts.days != null && opts.days !== "") ? Number(opts.days) : 30;
    if (!Number.isFinite(days) || days <= 0) throw new Error("days must be a positive number");
    expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }
  const existing = await sql`SELECT code FROM promo_codes WHERE code = ${code} LIMIT 1`;
  if (existing.length) throw new Error("code already exists: " + code);
  await sql`
    INSERT INTO promo_codes (code, credits, max_uses, expires_at, active)
    VALUES (${code}, ${credits}, ${maxUses}, ${expiresAt}, true)`;
  return { code, credits, maxUses, expiresAt: expiresAt ? expiresAt.toISOString() : null };
}
