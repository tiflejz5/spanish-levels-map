/*
 * map-logic.js — pure logic of the live map (stage 26): where "You are here" stands on the route of the six places.
 * No DOM (tests: node tools/tests.js).
 *
 *   routePosition(stats, cur)   → { at, from, to, frac }
 *     stats: [{ id, percent, soon }] in route order; cur: the index of the current place (js/today.js currentIndex)
 *     at = cur + the current place's percent / 100, so the marker stands part of the way to the next place;
 *     on the last place, or when the next one is "soon" and the current one is complete, it stays on the place.
 *     from / to: the indexes of the segment (to = from when the marker is on a place); frac: 0–1 inside the segment
 *   lengthAt(lengths, at)       → the path length at a fractional station index, from lengths[i] = length up to station i
 *   glideSteps(fromAt, toAt)    → true when the marker should glide (a real change of position, not a redraw)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function routePosition(stats, cur) {
    const n = (stats || []).length;
    if (!n) return { at: 0, from: 0, to: 0, frac: 0 };
    const i = clamp(Math.floor(cur) || 0, 0, n - 1);
    const pct = clamp(Number(stats[i].percent) || 0, 0, 100);
    if (i === n - 1) return { at: i, from: i, to: i, frac: 0 };
    const next = stats[i + 1];
    const frac = next && next.soon && pct >= 100 ? 0 : pct / 100;
    const at = i + Math.min(frac, 0.999); // never on the next place: that one is "current" only once its own stops start
    return { at: at, from: i, to: frac ? i + 1 : i, frac: frac ? Math.min(frac, 0.999) : 0 };
  }

  function lengthAt(lengths, at) {
    if (!lengths || !lengths.length) return 0;
    const i = clamp(Math.floor(at), 0, lengths.length - 1);
    const f = at - i;
    if (i >= lengths.length - 1 || f <= 0) return lengths[i];
    return lengths[i] + f * (lengths[i + 1] - lengths[i]);
  }

  function glideSteps(fromAt, toAt) {
    return typeof fromAt === "number" && typeof toAt === "number" && Math.abs(fromAt - toAt) > 0.005;
  }

  LM.mapLogic = { routePosition: routePosition, lengthAt: lengthAt, glideSteps: glideSteps };
})(window.LM);
