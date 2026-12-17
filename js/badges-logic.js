/*
 * badges-logic.js — pure logic of badges (stage 25): no DOM and no localStorage (tests: node tools/tests.js).
 * The list (ids, names, "how to earn", rules) is LM.APP.motivation.badges (js/config.js); this file only checks rules.
 *
 * facts: { stops, checkpoints, goalDays, longestStreak, studySeconds, cardAnswers, exam90: bool,
 *          levels: { <level id>: true when every stop is passed }, units: { <unit id>: true when every scenario is passed },
 *          cando: { reached, total } }
 *
 *   progress(def, facts)        → { now, of } (numbers for a "12 of 100" line; a yes/no rule gives 0 or 1 of 1)
 *   earned(def, facts)          → true when the rule is met
 *   newlyEarned(defs, facts, have)  → ids met now and not in have ({ id: day })
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  function num(v) { return typeof v === "number" && isFinite(v) && v > 0 ? v : 0; }
  function yes(b) { return { now: b ? 1 : 0, of: 1 }; }

  function progress(def, f) {
    f = f || {};
    const n = num(def.n) || 1;
    switch (def.kind) {
      case "stops": return { now: Math.min(n, num(f.stops)), of: n };
      case "checkpoints": return { now: Math.min(n, num(f.checkpoints)), of: n };
      case "goalDays": return { now: Math.min(n, num(f.goalDays)), of: n };
      case "streak": return { now: Math.min(n, num(f.longestStreak)), of: n };
      case "hours": return { now: Math.min(n, Math.floor(num(f.studySeconds) / 360) / 10), of: n };
      case "cards": return { now: Math.min(n, num(f.cardAnswers)), of: n };
      case "level": return yes(!!(f.levels && f.levels[def.level]));
      case "unit": return yes(!!(f.units && f.units[def.unit]));
      case "exam90": return yes(!!f.exam90);
      case "candoAll": {
        const c = f.cando || {};
        return { now: num(c.reached), of: num(c.total) || 1 };
      }
      default: return { now: 0, of: 1 };
    }
  }

  function earned(def, f) {
    const p = progress(def, f);
    if (def.kind === "candoAll" && !num((f && f.cando || {}).total)) return false;
    return p.now >= p.of;
  }

  function newlyEarned(defs, f, have) {
    return (defs || []).filter(function (d) { return !(have && have[d.id]) && earned(d, f); }).map(function (d) { return d.id; });
  }

  LM.badgesLogic = { progress: progress, earned: earned, newlyEarned: newlyEarned };
})(window.LM);
