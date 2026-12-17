/*
 * badges.js — the badges screen #/stats/badges and the Stats tile (stage 25, DESIGN.md 3.8).
 * Data: LM.motivation.badges() (rules in js/badges-logic.js, list in LM.APP.motivation.badges, dates in slm.motivation).
 *
 *   Earned badges show their name, how they were earned and the date; the others are drawn quietly (a dashed outline, a
 *   muted icon — text stays at full contrast) with how to earn them and, for counted rules, "12 of 100".
 *   The tile and the page follow the profile switch "Motivation features": with it off the tile is hidden, the page
 *   still opens by its address and says the features are off.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const el = LM.utils.el;
  const HASH = "#/stats/badges";

  function parseRoute(hash) { return /^#\/stats\/badges\/?$/.test(hash || "") ? { kind: "badges" } : null; }

  function dateText(day) {
    return LM.fmt.dayMonth(day) + ", " + day.slice(0, 4);
  }

  function counted(b) { return b.progress.of > 1; }

  function card(b) {
    const on = !!b.earned;
    const pct = Math.round(100 * Math.min(1, b.progress.now / (b.progress.of || 1)));
    return el("li", { class: "badge-card" + (on ? " is-earned" : " is-locked") }, [
      el("span", { class: "badge-medal", "aria-hidden": "true" }, LM.icon(on ? "award" : "star", { size: 26 })),
      el("div", { class: "badge-body" }, [
        el("h3", { class: "badge-name", text: b.def.name }),
        el("p", { class: "badge-text", text: b.def.text }),
        on ? el("p", { class: "badge-state" }, [LM.icon("check", { size: 14 }), " Earned " + dateText(b.earned)])
          : counted(b) ? el("div", { class: "badge-progress" }, [
            el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(b.progress.of), "aria-valuenow": String(b.progress.now),
              "aria-label": b.def.name + ": " + b.progress.now + " of " + b.progress.of }, el("div", { class: "progress-fill", style: "transform:scaleX(" + pct / 100 + ")" })),
            el("p", { class: "badge-state num", text: b.progress.now + " of " + b.progress.of })
          ])
          : el("p", { class: "badge-state", text: "Not earned yet" })
      ])
    ]);
  }

  function render() {
    const view = document.getElementById("view");
    view.className = "view tool-view badges-view";
    view.dataset.file = HASH;
    view.replaceChildren();
    document.title = "Badges · " + LM.APP.appTitle;
    view.appendChild(LM.ui.breadcrumbs([{ href: "#/stats", label: "Stats" }, { label: "Badges" }]));
    if (LM.motivation) LM.motivation.reconcileNow();
    const list = LM.motivation && LM.app.getActiveProfile() ? LM.motivation.badges() : [];
    const earned = list.filter(function (b) { return b.earned; });
    view.appendChild(LM.ui.pageHead({
      eyebrow: "Your progress · Stats", title: "Badges",
      lead: list.length ? earned.length + " of " + list.length + " earned. Only your own path – no comparisons with anyone." : "Badges are saved in your profile."
    }));
    if (LM.motivation && LM.app.getActiveProfile() && !LM.motivation.enabled()) {
      view.appendChild(el("p", { class: "tool-note", text: "Motivation features are off in the profile menu, so new badges are not announced. They are still recorded." }));
    }
    const sorted = earned.slice().sort(function (a, b) { return a.earned < b.earned ? 1 : a.earned > b.earned ? -1 : 0; })
      .concat(list.filter(function (b) { return !b.earned; }));
    view.appendChild(el("ul", { class: "badge-grid" }, sorted.map(card)));
  }

  /** The Stats tile: "5 of 21 badges", the latest three, "See all badges"; null with motivation off. */
  function statsTile() {
    if (!LM.motivation || !LM.motivation.enabled()) return null;
    const list = LM.motivation.badges();
    const earned = list.filter(function (b) { return b.earned; }).sort(function (a, b) { return a.earned < b.earned ? 1 : -1; });
    return el("section", { class: "card bento-tile st-tile st-badges", "aria-labelledby": "st-badges" }, [
      el("h2", { class: "tile-title", id: "st-badges", text: "Badges" }),
      el("p", { class: "cando-st-sum" }, [el("strong", { class: "num", text: earned.length + " of " + list.length }), " earned"]),
      earned.length ? el("ul", { class: "badge-mini" }, earned.slice(0, 3).map(function (b) {
        return el("li", null, [el("span", { class: "badge-mini-icon", "aria-hidden": "true" }, LM.icon("award", { size: 16 })), el("span", { text: b.def.name })]);
      })) : el("p", { class: "tool-note", text: "Your first stop on the trail earns the first one." }),
      el("p", null, el("a", { class: "btn btn-secondary btn-small", href: HASH }, LM.ui.withIcon("award", "See all badges")))
    ]);
  }

  LM.badges = { HASH: HASH, parseRoute: parseRoute, render: render, statsTile: statsTile };
})(window.LM);
