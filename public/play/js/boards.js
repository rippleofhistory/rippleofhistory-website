/* Rip in History: leaderboard periods, pure/boosted runs, local per-period bests, prize flags.
   Pure = a run with no continues, no bought weapon fired and no timed mount ridden.
   Weekly = ISO week starting Monday 00:00 UK time (Europe/London); Monthly = calendar month, UK time.
   Plain functions on window.ROH.BOARDS so the game and the tests share one rule set. */
(function () {
  const R = (window.ROH = window.ROH || {});
  const RUNS_KEY = "roh.runs";
  const MAX_RUNS = 300;
  const DIFFS = ["easy", "medium", "hard", "insane"];
  // Prize groundwork only. Nothing is awarded while this is false (see store/PRIZES.md).
  const PRIZES_ENABLED = false;
  const PRIZE_DIFFICULTY = "hard";

  let ukFmt = null;
  function ukParts(ts) {
    const d = new Date(ts == null ? Date.now() : ts);
    try {
      if (!ukFmt) ukFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
      const p = {};
      for (const x of ukFmt.formatToParts(d)) p[x.type] = x.value;
      return { y: +p.year, m: +p.month, d: +p.day };
    } catch (err) {
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
    }
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function monthKey(ts) { const p = ukParts(ts); return p.y + "-" + pad(p.m); }
  function weekKey(ts) {
    const p = ukParts(ts);
    // ISO-8601 week of the UK calendar date: Thursday decides the year.
    const date = new Date(Date.UTC(p.y, p.m - 1, p.d));
    const dow = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dow);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const wk = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
    return date.getUTCFullYear() + "-W" + pad(wk);
  }
  function periodKey(period, ts) {
    if (period === "week") return weekKey(ts);
    if (period === "month") return monthKey(ts);
    return "all";
  }
  function isPure(run) {
    return !!run && !run.boosted && !(run.continues > 0) && !run.boughtUsed;
  }
  function prizeEligible(run) {
    return isPure(run) && run.difficulty === PRIZE_DIFFICULTY;
  }
  function loadRuns() {
    try { const r = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]"); return Array.isArray(r) ? r : []; } catch (err) { return []; }
  }
  function saveRuns(r) {
    try { localStorage.setItem(RUNS_KEY, JSON.stringify(r)); } catch (err) { /* ignore */ }
  }
  // One row per finished run that scored. Trims the oldest low scores first, never this week's bests.
  function recordRun(run) {
    if (!run || !(run.score > 0)) return null;
    const at = run.at || Date.now();
    const row = {
      name: run.name || "KAEL",
      score: run.score | 0,
      era: run.era | 0,
      difficulty: DIFFS.indexOf(run.difficulty) >= 0 ? run.difficulty : "medium",
      boosted: !isPure(run),
      continues: run.continues | 0,
      at,
      week: weekKey(at),
      month: monthKey(at),
    };
    const rows = loadRuns();
    rows.push(row);
    if (rows.length > MAX_RUNS) {
      const wk = weekKey();
      rows.sort((a, b) => (b.week === wk) - (a.week === wk) || b.score - a.score);
      rows.length = MAX_RUNS;
    }
    saveRuns(rows);
    return row;
  }
  // Name the latest unnamed row once the player types a name on the score screen.
  function nameLatest(name, score) {
    const rows = loadRuns();
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].score === score) { rows[i].name = name; saveRuns(rows); return true; }
    }
    return false;
  }
  function filterRuns(rows, f) {
    const key = periodKey(f.period, f.now);
    return rows.filter((r) => {
      if (f.difficulty && r.difficulty !== f.difficulty) return false;
      if (f.pure && r.boosted) return false;
      if (f.period === "week" && r.week !== key) return false;
      if (f.period === "month" && r.month !== key) return false;
      return true;
    }).sort((a, b) => b.score - a.score);
  }
  function localTop(f, n) { return filterRuns(loadRuns(), f || {}).slice(0, n || 10); }
  // The query a period/pure-aware server would answer (store/leaderboard-server-change.md §9).
  function query(f) {
    const q = ["period=" + (f.period || "all"), "pure=" + (f.pure ? 1 : 0)];
    if (f.difficulty) q.push("difficulty=" + f.difficulty);
    return q.join("&");
  }
  // A server that ignores the new params returns plain rows with no echo; treat that as unsupported.
  function serverSupports(data, f) {
    return !!(data && data.filters && data.filters.period === (f.period || "all") && !!data.filters.pure === !!f.pure &&
      (!f.difficulty || data.filters.difficulty === f.difficulty) && Array.isArray(data.rows));
  }

  R.BOARDS = {
    RUNS_KEY, DIFFS, PRIZES_ENABLED, PRIZE_DIFFICULTY,
    ukParts, weekKey, monthKey, periodKey, isPure, prizeEligible,
    loadRuns, recordRun, nameLatest, filterRuns, localTop, query, serverSupports,
  };
})();
