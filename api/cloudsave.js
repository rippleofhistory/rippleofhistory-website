import { getRipSql as getSql, getCloud, putCloud, deleteCloud } from "./cloudsave-core.js";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
}
function readBody(req) {
  if (req.body == null || req.body === "") return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return req.body;
}
function query(req, key) {
  const q = req.query && typeof req.query === "object" ? req.query : {};
  if (q[key] != null) return String(q[key]);
  try { return new URL(req.url || "", "https://www.rippleofhistory.com").searchParams.get(key) || ""; } catch { return ""; }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method === "GET" && query(req, "probe")) {
    // Cheap: no database hit, so the probe can't wake or spend the database.
    res.status(getSql() ? 200 : 503).json({ ok: !!getSql(), v: 1 });
    return;
  }
  const sql = getSql();
  if (!sql) { res.status(503).json({ error: "cloud save offline" }); return; }
  try {
    let r;
    if (req.method === "GET") r = await getCloud(sql, query(req, "code"));
    else if (req.method === "POST") r = await putCloud(sql, readBody(req));
    else if (req.method === "DELETE") r = await deleteCloud(sql, readBody(req));
    else r = { status: 405, body: { error: "method" } };
    res.status(r.status).json(r.body);
  } catch (error) {
    res.status(502).json({ error: String(error.message || error) });
  }
}
