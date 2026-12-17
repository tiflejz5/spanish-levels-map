/*
 * week-logic.js — pure logic of the week summary (stage 27): no DOM and no localStorage (tests: node tools/tests.js).
 * The learner is compared only with themself: this week with last week.
 *
 *   weekStart(day)                  the Monday of the local week of "YYYY-MM-DD"
 *   spans(today)                    → { now: { from, to }, before: { from, to }, days }
 *                                     this week from Monday to today against the same days of last week (a fair race
 *                                     on a Wednesday); days = how many days each span has (1–7)
 *   lastWeeks(today)                → { now, before } the whole previous week (Mon–Sun) against the week before it
 *                                     (the Monday card on Today)
 *   collect(src, span)              → { minutes, xp, stops, scenarios, checkpoints, newCards, newWords, answers, correct,
 *                                       accuracy (0–100 whole percent, or null with fewer than MIN_ANSWERS answers) }
 *     src: { studySec: { day: seconds }, xpByDay: { day: xp }, nodes: [{ day, type: "stop" | "scenario" | "checkpoint" }],
 *            cardsDaily: { day: { new } }, wordDays: [day…], attempts: [{ day, correct }] }
 *   compare(now, before)            → [{ key, now, before, diff, dir: "up" | "down" | "same" | "none" }] in ROWS order;
 *                                     accuracy compares percentage points, "none" when one side has too few answers
 *   any(stats)                      true when the stats have anything at all (a week with no learning is quiet)
 *   mondayDue(today, closed)        true on a Monday whose previous week was not closed yet (closed = that week's Monday)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MIN_ANSWERS = 5;
  const ROWS = ["minutes", "xp", "stops", "scenarios", "newWords", "newCards", "accuracy"];

  function pad(n) { return String(n).padStart(2, "0"); }
  function toDate(day) { const m = DAY.exec(day || ""); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null; }
  function fromDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(day, n) { const d = toDate(day); d.setDate(d.getDate() + n); return fromDate(d); }
  function weekStart(day) { const d = toDate(day); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return fromDate(d); }
  function inSpan(day, span) { return typeof day === "string" && day >= span.from && day <= span.to; }
  function num(x) { return typeof x === "number" && isFinite(x) && x > 0 ? x : 0; }

  function spans(today) {
    const from = weekStart(today);
    const days = Math.round((toDate(today) - toDate(from)) / 86400000) + 1;
    const bFrom = addDays(from, -7);
    return { now: { from: from, to: today }, before: { from: bFrom, to: addDays(bFrom, days - 1) }, days: days };
  }

  function lastWeeks(today) {
    const from = addDays(weekStart(today), -7);
    return { now: { from: from, to: addDays(from, 6) }, before: { from: addDays(from, -7), to: addDays(from, -1) } };
  }

  function sumDays(map, span, pick) {
    let s = 0;
    Object.keys(map || {}).forEach(function (d) { if (inSpan(d, span)) s += num(pick ? pick(map[d]) : map[d]); });
    return s;
  }

  function collect(src, span) {
    src = src || {};
    const nodes = (src.nodes || []).filter(function (n) { return n && inSpan(n.day, span); });
    const count = function (t) { return nodes.filter(function (n) { return n.type === t; }).length; };
    const att = (src.attempts || []).filter(function (a) { return a && inSpan(a.day, span); });
    const correct = att.filter(function (a) { return a.correct === true; }).length;
    return {
      minutes: Math.floor(sumDays(src.studySec, span) / 60),
      xp: Math.round(sumDays(src.xpByDay, span)),
      stops: count("stop"), scenarios: count("scenario"), checkpoints: count("checkpoint"),
      newCards: Math.floor(sumDays(src.cardsDaily, span, function (x) { return x && x.new; })),
      newWords: (src.wordDays || []).filter(function (d) { return inSpan(d, span); }).length,
      answers: att.length, correct: correct,
      accuracy: att.length >= MIN_ANSWERS ? Math.round(correct / att.length * 100) : null
    };
  }

  function compare(now, before) {
    return ROWS.map(function (key) {
      const a = now[key], b = before[key];
      if (a === null || b === null || a === undefined || b === undefined) return { key: key, now: a == null ? null : a, before: b == null ? null : b, diff: null, dir: "none" };
      const diff = a - b;
      return { key: key, now: a, before: b, diff: diff, dir: diff > 0 ? "up" : diff < 0 ? "down" : "same" };
    });
  }

  function any(s) { return !!(s && (s.minutes || s.xp || s.stops || s.scenarios || s.checkpoints || s.newCards || s.newWords || s.answers)); }

  function mondayDue(today, closed) {
    const d = toDate(today);
    if (!d || d.getDay() !== 1) return false;
    return closed !== addDays(today, -7);
  }

  LM.weekLogic = {
    MIN_ANSWERS: MIN_ANSWERS, ROWS: ROWS,
    weekStart: weekStart, addDays: addDays, spans: spans, lastWeeks: lastWeeks, collect: collect, compare: compare, any: any, mondayDue: mondayDue
  };
})(window.LM);
