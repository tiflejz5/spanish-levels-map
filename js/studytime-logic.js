/*
 * studytime-logic.js — pure logic of the study-time counter (stage 22): no DOM and no localStorage
 * (tests: node tools/tests.js).
 *
 *   KINDS                                  activity kinds: topic, quiz, practice, review, scenario, lab
 *   IDLE_MS, MAX_STEP_MS                   60 s without input stops the clock; one tick never adds more than 5 s
 *   kindOfView(view, ctx)                  → a kind or null (null = the page does not count: home, Stats, settings…)
 *                                            ctx: { trackPage, engineKind, dailyKind }
 *   accrue(lastTick, now, ctx)             → ms to add for the time between two ticks; ctx: { visible, kind, lastInput }
 *                                            counts only while the tab is visible, a learning page is open and the last
 *                                            input is at most IDLE_MS old (time after lastInput + IDLE_MS is not counted)
 *   emptyRecord()                          { days: {}, seeded: "" }
 *   normalizeRecord(raw, isDay)            a clean copy (import, damaged data): whole seconds 0–86 400 per kind and day
 *   addSeconds(rec, day, kind, sec)        adds whole seconds (in place); → rec
 *   daySeconds(rec, day)                   all kinds of one day
 *   summary(rec, today)                    { today, week, total, last7: [{ day, sec }], average } (seconds; week = Mon–Sun)
 *   heatLevel(minutes)                     0–4: none, < 10, < 20, < 40, 40 + minutes
 *   seedFromCards(rec, cardsDaily, today)  one-time seed: minutes of flashcard sessions before today → "review" (in place)
 *   formatDuration(sec)                    "0 min", "12 min", "1 h 05 min", "3 h"
 *
 * Saved per profile in slm.studytime (js/profile-data.js); the clock itself is js/studytime.js.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const KINDS = ["topic", "quiz", "practice", "review", "scenario", "lab"];
  const IDLE_MS = 60000;
  const MAX_STEP_MS = 5000;
  const DAY_SEC = 86400;
  const MAX_DAYS = 800;
  const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
  const HEAT = [10, 20, 40]; // minutes: level 1 below 10, 2 below 20, 3 below 40, 4 from 40

  function pad(n) { return String(n).padStart(2, "0"); }
  function toDate(day) { const m = DAY.exec(day || ""); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null; }
  function fromDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(day, n) { const d = toDate(day); d.setDate(d.getDate() + n); return fromDate(d); }
  function weekStart(day) { const d = toDate(day); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return fromDate(d); }
  function isDayStr(v) { return typeof v === "string" && !!toDate(v) && fromDate(toDate(v)) === v; }
  function isKind(k) { return KINDS.indexOf(k) !== -1; }

  /** Which kind of learning a view is. Views not listed here (home, Stats, Today, settings, trail map…) do not count. */
  function kindOfView(view, ctx) {
    ctx = ctx || {};
    if (view === "page") return ctx.trackPage ? "scenario" : "topic";
    if (view === "exercises") return isKind(ctx.engineKind) ? ctx.engineKind : "practice";
    if (view === "review" || view === "cards" || view === "mistakes" || view === "listen") return "review";
    if (view === "lab") return "lab";
    if (view === "daily") return isKind(ctx.dailyKind) ? ctx.dailyKind : null;
    return null;
  }

  function accrue(lastTick, now, ctx) {
    if (!ctx || !ctx.visible || !isKind(ctx.kind)) return 0;
    if (typeof lastTick !== "number" || typeof now !== "number" || now <= lastTick) return 0;
    const end = Math.min(now, (typeof ctx.lastInput === "number" ? ctx.lastInput : -Infinity) + IDLE_MS);
    return Math.max(0, Math.min(MAX_STEP_MS, end - lastTick));
  }

  function emptyRecord() { return { days: {}, seeded: "" }; }

  function secOf(v) { return typeof v === "number" && isFinite(v) && v > 0 ? Math.min(DAY_SEC, Math.floor(v)) : 0; }

  function normalizeRecord(raw, isDay) {
    const okDay = isDay || isDayStr;
    const out = emptyRecord();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    const src = raw.days && typeof raw.days === "object" && !Array.isArray(raw.days) ? raw.days : {};
    Object.keys(src).filter(okDay).sort().slice(-MAX_DAYS).forEach(function (day) {
      const d = src[day];
      if (!d || typeof d !== "object") return;
      const clean = {};
      KINDS.forEach(function (k) { const s = secOf(d[k]); if (s) clean[k] = s; });
      if (Object.keys(clean).length) out.days[day] = clean;
    });
    out.seeded = okDay(raw.seeded) ? raw.seeded : "";
    return out;
  }

  function addSeconds(rec, day, kind, sec) {
    const s = secOf(sec);
    if (!s || !isKind(kind) || !isDayStr(day)) return rec;
    const d = rec.days[day] || (rec.days[day] = {});
    d[kind] = Math.min(DAY_SEC, (d[kind] || 0) + s);
    const days = Object.keys(rec.days);
    if (days.length > MAX_DAYS) days.sort().slice(0, days.length - MAX_DAYS).forEach(function (x) { delete rec.days[x]; });
    return rec;
  }

  function daySeconds(rec, day) {
    const d = rec && rec.days && rec.days[day];
    if (!d) return 0;
    return Math.min(DAY_SEC, KINDS.reduce(function (s, k) { return s + (d[k] || 0); }, 0));
  }

  function summary(rec, today) {
    const total = Object.keys((rec && rec.days) || {}).reduce(function (s, day) { return s + daySeconds(rec, day); }, 0);
    let week = 0;
    const from = weekStart(today);
    for (let i = 0; i < 7; i++) { const day = addDays(from, i); if (day <= today) week += daySeconds(rec, day); }
    const last7 = [];
    for (let i = 6; i >= 0; i--) { const day = addDays(today, -i); last7.push({ day: day, sec: daySeconds(rec, day) }); }
    const average = Math.round(last7.reduce(function (s, x) { return s + x.sec; }, 0) / 7);
    return { today: daySeconds(rec, today), week: week, total: total, last7: last7, average: average };
  }

  function heatLevel(minutes) {
    const m = typeof minutes === "number" && minutes > 0 ? minutes : 0;
    if (m < 1) return 0;
    let lvl = 1;
    HEAT.forEach(function (t) { if (m >= t) lvl++; });
    return lvl;
  }

  function seedFromCards(rec, cardsDaily, today) {
    if (rec.seeded) return rec;
    Object.keys(cardsDaily || {}).forEach(function (day) {
      const x = cardsDaily[day];
      if (!isDayStr(day) || day >= today || !x || typeof x.minutes !== "number") return;
      addSeconds(rec, day, "review", Math.round(x.minutes) * 60);
    });
    rec.seeded = today;
    return rec;
  }

  function formatDuration(sec) {
    const min = Math.floor(secOf(sec) / 60);
    const h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + " min";
    return m ? h + " h " + pad(m) + " min" : h + " h";
  }

  LM.studyTimeLogic = {
    KINDS: KINDS, IDLE_MS: IDLE_MS, MAX_STEP_MS: MAX_STEP_MS,
    kindOfView: kindOfView, accrue: accrue,
    emptyRecord: emptyRecord, normalizeRecord: normalizeRecord, addSeconds: addSeconds, daySeconds: daySeconds,
    summary: summary, heatLevel: heatLevel, seedFromCards: seedFromCards, formatDuration: formatDuration,
    weekStart: weekStart, addDays: addDays
  };
})(window.LM);
