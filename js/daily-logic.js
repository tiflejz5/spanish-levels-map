/*
 * daily-logic.js — pure logic of the daily session and the weekly goal (stage 9): no DOM and no localStorage
 * (tests: node tools/tests.js).
 *
 *   reviewSize({ queue, newAvailable, cap })  → { max, extraNew }  part (a): due items and today's new ones, capped;
 *                                               when fewer are queued, extra new cards fill up to the cap
 *   plan({ queue, newAvailable, stop, weakTopics, cap })
 *                                             → { steps: [{ kind: "review", max, extraNew } | { kind: "read", stop }
 *                                                | { kind: "quiz", stop } | { kind: "weak" }], empty }
 *                                               order: reviews, the next trail stop's key sentences, its quiz;
 *                                               nothing to review and no stop left → the weak-spots set
 *                                               stop = { id, title, level, hasPage, hasQuiz } | null
 *   keySentences(blocks)                      → { heading, table } | null  the first table of the "Examples" or "Key phrases"
 *                                               section of a parsed topic page (LM.markdown.parse), "Words" as a fallback
 *   weekStart(day)                            → the Monday of the local week of "YYYY-MM-DD"
 *   weekStops(stops, today, isDone)           → trail stops passed Monday–Sunday of today's week (local time);
 *                                               stops = slm.trail stops map, isDone(id) = the stop is still passed now
 *   daysUntil(day, today)                     → whole days to the goal date, or null without a date
 *   introDue(lastDay, today)                  → the full Today intro animation runs once a day
 *   parseSource(value)                        → { kind: "course" | "track" | "alternate", track } (prefs dailySource, spec 14)
 *   chooseStop(source, course, track, days)   → { stop, from: "course" | "track" | null }: which stop the session takes;
 *                                               alternate = course on an even number of study days before today, else the
 *                                               track; an empty side falls back to the other
 *   daysBefore(days, today)                   → study days strictly before today
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const CAP = 15;            // review items in one daily session
  const WEEKLY_TARGET = 5;   // trail stops a week (default)
  const SECTIONS = ["examples", "key phrases"];
  const FALLBACK = ["words"];
  const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

  function pad(n) { return String(n).padStart(2, "0"); }
  function toDate(day) {
    const m = DAY.exec(day || "");
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null;
  }
  function fromDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(day, n) { const d = toDate(day); d.setDate(d.getDate() + n); return fromDate(d); }
  function count(n) { return typeof n === "number" && isFinite(n) && n > 0 ? Math.floor(n) : 0; }

  function reviewSize(o) {
    const cap = count(o.cap) || CAP;
    const queue = Math.min(cap, count(o.queue));
    const extraNew = Math.min(count(o.newAvailable), cap - queue);
    return { max: queue + extraNew, extraNew: extraNew };
  }

  function plan(o) {
    const steps = [];
    const r = reviewSize(o);
    if (r.max) steps.push({ kind: "review", max: r.max, extraNew: r.extraNew });
    const stop = o.stop || null;
    if (stop && stop.hasPage) steps.push({ kind: "read", stop: stop });
    if (stop && stop.hasQuiz) steps.push({ kind: "quiz", stop: stop });
    if (!steps.length && count(o.weakTopics)) steps.push({ kind: "weak" });
    return { steps: steps, empty: !steps.length };
  }

  /** The first table in the level-2 section whose heading is one of names (a section without a table does not count). */
  function tableIn(blocks, names) {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.type !== "heading" || b.level !== 2 || names.indexOf(String(b.text).trim().toLowerCase()) === -1) continue;
      for (let j = i + 1; j < blocks.length; j++) {
        const x = blocks[j];
        if (x.type === "heading" && x.level <= 2) break;
        if (x.type === "table") return { heading: String(b.text).trim(), table: x };
      }
    }
    return null;
  }

  function keySentences(blocks) {
    return tableIn(blocks || [], SECTIONS) || tableIn(blocks || [], FALLBACK);
  }

  /** Monday = 1 … Sunday = 0 in getDay(); the week starts on Monday. */
  function weekStart(day) {
    const d = toDate(day);
    const back = (d.getDay() + 6) % 7;
    return addDays(day, -back);
  }

  function localDayOf(iso) {
    if (typeof iso !== "string" || !iso) return null;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : fromDate(d);
  }

  function weekStops(stops, today, isDone) {
    const from = weekStart(today), to = addDays(from, 6);
    let n = 0;
    Object.keys(stops || {}).forEach(function (id) {
      const rec = stops[id];
      if (!rec || rec.done !== true || rec.via === "skip" || (isDone && !isDone(id))) return;
      const day = localDayOf(rec.at);
      if (day && day >= from && day <= to) n++;
    });
    return n;
  }

  function daysUntil(day, today) {
    const a = toDate(today), b = toDate(day);
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000);
  }

  function introDue(lastDay, today) { return lastDay !== today; }

  const DEFAULT_SOURCE = "alternate";

  function parseSource(v) {
    if (v === "course" || v === "alternate") return { kind: v, track: null };
    const m = /^track:([a-z]{3,12})$/.exec(typeof v === "string" ? v : "");
    return m ? { kind: "track", track: m[1] } : { kind: DEFAULT_SOURCE, track: null };
  }

  function chooseStop(source, course, track, days) {
    const s = parseSource(source);
    let pick;
    if (s.kind === "course") pick = course ? "course" : track ? "track" : null;
    else if (s.kind === "track") pick = track ? "track" : course ? "course" : null;
    else if (course && track) pick = (days || 0) % 2 === 0 ? "course" : "track";
    else pick = course ? "course" : track ? "track" : null;
    return { stop: pick === "course" ? course : pick === "track" ? track : null, from: pick };
  }

  function daysBefore(days, today) { return (days || []).filter(function (d) { return d < today; }).length; }

  LM.dailyLogic = {
    CAP: CAP, WEEKLY_TARGET: WEEKLY_TARGET, DEFAULT_SOURCE: DEFAULT_SOURCE, parseSource: parseSource, chooseStop: chooseStop, daysBefore: daysBefore,
    reviewSize: reviewSize, plan: plan, keySentences: keySentences,
    weekStart: weekStart, weekStops: weekStops, daysUntil: daysUntil, introDue: introDue
  };
})(window.LM);
