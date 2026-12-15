/*
 * cando-logic.js — pure logic of the "I can…" statements (stage 12): no DOM and no localStorage (tests: node tools/tests.js).
 *
 *   data = LM.CANDO (generated from content/can-do.json by tools/build/cando.js): { groups: [ { id, track, title, statements: [ { id, text, links } ] } ] }
 *   state = the profile's record in slm.cando: { manual: { <id>: true | false }, seen: { <id>: "YYYY-MM-DD" } }
 *     manual — ticked (true) or unticked (false) by hand; only where it differs from the automatic value
 *     seen   — the day a statement was first found reached (for "the last 3" and the session announcement)
 *
 *   evaluate(data, state, isPassed)   every statement: { id, text, links, group, track, groupTitle, order, done, total, left, open, auto, manual, reached, at }
 *                                     auto = every linked stop passed (isPassed(id): the trail stop is passed or the topic is ticked "I know this")
 *   setManual(state, id, value, auto) a new state; setting the automatic value drops the override
 *   sync(items, state, today)         { state, newly: [id], changed } — dates for newly reached statements, none for un-reached ones
 *   recent(items, n)                  the last n reached (newest day first; later in the list first on the same day)
 *   nextUp(items, order?)             the open statement the trail completes first (order(id) = place on the trail), then the
 *                                     one with the fewest stops left, then the earlier one; or null
 *   grouped(items)                    [ { id, track, title, reached, total, items } ] in source order, reached ones first
 *   tail(text)                        "I can order…" → "order…" (for "You can already…")
 *   sanitize(raw)                     stored or imported state → a valid state (junk dropped)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const ID = /^[a-z0-9][a-z0-9-]{2,60}$/;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const MAX = 1000;
  const OPENING = "I can ";

  function emptyState() { return { manual: {}, seen: {} }; }

  function plain(o) { return !!o && typeof o === "object" && !Array.isArray(o); }

  function sanitize(raw) {
    const out = emptyState();
    if (!plain(raw)) return out;
    if (plain(raw.manual)) Object.keys(raw.manual).slice(0, MAX).forEach(function (id) {
      if (ID.test(id) && typeof raw.manual[id] === "boolean") out.manual[id] = raw.manual[id];
    });
    if (plain(raw.seen)) Object.keys(raw.seen).slice(0, MAX).forEach(function (id) {
      if (ID.test(id) && typeof raw.seen[id] === "string" && DAY.test(raw.seen[id])) out.seen[id] = raw.seen[id];
    });
    return out;
  }

  function copy(state) { const s = sanitize(state); return { manual: Object.assign({}, s.manual), seen: Object.assign({}, s.seen) }; }

  function evaluate(data, state, isPassed) {
    const st = sanitize(state);
    const out = [];
    let order = 0;
    ((data && data.groups) || []).forEach(function (g) {
      (g.statements || []).forEach(function (s) {
        const links = s.links || [];
        const open = links.filter(function (id) { return !isPassed(id); });
        const done = links.length - open.length;
        const auto = links.length > 0 && done === links.length;
        const manual = Object.prototype.hasOwnProperty.call(st.manual, s.id) ? st.manual[s.id] : null;
        const reached = manual === null ? auto : manual;
        out.push({
          id: s.id, text: s.text, links: links.slice(), group: g.id, track: g.track === true, groupTitle: g.title || null, order: order++,
          done: done, total: links.length, left: open.length, open: open, auto: auto, manual: manual, reached: reached,
          at: reached ? (st.seen[s.id] || "") : ""
        });
      });
    });
    return out;
  }

  function setManual(state, id, value, auto) {
    if (typeof value !== "boolean" || !ID.test(String(id))) return state;
    const st = copy(state);
    if (value === (auto === true)) delete st.manual[id];
    else st.manual[id] = value;
    return st;
  }

  function sync(items, state, today) {
    const st = copy(state);
    const newly = [];
    let changed = false;
    items.forEach(function (x) {
      if (x.reached && !st.seen[x.id]) { st.seen[x.id] = today; newly.push(x.id); changed = true; }
      if (!x.reached && st.seen[x.id]) { delete st.seen[x.id]; changed = true; }
    });
    return { state: st, newly: newly, changed: changed };
  }

  function recent(items, n) {
    return items.filter(function (x) { return x.reached; }).sort(function (a, b) {
      if (a.at !== b.at) return a.at < b.at ? 1 : -1;
      return b.order - a.order;
    }).slice(0, n);
  }

  /**
   * order(id) → the stop's place on the trail (optional): the trail completes a statement at its last open stop, so the
   * statement whose last open stop comes first is next; then fewer stops left; then the earlier one in the list.
   */
  function nextUp(items, order) {
    const at = function (x) { return order ? Math.max.apply(null, x.open.map(function (id) { const n = order(id); return typeof n === "number" ? n : Infinity; })) : 0; };
    let best = null, bestAt = 0;
    items.forEach(function (x) {
      if (x.reached || x.left <= 0) return;
      const a = at(x);
      if (!best || a < bestAt || (a === bestAt && x.left < best.left)) { best = x; bestAt = a; }
    });
    return best;
  }

  function grouped(items) {
    const groups = [];
    const byId = {};
    items.forEach(function (x) {
      let g = byId[x.group];
      if (!g) { g = byId[x.group] = { id: x.group, track: x.track, title: x.groupTitle, reached: 0, total: 0, items: [] }; groups.push(g); }
      g.items.push(x);
      g.total++;
      if (x.reached) g.reached++;
    });
    groups.forEach(function (g) {
      g.items = g.items.filter(function (x) { return x.reached; }).concat(g.items.filter(function (x) { return !x.reached; }));
    });
    return groups;
  }

  function tail(text) { return String(text).indexOf(OPENING) === 0 ? String(text).slice(OPENING.length) : String(text); }

  LM.candoLogic = {
    emptyState: emptyState, sanitize: sanitize, evaluate: evaluate, setManual: setManual, sync: sync,
    recent: recent, nextUp: nextUp, grouped: grouped, tail: tail
  };
})(window.LM);
