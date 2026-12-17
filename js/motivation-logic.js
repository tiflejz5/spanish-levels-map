/*
 * motivation-logic.js — pure logic of XP, ranks, the goal streak and the daily goal (stage 23): no DOM and no localStorage
 * (tests: node tools/tests.js). Values come from LM.APP.motivation (js/config.js), passed in as cfg.
 *
 * XP has three sources:
 *   - events, saved once in the record: a trail stop / checkpoint / scenario the first time it is passed (awarded keys
 *     keep it even if the stop is later unticked), a finished exercise set (its points), the one-time seed;
 *   - derived each time: one XP per whole minute of active study (slm.studytime) and cfg.xp.cardGood per flashcard rated
 *     Good or Easy (the daily counters of slm.cards, so an undone rating takes its XP back);
 *   - the daily-goal bonus for every day in goalDays (a day enters goalDays once, when its minutes first reach the goal).
 *
 *   emptyRecord()                         { seeded, events: { day: xp }, awarded: { key: day }, goalDays: [], legacyDays: [], rank,
 *                                           badges: { id: day }, badgeSeeded: day | "", exam90: day | "", weekClosed: day | "" }
 *                                         (badges: stage 25; weekClosed: the Monday of the week whose summary was closed, stage 27)
 *   normalizeRecord(raw, isDay)           a clean copy (import, damaged data)
 *   award(rec, key, day, xp)              → true when the key is new (adds the event XP); a known key changes nothing
 *   addEvent(rec, day, xp)                adds XP to a day without a key (a finished set)
 *   seed(rec, today, src)                 once: src.activityDays before today → legacyDays (they keep the streak, no bonus);
 *                                         src.setBests [{ id, score, date }] → events (each set once, its best score)
 *   markGoal(rec, day, minutes, goal)     → true when the day just reached the goal (added to goalDays)
 *   totals(rec, src, cfg)                 → { total, events, minutes, cards, goal, byDay: { day: xp } }
 *                                           src: { studyDays: { day: seconds }, cardsDaily: { day: { good } } }
 *   rankThresholds(cfg)                   → [0, …] XP needed for each rank
 *   rankOf(xp, cfg)                       → { index, name, next, from, to, into, need, progress (0–1), top }
 *   streak(days, today, cfg)              → { current, longest, freezes, frozen: [day…], todayDone }
 *                                           a missed day is saved by a freeze when one is left and the day before was not
 *                                           itself a saved day; each cfg.freezeEvery streak days earn one (at most cfg.maxFreezes);
 *                                           a broken streak loses its freezes; today never breaks the streak (it is not over)
 *   goalRing(minutes, goal)               → { minutes, goal, progress (0–1), done }
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
  const KEY = /^[a-z]{2,8}:[a-z0-9][a-z0-9-]{0,99}$/;
  const MAX_DAYS = 1000;

  function pad(n) { return String(n).padStart(2, "0"); }
  function toDate(day) { const m = DAY.exec(day || ""); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null; }
  function fromDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function isDayStr(v) { return typeof v === "string" && !!toDate(v) && fromDate(toDate(v)) === v; }
  function addDays(day, n) { const d = toDate(day); d.setDate(d.getDate() + n); return fromDate(d); }
  function int(v, max) { return typeof v === "number" && isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0; }

  function emptyRecord() { return { seeded: "", events: {}, awarded: {}, goalDays: [], legacyDays: [], rank: 0, badges: {}, badgeSeeded: "", exam90: "", weekClosed: "" }; }

  function dayList(raw, okDay) {
    return Array.from(new Set((Array.isArray(raw) ? raw : []).filter(okDay))).sort().slice(-MAX_DAYS);
  }

  function normalizeRecord(raw, isDay) {
    const okDay = isDay || isDayStr;
    const out = emptyRecord();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    out.seeded = okDay(raw.seeded) ? raw.seeded : "";
    const ev = raw.events && typeof raw.events === "object" ? raw.events : {};
    Object.keys(ev).filter(okDay).sort().slice(-MAX_DAYS).forEach(function (d) { const x = int(ev[d], 100000); if (x) out.events[d] = x; });
    const aw = raw.awarded && typeof raw.awarded === "object" ? raw.awarded : {};
    Object.keys(aw).slice(0, 5000).forEach(function (k) { if (KEY.test(k)) out.awarded[k] = okDay(aw[k]) ? aw[k] : (out.seeded || "2000-01-01"); });
    out.goalDays = dayList(raw.goalDays, okDay);
    out.legacyDays = dayList(raw.legacyDays, okDay);
    out.rank = int(raw.rank, 100);
    const bd = raw.badges && typeof raw.badges === "object" && !Array.isArray(raw.badges) ? raw.badges : {};
    Object.keys(bd).slice(0, 200).forEach(function (id) { if (/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) && okDay(bd[id])) out.badges[id] = bd[id]; });
    out.badgeSeeded = okDay(raw.badgeSeeded) ? raw.badgeSeeded : "";
    out.exam90 = okDay(raw.exam90) ? raw.exam90 : "";
    out.weekClosed = okDay(raw.weekClosed) ? raw.weekClosed : "";
    return out;
  }

  function addEvent(rec, day, xp) {
    const x = int(xp, 100000);
    if (!x || !isDayStr(day)) return;
    rec.events[day] = (rec.events[day] || 0) + x;
  }

  function award(rec, key, day, xp) {
    if (!KEY.test(key) || rec.awarded[key]) return false;
    rec.awarded[key] = isDayStr(day) ? day : "2000-01-01";
    addEvent(rec, day, xp);
    return true;
  }

  function seed(rec, today, src) {
    if (rec.seeded) return rec;
    src = src || {};
    rec.legacyDays = dayList((src.activityDays || []).filter(function (d) { return d < today; }), isDayStr);
    (src.setBests || []).forEach(function (s) {
      if (s && typeof s.id === "string") award(rec, "set:" + s.id, isDayStr(s.date) ? s.date : today, s.score);
    });
    rec.seeded = today;
    return rec;
  }

  function markGoal(rec, day, minutes, goal) {
    if (!isDayStr(day) || !(goal > 0) || !(minutes >= goal) || rec.goalDays.indexOf(day) !== -1) return false;
    rec.goalDays.push(day);
    rec.goalDays.sort();
    return true;
  }

  function totals(rec, src, cfg) {
    const xp = (cfg && cfg.xp) || {};
    const byDay = {};
    const add = function (d, x) { if (x > 0) byDay[d] = (byDay[d] || 0) + x; };
    let events = 0, minutes = 0, cards = 0, goal = 0;
    Object.keys(rec.events || {}).forEach(function (d) { events += rec.events[d]; add(d, rec.events[d]); });
    const study = (src && src.studyDays) || {};
    Object.keys(study).forEach(function (d) { const x = Math.floor((study[d] || 0) / 60) * (xp.minute || 0); minutes += x; add(d, x); });
    const daily = (src && src.cardsDaily) || {};
    Object.keys(daily).forEach(function (d) { const x = int(daily[d] && daily[d].good, 100000) * (xp.cardGood || 0); cards += x; add(d, x); });
    (rec.goalDays || []).forEach(function (d) { goal += xp.dailyGoal || 0; add(d, xp.dailyGoal || 0); });
    return { total: events + minutes + cards + goal, events: events, minutes: minutes, cards: cards, goal: goal, byDay: byDay };
  }

  function rankThresholds(cfg) {
    const out = [0];
    for (let n = 1; n < cfg.ranks.length; n++) out.push(out[n - 1] + Math.round(cfg.rankBase * Math.pow(n, cfg.rankExp)));
    return out;
  }

  function rankOf(xp, cfg) {
    const t = rankThresholds(cfg);
    let i = 0;
    while (i + 1 < t.length && xp >= t[i + 1]) i++;
    const top = i === t.length - 1;
    const from = t[i], to = top ? t[i] : t[i + 1];
    return {
      index: i, name: cfg.ranks[i], next: top ? null : cfg.ranks[i + 1], from: from, to: to,
      into: xp - from, need: top ? 0 : to - xp, progress: top ? 1 : (xp - from) / (to - from), top: top
    };
  }

  function streak(days, today, cfg) {
    const every = (cfg && cfg.freezeEvery) || 7, max = (cfg && cfg.maxFreezes) || 0;
    const set = new Set((days || []).filter(isDayStr));
    const sorted = Array.from(set).sort();
    const res = { current: 0, longest: 0, freezes: 0, frozen: [], todayDone: set.has(today) };
    if (!sorted.length || sorted[0] > today) return res;
    let cur = 0, since = 0, freezes = 0, frozen = [], prevFrozen = false;
    for (let d = sorted[0]; d <= today; d = addDays(d, 1)) {
      if (set.has(d)) {
        cur++; since++; prevFrozen = false;
        if (since >= every) { since = 0; freezes = Math.min(max, freezes + 1); }
      } else if (d === today) {
        break;
      } else if (freezes > 0 && !prevFrozen && cur > 0) {
        freezes--; frozen.push(d); prevFrozen = true;
      } else {
        cur = 0; since = 0; freezes = 0; frozen = []; prevFrozen = false;
      }
      if (cur > res.longest) res.longest = cur;
    }
    res.current = cur; res.freezes = freezes; res.frozen = frozen;
    return res;
  }

  function goalRing(minutes, goal) {
    const m = Math.max(0, Math.floor(minutes || 0)), g = Math.max(1, Math.floor(goal || 1));
    return { minutes: m, goal: g, progress: Math.min(1, m / g), done: m >= g };
  }

  LM.motivationLogic = {
    emptyRecord: emptyRecord, normalizeRecord: normalizeRecord, award: award, addEvent: addEvent, seed: seed,
    markGoal: markGoal, totals: totals, rankThresholds: rankThresholds, rankOf: rankOf, streak: streak, goalRing: goalRing
  };
})(window.LM);
