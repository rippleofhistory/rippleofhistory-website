// Daily missions and the login streak (v7). No ads in this game: these are the "come back tomorrow"
// rewards instead of rewarded videos. Pure logic + save data; game.js feeds events and draws the UI.
//
//   Missions: three a day (one easy, one medium, one hard), picked from the GMT date so every player gets
//   the same three. Progress resets at midnight GMT with the daily reward. Finishing all three pays a bonus.
//   Streak: collecting the daily reward on consecutive GMT days grows a bonus on top of the base 100.
(() => {
  "use strict";
  const R = (window.ROH = window.ROH || {});

  const POOL = {
    easy: [
      { id: "kills40", text: "Defeat 40 foes", ev: "kill", goal: 40, reward: 20 },
      { id: "coins12", text: "Pick up 12 coins", ev: "coin", goal: 12, reward: 20 },
      { id: "boss1", text: "Beat a boss", ev: "boss", goal: 1, reward: 25 },
    ],
    medium: [
      { id: "parry4", text: "Parry 4 attacks", ev: "parry", goal: 4, reward: 30 },
      { id: "mega4", text: "Finish 4 foes with a MEGA", ev: "mega", goal: 4, reward: 30 },
      { id: "eras2", text: "Clear 2 eras", ev: "era", goal: 2, reward: 30 },
      { id: "kills100", text: "Defeat 100 foes", ev: "kill", goal: 100, reward: 30 },
    ],
    hard: [
      { id: "bossNoCont", text: "Beat a boss with no continue that run", ev: "bossNoCont", goal: 1, reward: 40 },
      { id: "bossFlawless", text: "Beat a boss without taking a hit on that life", ev: "bossFlawless", goal: 1, reward: 40 },
      { id: "bossHard", text: "Beat a boss on Hard", ev: "bossHard", goal: 1, reward: 40 },
    ],
  };
  const ALL_DONE_BONUS = 30;
  const STREAK_STEP = 10;   // +10 credits per day in a row...
  const STREAK_CAP = 7;     // ...up to day 7 (+60), then it stays there

  function gmtDay(t) { return new Date(t == null ? Date.now() : t).toISOString().slice(0, 10); }
  function prevDay(day) {
    const t = Date.parse(day + "T12:00:00Z");
    return Number.isFinite(t) ? gmtDay(t - 86400000) : "";
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function forDay(day) {
    const h = hash("rip-missions:" + day);
    return [
      POOL.easy[h % POOL.easy.length],
      POOL.medium[(h >>> 8) % POOL.medium.length],
      POOL.hard[(h >>> 16) % POOL.hard.length],
    ];
  }

  let state = { day: "", prog: {}, paid: {}, bonus: false };
  let streak = { day: "", n: 0 };

  function roll(day) {
    const d = day || gmtDay();
    if (state.day !== d) state = { day: d, prog: {}, paid: {}, bonus: false };
    return d;
  }
  function today() {
    roll();
    return forDay(state.day).map((m) => {
      const n = Math.min(m.goal, state.prog[m.id] | 0);
      return Object.assign({}, m, { n, done: n >= m.goal, paid: !!state.paid[m.id] });
    });
  }
  // Feed one event. Returns { done: [mission...], bonus: credits or 0 } for anything that just finished.
  // The caller pays the credits (so this module never touches the wallet).
  function bump(ev, n) {
    roll();
    const out = { done: [], bonus: 0 };
    for (const m of forDay(state.day)) {
      if (m.ev !== ev || state.paid[m.id]) continue;
      state.prog[m.id] = Math.min(m.goal, (state.prog[m.id] | 0) + (n == null ? 1 : n | 0));
      if (state.prog[m.id] >= m.goal) {
        state.paid[m.id] = true;
        out.done.push(m);
      }
    }
    if (out.done.length && !state.bonus && forDay(state.day).every((m) => state.paid[m.id])) {
      state.bonus = true;
      out.bonus = ALL_DONE_BONUS;
    }
    return out;
  }
  function load(s) {
    const o = s && typeof s === "object" ? s : {};
    const m = o.missions && typeof o.missions === "object" ? o.missions : {};
    state = {
      day: typeof m.day === "string" ? m.day.slice(0, 10) : "",
      prog: m.prog && typeof m.prog === "object" ? Object.assign({}, m.prog) : {},
      paid: m.paid && typeof m.paid === "object" ? Object.assign({}, m.paid) : {},
      bonus: !!m.bonus,
    };
    const st = o.streak && typeof o.streak === "object" ? o.streak : {};
    streak = { day: typeof st.day === "string" ? st.day.slice(0, 10) : "", n: Math.max(0, Math.min(9999, st.n | 0)) };
    roll();
  }
  function toJSON() { return { missions: state, streak }; }

  // Streak for a claim made on `day` (default today). Pure preview: does not change anything.
  function streakPreview(day) {
    const d = day || gmtDay();
    if (streak.day === d) return { n: streak.n, bonus: bonusFor(streak.n), claimed: true };
    const n = streak.day && streak.day === prevDay(d) ? streak.n + 1 : 1;
    return { n, bonus: bonusFor(n), claimed: false };
  }
  function bonusFor(n) { return Math.max(0, Math.min(n, STREAK_CAP) - 1) * STREAK_STEP; }
  // Record the claim; returns the streak bonus credits to add on top of the base daily reward.
  function claimStreak(day) {
    const d = day || gmtDay();
    const p = streakPreview(d);
    if (p.claimed) return 0;
    streak = { day: d, n: p.n };
    return p.bonus;
  }

  R.MISSIONS = {
    POOL, ALL_DONE_BONUS, STREAK_STEP, STREAK_CAP,
    gmtDay, prevDay, forDay, today, bump, load, toJSON,
    streakPreview, claimStreak, bonusFor,
    streak: () => Object.assign({}, streak),
  };
})();
