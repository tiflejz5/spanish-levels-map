/*
 * pace-logic.js — pure logic of the plan to the goal date (stage 24): no DOM and no localStorage (tests: node tools/tests.js).
 *
 *   studyDaysLeft(today, date, perWeek)   study days from today up to the day before the date, at perWeek days a week
 *                                         (rounded, at least 1 while the date is ahead)
 *   plan(o)                               → { status, remaining, total, done, daysLeft, studyDays, rate, todayTarget,
 *                                             doneToday, pace: { n, per: "day" | "week" }, recentRate }
 *     o: { stops: [{ done, at: "YYYY-MM-DD" | null }], today, date, perWeek }
 *     status: "done" (nothing left), "past" (the date has come), "ahead", "on-track", "behind"
 *     rate = stops per study day still needed; recentRate = stops per study day passed in the last 14 days;
 *     ahead when recentRate ≥ 1.2 × rate, behind when < 0.8 × rate; with nothing passed yet in 14 days and a plan
 *     that needs more than 0.3 stops a day: behind, else on track
 *     pace: whole stops a day from 1.75 a day up (rounded up), else stops a week (rate × study days, rounded up), so a
 *     rate of 1.2 reads "8 stops a week" rather than an overstated "2 stops a day"
 *     todayTarget = the rate rounded (at least 1) minus the stops already passed today (never below 0)
 *   scopeLabel(levels, tracks)            "A1–A2 and <track title>" (consecutive levels as a range; track titles)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
  const RECENT = 14;

  function toDate(day) { const m = DAY.exec(day || ""); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null; }
  function daysBetween(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }

  function studyDaysLeft(today, date, perWeek) {
    const days = daysBetween(today, date);
    if (!(days > 0)) return 0;
    const n = Math.max(1, Math.min(7, Math.floor(perWeek) || 6));
    return Math.max(1, Math.round(days * n / 7));
  }

  function plan(o) {
    const stops = o.stops || [];
    const total = stops.length;
    const done = stops.filter(function (s) { return s.done; }).length;
    const remaining = total - done;
    const daysLeft = o.date && toDate(o.date) ? daysBetween(o.today, o.date) : null;
    const perWeek = Math.max(1, Math.min(7, Math.floor(o.perWeek) || 6));
    const doneToday = stops.filter(function (s) { return s.done && s.at === o.today; }).length;
    const since = stops.filter(function (s) { return s.done && s.at && daysBetween(s.at, o.today) >= 0 && daysBetween(s.at, o.today) < RECENT; }).length;
    const recentRate = since / (RECENT * perWeek / 7);
    const out = { status: "on-track", remaining: remaining, total: total, done: done, daysLeft: daysLeft, studyDays: 0, rate: 0,
      todayTarget: 0, doneToday: doneToday, pace: { n: 0, per: "day" }, recentRate: recentRate };
    if (!remaining) { out.status = "done"; return out; }
    if (daysLeft === null || daysLeft <= 0) { out.status = "past"; return out; }
    // Stops passed today still belong to today's work, so the rate is reckoned from the start of the day
    const studyDays = studyDaysLeft(o.today, o.date, perWeek);
    const rate = (remaining + doneToday) / studyDays;
    out.studyDays = studyDays;
    out.rate = rate;
    out.pace = rate >= 1.75 ? { n: Math.ceil(rate), per: "day" } : { n: Math.max(1, Math.ceil(rate * perWeek - 1e-9)), per: "week" };
    out.todayTarget = Math.max(0, Math.max(1, Math.round(rate)) - doneToday);
    if (recentRate >= 1.2 * rate) out.status = "ahead";
    else if (since === 0 ? rate > 0.3 : recentRate < 0.8 * rate) out.status = "behind";
    return out;
  }

  function scopeLabel(levels, tracks) {
    const parts = [];
    const lv = (levels || []).slice();
    let i = 0;
    while (i < lv.length) {
      let j = i;
      while (j + 1 < lv.length && lv[j + 1].index === lv[j].index + 1) j++;
      parts.push(j > i ? lv[i].id + "–" + lv[j].id : lv[i].id);
      i = j + 1;
    }
    const all = parts.concat(tracks || []);
    if (all.length <= 1) return all.join("");
    return all.slice(0, -1).join(", ") + " and " + all[all.length - 1];
  }

  LM.paceLogic = { studyDaysLeft: studyDaysLeft, plan: plan, scopeLabel: scopeLabel };
})(window.LM);
