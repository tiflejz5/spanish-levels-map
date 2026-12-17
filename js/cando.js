/*
 * cando.js — "I can…" statements (stage 12, DESIGN.md 3.17): concrete abilities instead of percentages.
 *
 *   todayCard()        "You can already…" under the hero on Today: the last 3 reached statements and
 *                      "Next: <statement> · 2 stops left" (the one the trail completes first) with a link to its first open stop, and "See all you can do"
 *   reachedIds()       ids reached now (the daily session takes a snapshot when it starts)
 *   newlySince(ids)    statements reached since that snapshot (the end screen of the session announces them)
 *   statsTile()        a short tile on Stats: "12 of 48" and a link to the full list
 *   render()           the full list (#/stats/can-do): grouped by level, then the tracks (track: true), reached ones first;
 *                      every statement can be ticked or unticked by hand (slm.cando), and its linked stops are listed
 *
 * Data: LM.CANDO (data/can-do.js, from content/can-do.json); logic: js/cando-logic.js. A statement is reached when every
 * linked stop is passed on the trail (js/trail.js) or ticked "I know this" (LM.state.progress).
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  const HASH = "#/stats/can-do";

  function K() { return LM.candoLogic; }
  function pd() { return LM.profileData; }
  function plural(n, one, other) { return LM.plural(n, one, other); }

  function parseRoute(hash) { return /^#\/stats\/can-do\/?$/.test(hash || "") ? { kind: "cando" } : null; }

  /** Statements exist and a profile is active. */
  function ready() {
    return !!(LM.CANDO && LM.candoLogic && pd() && LM.app && LM.app.getActiveProfile()) && total() > 0;
  }

  function total() { return (LM.CANDO.groups || []).reduce(function (n, g) { return n + (g.statements || []).length; }, 0); }

  /** isPassed(id): the trail stop is passed, or the topic is ticked "I know this". */
  function passedFn() {
    const done = LM.trail && LM.trail.ready() && LM.trail.passedIds ? LM.trail.passedIds() : new Set();
    const progress = (LM.state && LM.state.progress) || {};
    return function (id) { return done.has(id) || progress[id] === true; };
  }

  /** Every statement with its state; newly reached ones get today's date (saved). */
  function items() {
    if (!ready()) return [];
    const state = pd().candoState();
    const list = K().evaluate(LM.CANDO, state, passedFn());
    const r = K().sync(list, state, LM.learn.today());
    if (r.changed) pd().saveCandoState(r.state);
    return K().evaluate(LM.CANDO, r.state, passedFn());
  }

  /** A stop's place on the trail (CEFR lessons in order; unknown ids → undefined, i.e. last). */
  function trailOrder() {
    const rank = {};
    let n = 0;
    ((LM.TRAIL && LM.TRAIL.levels) || []).forEach(function (lv) { lv.units.forEach(function (u) { u.stops.forEach(function (s) { if (s.type === "lesson") rank[s.id] = n++; }); }); });
    return function (id) { return rank[id]; };
  }

  function reachedIds() { return items().filter(function (x) { return x.reached; }).map(function (x) { return x.id; }); }

  function newlySince(before) {
    if (!Array.isArray(before)) return [];
    const had = new Set(before);
    return items().filter(function (x) { return x.reached && !had.has(x.id); });
  }

  /** Group label: "A1 · <place>" for a level, the title for a track. */
  function groupLabel(g) {
    if (g.track) return g.title || g.id;
    return g.id + " · " + LM.ui.landLabel(g.id);
  }

  /** The open linked stop that comes first on the trail: { title, href } (the trail sheet, or the topic page). */
  function firstOpen(x) {
    const order = trailOrder();
    const rank = function (l) { const n = order(l); return typeof n === "number" ? n : Infinity; };
    const id = x.open.slice().sort(function (a, b) { return rank(a) - rank(b); })[0];
    if (!id) return null;
    const t = LM.syl.topic(id);
    const onTrail = LM.trail && LM.trail.ready() && LM.trail.stopInfo(id);
    return { title: t ? LM.handbook.titleOf(t) : id, href: onTrail ? LM.trail.HASH + "/" + id : LM.syl.routeOf(id) };
  }

  // =====================================================================
  // TODAY
  // =====================================================================

  function todayCard() {
    if (!ready()) return null;
    const list = items();
    const last = K().recent(list, 3);
    const next = K().nextUp(list, trailOrder());
    const reached = list.filter(function (x) { return x.reached; }).length;
    const open = next ? firstOpen(next) : null;
    return el("section", { class: "card bento-tile cando-card", "aria-labelledby": "cando-title" }, [
      el("div", { class: "cando-head" }, [
        el("h2", { class: "tile-title", id: "cando-title", text: "You can already…" }),
        el("span", { class: "cando-count num", text: reached + " of " + list.length })
      ]),
      last.length
        ? el("ul", { class: "cando-recent" }, last.map(function (x) {
          return el("li", { class: "cando-recent-item" }, [
            el("span", { class: "cando-tick", "aria-hidden": "true" }, LM.icon("check", { size: 14 })),
            el("span", { text: K().tail(x.text) })
          ]);
        }))
        : el("p", { class: "tool-note", text: "Nothing yet. Pass the stops on the trail and your first “I can…” appears here." }),
      next ? el("p", { class: "cando-next" }, [
        el("span", { class: "cando-next-label", text: "Next: " }),
        el("strong", { text: next.text }),
        el("span", { class: "num", text: " (" + plural(next.left, "stop") + " left)" })
      ]) : el("p", { class: "cando-next", text: "Every statement is reached. Well done." }),
      el("div", { class: "cando-actions" }, [
        open ? el("a", { class: "btn btn-secondary btn-small", href: open.href, "aria-label": "Open the stop: " + open.title }, LM.ui.withIcon("arrow-right", "Open the stop")) : null,
        el("a", { class: "btn btn-link btn-small", href: HASH }, LM.ui.withIcon("list-checks", "See all you can do"))
      ])
    ]);
  }

  // =====================================================================
  // STATS TILE AND THE FULL LIST
  // =====================================================================

  function statsTile() {
    if (!ready()) return null;
    const list = items();
    const reached = list.filter(function (x) { return x.reached; }).length;
    const last = K().recent(list, 1)[0];
    return el("section", { class: "card st-tile st-wide cando-st", "aria-labelledby": "st-cando" }, [
      el("h2", { class: "tile-title", id: "st-cando", text: "What you can do" }),
      el("p", { class: "cando-st-sum" }, [el("strong", { class: "num", text: reached + " of " + list.length }), " “I can…” statements reached"]),
      last ? el("p", { class: "tool-note" }, ["Latest: ", el("strong", { text: last.text })]) : null,
      el("p", null, el("a", { class: "btn btn-secondary btn-small", href: HASH }, LM.ui.withIcon("list-checks", "See all you can do")))
    ]);
  }

  function setByHand(x, value) {
    pd().saveCandoState(K().setManual(pd().candoState(), x.id, value, x.auto));
    const keep = U.getScroll();
    render();
    U.setScroll(keep);
    const box = document.getElementById("cando-" + x.id);
    if (box) box.focus({ preventScroll: true });
  }

  /** One statement: a checkbox (ticks by hand), the text, its state in words and the linked stops. */
  function row(x) {
    const passed = passedFn();
    const state = x.manual === true ? "ticked by hand" : x.manual === false ? "unticked by hand" : x.reached ? "reached" : plural(x.left, "stop") + " left";
    const input = el("input", { type: "checkbox", class: "cando-box", id: "cando-" + x.id });
    input.checked = x.reached;
    input.addEventListener("change", function () { setByHand(x, input.checked); });
    return el("li", { class: "cando-row" + (x.reached ? " is-reached" : "") }, [
      el("div", { class: "cando-row-main" }, [
        input,
        el("label", { class: "cando-text", for: "cando-" + x.id, text: x.text }),
        el("span", { class: "cando-state num", text: state })
      ]),
      el("ul", { class: "cando-links", "aria-label": "Stops for this statement" }, x.links.map(function (id) {
        const t = LM.syl.topic(id);
        const ok = passed(id);
        return el("li", { class: "cando-link" + (ok ? " is-passed" : "") }, el("a", { href: LM.syl.routeOf(id) }, [
          el("span", { class: "cando-link-mark", "aria-hidden": "true" }, ok ? LM.icon("check", { size: 12 }) : null),
          el("span", { text: t ? LM.handbook.titleOf(t) : id }),
          el("span", { class: "visually-hidden", text: ok ? " (passed)" : " (not passed yet)" })
        ]));
      }))
    ]);
  }

  function render() {
    const view = document.getElementById("view");
    view.className = "view tool-view cando-view";
    view.dataset.file = HASH;
    view.replaceChildren();
    document.title = "What you can do · " + LM.APP.appTitle;
    view.appendChild(LM.ui.breadcrumbs([{ href: "#/stats", label: "Stats" }, { label: "What you can do" }]));
    view.appendChild(LM.ui.pageHead({
      eyebrow: "Your progress · Stats", title: "What you can do",
      lead: "A statement ticks itself when you pass all its stops on the trail or mark them “I know this”. You can tick or untick it by hand."
    }));
    if (!ready()) {
      view.appendChild(LM.ui.emptyState({ art: "empty-log", title: "No statements yet", hint: "The list of “I can…” statements is not available." }));
      return;
    }
    const groups = K().grouped(items());
    const levels = groups.filter(function (g) { return !g.track; }).concat(groups.filter(function (g) { return g.track; }));
    view.appendChild(el("div", { class: "cando-groups" }, levels.map(function (g) {
      const hid = "cando-g-" + g.id.toLowerCase();
      return el("section", { class: "card cando-group" + (g.track ? "" : " lvl-" + g.id), "aria-labelledby": hid }, [
        el("div", { class: "cando-group-head" }, [
          g.track ? null : el("span", { class: "cando-land", "aria-hidden": "true" }, LM.ui.landIcon(g.id, { size: 22 })),
          el("h2", { class: "tile-title", id: hid, text: groupLabel(g) }),
          el("span", { class: "cando-count num", text: g.reached + " of " + g.total })
        ]),
        el("ul", { class: "cando-list" }, g.items.map(row))
      ]);
    })));
  }

  LM.cando = { HASH: HASH, parseRoute: parseRoute, render: render, ready: ready, todayCard: todayCard, statsTile: statsTile, reachedIds: reachedIds, newlySince: newlySince, total: total };
})(window.LM);
