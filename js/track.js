/*
 * track.js — the page of a track (spec 14 §1.4, DESIGN.md 3.18): #/<track id>, e.g. a "life abroad" track.
 *
 * Everything comes from data: LM.TRACKS (titles, goal, units, scenarios, status) and LM.TRAIL.tracks (stops with page / quiz /
 * set where content exists). No track id or title is written in code. The page shows:
 *   - the head: title, goal, "N of M scenarios passed", the track's own path progress, and "Continue: <next scenario>";
 *   - one card per unit: the scenarios in suggested order with their state in words (passed / next / open / being written),
 *     language level, the one-line "You can…" goal, a link to the page when it exists and "Open" (the stop sheet of js/trail.js),
 *     then the unit checkpoint;
 *   - while the track is "soon", a note that scenarios appear as they are written.
 * A scenario is passed by the same rules as a trail stop (quiz 3 of 4, "I know this", set ≥ 80 %), kept in the same slm.trail map.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  const STATE_TEXT = { done: "passed", open: "open", soon: "being written", current: "next" };

  function plural(n, one, other) { return LM.plural(n, one, other); }

  function parseRoute(hash) {
    const m = /^#\/([a-z]{3,12})\/?$/.exec(hash || "");
    return m && LM.syl.track(m[1]) ? { kind: "track", id: m[1], open: null } : null;
  }

  function hashOf(id) { return "#/" + id; }

  function stateOf(n) { return n.current ? "current" : n.status === "skipped" ? "open" : n.status; }

  /** One scenario row: a state mark (shape + word, never color alone), the title (a link when the page exists), level, goal. */
  function scenarioRow(n) {
    const t = LM.syl.topic(n.id);
    const st = stateOf(n);
    const hasPage = !!n.stop.page;
    const title = hasPage ? el("a", { class: "trk-title", href: LM.syl.routeOf(n.id) }, n.stop.title) : el("span", { class: "trk-title", text: n.stop.title });
    return el("li", { class: "trk-row is-" + st, "data-stop": n.id }, [
      el("span", { class: "trk-mark", "aria-hidden": "true" }, st === "done" ? LM.icon("check", { size: 14 }) : st === "current" ? LM.icon("arrow-right", { size: 14 }) : null),
      el("div", { class: "trk-body" }, [
        el("p", { class: "trk-head" }, [
          title,
          el("span", { class: "chip is-level lvl-" + n.level, text: n.level }),
          el("span", { class: "trk-state", text: STATE_TEXT[st] || st })
        ]),
        t && t.goal ? el("p", { class: "trk-goal", text: t.goal }) : null
      ]),
      n.status !== "soon" ? el("button", { type: "button", class: "btn btn-secondary btn-small trk-open", "aria-label": "Open the scenario: " + n.stop.title, onclick: function () { LM.trail.openSheet(n.id); } }, "Open") : null
    ]);
  }

  function checkpointRow(n) {
    return el("li", { class: "trk-row trk-checkpoint is-" + n.status, "data-stop": n.id }, [
      el("span", { class: "trk-mark", "aria-hidden": "true" }, n.status === "done" ? LM.icon("check", { size: 14 }) : LM.icon("flag", { size: 14 })),
      el("div", { class: "trk-body" }, el("p", { class: "trk-head" }, [el("span", { class: "trk-title", text: n.stop.title }), el("span", { class: "trk-state", text: n.status === "done" ? "done" : n.status === "soon" ? "being written" : "open" })])),
      n.status !== "soon" ? el("button", { type: "button", class: "btn btn-secondary btn-small trk-open", "aria-label": "Open: " + n.stop.title, onclick: function () { LM.trail.openSheet(n.id); } }, "Open") : null
    ]);
  }

  function unitCard(tr, unit, index) {
    const nodes = tr.nodes.filter(function (n) { return n.unitId === unit.id; });
    const lessons = nodes.filter(function (n) { return n.type === "lesson"; });
    const done = lessons.filter(function (n) { return n.status === "done"; }).length;
    const hid = "trk-u-" + unit.id;
    return el("section", { class: "card trk-unit", "aria-labelledby": hid }, [
      el("div", { class: "trk-unit-head" }, [
        el("h2", { class: "tile-title", id: hid, text: "Unit " + (index + 1) + " · " + unit.title }),
        el("span", { class: "trk-count num", text: done + " of " + lessons.length })
      ]),
      el("ol", { class: "trk-list" }, nodes.map(function (n) { return n.type === "lesson" ? scenarioRow(n) : checkpointRow(n); }))
    ]);
  }

  function render(route) {
    route = route || parseRoute(location.hash);
    const view = document.getElementById("view");
    const track = route ? LM.syl.track(route.id) : null;
    view.className = "view tool-view trk-view";
    view.dataset.file = route ? hashOf(route.id) : "";
    view.replaceChildren();
    if (!track) return;
    document.title = track.title + " · " + LM.APP.appTitle;
    const tr = LM.trail.trackTrail(track.id);
    const info = LM.trail.trackInfo(track.id) || { done: 0, total: 0, ready: 0 };
    const cur = tr ? tr.current : null;
    view.appendChild(LM.ui.pageHead({ eyebrow: "Track", title: track.title, lead: track.goal }));
    const pct = info.total ? Math.round(100 * info.done / info.total) : 0;
    view.appendChild(el("section", { class: "card trk-now", "aria-label": "Progress" }, [
      el("div", { class: "trk-now-text" }, [
        el("p", { class: "trk-now-count" }, [el("strong", { class: "num", text: info.done + " of " + info.total }), " scenarios passed"]),
        el("div", { class: "progress trk-bar", role: "img", "aria-label": info.done + " of " + info.total + " scenarios passed" }, el("div", { class: "progress-fill", style: "transform:scaleX(" + pct / 100 + ")" })),
        cur ? el("p", { class: "trk-now-next" }, ["Next: ", el("strong", { text: cur.stop.title }), el("span", { class: "tool-note", text: " · Unit " + (cur.unitIndex + 1) + " · " + cur.unitTitle })])
          : info.ready ? el("p", { class: "tool-note", text: "Every scenario written so far is passed." }) : null,
        track.status !== "available" ? el("p", { class: "trk-soon-note", role: "note" }, [LM.icon("clock", { size: 16 }), " Being written: " + plural(info.ready, "scenario") + " of " + info.total + " ready. New ones appear here as they are finished."]) : null
      ]),
      cur ? el("button", { type: "button", class: "btn btn-primary trk-continue", onclick: function () { LM.trail.openSheet(cur.id); } }, LM.ui.withIcon("arrow-right", "Continue")) : null
    ]));
    if (!tr) return;
    view.appendChild(el("div", { class: "trk-units" }, track.units.map(function (u, i) { return unitCard(tr, u, i); })));
    U.setScroll(0);
    if (route.open) LM.trail.openSheet(route.open);
  }

  /** The tracks available to everyone (status "available"), with progress for the sidebar and Home. */
  function listed() {
    return LM.syl.tracks().filter(function (t) { return t.status === "available"; }).map(function (t) {
      const info = LM.trail && LM.trail.trackInfo ? LM.trail.trackInfo(t.id) : null;
      const cur = LM.trail && LM.trail.trackCurrent ? LM.trail.trackCurrent(t.id) : null;
      return { id: t.id, title: t.title, goal: t.goal, href: hashOf(t.id), done: info ? info.done : 0, total: info ? info.total : 0, next: cur ? cur.node : null };
    });
  }

  /** Home: one card per available track with its progress and "Continue: <next scenario>". */
  function homeCards() {
    return listed().map(function (t) {
      return el("section", { class: "card trk-home", "aria-labelledby": "trk-home-" + t.id }, [
        el("h2", { class: "tile-title", id: "trk-home-" + t.id }, el("a", { href: t.href, text: t.title })),
        el("p", { class: "tool-note", text: t.goal }),
        el("p", { class: "num", text: t.done + " of " + t.total + " scenarios passed" }),
        t.next ? el("a", { class: "btn btn-secondary btn-small", href: LM.trail.HASH + "/" + t.next.id }, LM.ui.withIcon("arrow-right", "Continue: " + t.next.stop.title)) : null
      ]);
    });
  }

  LM.track = { parseRoute: parseRoute, render: render, listed: listed, homeCards: homeCards, hashOf: hashOf };
})(window.LM);
