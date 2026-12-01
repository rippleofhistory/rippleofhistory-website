import { getRipSql as getSql, redeemCode } from "./redeem-core.js";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
}
function readBody(req) {
  if (req.body == null || req.body === "") return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return req.body;
}
function clientKey(req) {
  const xf = req.headers && (req.headers["x-forwarded-for"] || req.headers["x-real-ip"]);
  if (xf) return String(Array.isArray(xf) ? xf[0] : xf).split(",")[0].trim();
  return "";
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }
  const sql = getSql();
  if (!sql) { res.status(503).json({ ok: false, error: "offline" }); return; }
  try {
    const r = await redeemCode(sql, readBody(req), [clientKey(req)].filter(Boolean));
    res.status(r.status).json(r.body);
  } catch (error) {
    res.status(502).json({ ok: false, error: "offline" });
  }
}
