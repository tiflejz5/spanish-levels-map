/*
 * week.js — the week summary in the app (stage 27). Rules: js/week-logic.js; data: slm.studytime, slm.motivation (XP),
 * the trail (stops and scenarios), slm.cards (new flashcards, My words) and slm.attempts (accuracy).
 * The learner is compared only with themself; a week down is shown calmly (no red, no "behind").
 *
 *   LM.week.statsTile()    Stats: "This week vs last week" — this week so far against the same days of last week
 *   LM.week.todayCard()    Today, on a Monday: last week against the week before it, until closed (motivation features on;
 *                          closing stores that week's Monday in slm.motivation weekClosed); null otherwise
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;

  function WL() { return LM.weekLogic; }
  function pd() { return LM.profileData; }
  function today() { return LM.learn.today(); }
  function profileId() { const p = LM.app && LM.app.getActiveProfile && LM.app.getActiveProfile(); return p ? p.id : null; }
  function motivationOn() { return !!(LM.motivation && LM.motivation.enabled()); }
  function dur(sec) { return LM.studyTimeLogic.formatDuration(sec); }

  // ---------- data ----------

  function nodeType(n) { return n.type === "review" ? "checkpoint" : n.track ? "scenario" : "stop"; }

  function sources() {
    const st = pd().studyTime(), studySec = {};
    Object.keys(st.days).forEach(function (d) { studySec[d] = LM.studyTimeLogic.daySeconds(st, d); });
    const day = LM.motivation ? LM.motivation.localDay : function (iso) { return String(iso || "").slice(0, 10); };
    const nodes = (LM.trail && LM.trail.ready && LM.trail.ready() ? LM.trail.doneNodes() : [])
      .filter(function (n) { return n.at; })
      .map(function (n) { return { day: day(n.at), type: nodeType(n) }; });
    let cardsDaily = {}, wordDays = [];
    try { cardsDaily = (LM.cardsStore && LM.cardsStore.data().daily) || {}; } catch (e) { cardsDaily = {}; }
    try {
      wordDays = (LM.words ? LM.words.cards() : []).map(function (c) { return String(c.addedAt || c.createdAt || "").slice(0, 10); });
    } catch (e) { wordDays = []; }
    return {
      studySec: studySec,
      xpByDay: LM.motivation ? LM.motivation.xpByDay() : {},
      nodes: nodes, cardsDaily: cardsDaily, wordDays: wordDays,
      attempts: pd().attempts().items
    };
  }

  // ---------- rows ----------

  function trackWord() {
    const t = LM.syl && LM.syl.tracks ? LM.syl.tracks() : [];
    return t.length === 1 && t[0].title ? t[0].title + " scenarios" : "Scenarios passed";
  }

  /** Label and formatting of each row; the XP row only with the motivation features on. */
  function rowDefs() {
    const n = function (x) { return String(x); };
    return {
      minutes: { label: "Study time", fmt: function (x) { return dur(x * 60); }, delta: function (d) { return dur(Math.abs(d) * 60); } },
      xp: { label: "XP", fmt: function (x) { return x + " XP"; }, delta: function (d) { return Math.abs(d) + " XP"; }, motivation: true },
      stops: { label: "Stops passed", fmt: n, delta: function (d) { return String(Math.abs(d)); } },
      scenarios: { label: trackWord(), fmt: n, delta: function (d) { return String(Math.abs(d)); } },
      newWords: { label: "Words saved", fmt: n, delta: function (d) { return String(Math.abs(d)); } },
      newCards: { label: "New flashcards", fmt: n, delta: function (d) { return String(Math.abs(d)); } },
      accuracy: { label: "Accuracy", fmt: function (x) { return x + "%"; }, delta: function (d) { return Math.abs(d) + (Math.abs(d) === 1 ? " point" : " points"); } }
    };
  }

  function rows(now, before) {
    const defs = rowDefs(), on = motivationOn();
    return WL().compare(now, before).filter(function (r) { return on || !defs[r.key].motivation; })
      .map(function (r) { return Object.assign({ def: defs[r.key] }, r); });
  }

  function valueText(r, side) {
    const v = r[side];
    return v === null ? "–" : r.def.fmt(v);
  }

  /** The change: an arrow and words, so colour is never the only sign. */
  function changeNode(r, beforeWord) {
    if (r.dir === "none") return el("span", { class: "wk-change is-none", text: r.key === "accuracy" ? "too few answers" : "–" });
    if (r.dir === "same") return el("span", { class: "wk-change is-same" }, [el("span", { "aria-hidden": "true", text: "= " }), el("span", { text: "same" })]);
    const up = r.dir === "up";
    return el("span", { class: "wk-change " + (up ? "is-up" : "is-down"), "aria-label": (up ? "Up " : "Down ") + r.def.delta(r.diff) + " on " + beforeWord }, [
      el("span", { class: "wk-arrow", "aria-hidden": "true" }, LM.icon("arrow-right", { size: 14 })),
      el("span", { "aria-hidden": "true", text: (up ? "+" : "−") + r.def.delta(r.diff) })
    ]);
  }

  function table(list, heads, caption) {
    return el("table", { class: "wk-table" }, [
      el("caption", { class: "visually-hidden", text: caption }),
      el("thead", {}, el("tr", {}, [
        el("th", { scope: "col", class: "visually-hidden", text: "Measure" }),
        el("th", { scope: "col", text: heads[0] }), el("th", { scope: "col", text: heads[1] }), el("th", { scope: "col", text: "Change" })
      ])),
      el("tbody", {}, list.map(function (r) {
        return el("tr", {}, [
          el("th", { scope: "row", text: r.def.label }),
          el("td", { class: "num wk-now", text: valueText(r, "now") }),
          el("td", { class: "num wk-before", text: valueText(r, "before") }),
          el("td", {}, changeNode(r, heads[1].toLowerCase()))
        ]);
      }))
    ]);
  }

  function rangeText(span) {
    const a = LM.fmt.dayMonth(span.from), b = LM.fmt.dayMonth(span.to);
    return span.from === span.to ? a : a + " – " + b;
  }

  // ---------- Stats ----------

  function statsTile() {
    if (!profileId()) return null;
    const t = today(), sp = WL().spans(t), src = sources();
    const now = WL().collect(src, sp.now), before = WL().collect(src, sp.before);
    const span = sp.days === 7 ? "The whole week" : sp.days === 1 ? "Today (Monday)" : "Monday to " + LM.fmt.weekday(t);
    const lead = span + ", against the same days last week (" + rangeText(sp.before) + "). Only you against yourself.";
    const body = [el("p", { class: "tool-note wk-lead", text: lead })];
    if (!WL().any(now) && !WL().any(before)) {
      body.push(el("p", { class: "st-empty", text: "Nothing to compare yet. Study a little this week and the numbers show up here." }));
    } else {
      body.push(table(rows(now, before), ["This week", "Last week"], "This week against the same days of last week"));
      body.push(el("p", { class: "tool-note", text: "Accuracy counts from " + WL().MIN_ANSWERS + " answers in exercises in each week; a change in accuracy is in percentage points." }));
    }
    return el("section", { class: "card st-tile wk-tile", "aria-labelledby": "st-week" }, [
      el("h2", { class: "tile-title", id: "st-week", text: "This week vs last week" })
    ].concat(body));
  }

  // ---------- Today (Monday) ----------

  function close(card, weekFrom) {
    pd().editMotivation(profileId(), function (rec) { rec.weekClosed = weekFrom; });
    const next = card.nextElementSibling;
    card.remove();
    const target = next && next.querySelector("h2, h3, a, button");
    if (target) { if (!target.hasAttribute("tabindex") && /^H/.test(target.tagName)) target.setAttribute("tabindex", "-1"); target.focus(); }
    if (LM.ui && LM.ui.toast) LM.ui.toast({ text: "Week summary closed. It is always in Stats.", icon: "check" });
  }

  function todayCard() {
    if (!profileId() || !motivationOn() || !WL()) return null;
    const t = today();
    if (!WL().mondayDue(t, pd().motivation().weekClosed)) return null;
    const w = WL().lastWeeks(t), src = sources();
    const now = WL().collect(src, w.now), before = WL().collect(src, w.before);
    if (!WL().any(now) && !WL().any(before)) return null;
    // Rows with something on either side; a quiet row adds nothing to a short card
    const list = rows(now, before).filter(function (r) { return r.now || r.before; });
    const ups = list.filter(function (r) { return r.dir === "up"; }).length;
    const words = !WL().any(now) ? "A quiet week. A few minutes today is a good restart."
      : ups ? "Up on the week before in " + ups + " of " + list.length + ". Nice work."
        : "A steady week. Every minute counts.";
    const card = el("section", { class: "card bento-tile wk-card", "aria-labelledby": "wk-card-title" }, [
      el("div", { class: "wk-card-head" }, [
        el("div", {}, [
          el("h2", { class: "tile-title", id: "wk-card-title", text: "Last week" }),
          el("p", { class: "tool-note wk-card-range", text: rangeText(w.now) + ", against the week before" })
        ]),
        el("button", { type: "button", class: "icon-btn wk-close", "aria-label": "Close the week summary" }, LM.icon("x", { size: 18 }))
      ]),
      el("p", { class: "wk-card-words", text: words }),
      table(list, ["Last week", "Week before"], "Last week against the week before"),
      el("div", { class: "wk-card-actions" }, [
        el("a", { class: "btn btn-link btn-small", href: "#/stats" }, LM.ui.withIcon("chart-column", "See all stats"))
      ])
    ]);
    card.querySelector(".wk-close").addEventListener("click", function () { close(card, w.now.from); });
    return card;
  }

  LM.week = { statsTile: statsTile, todayCard: todayCard, sources: sources };
})(window.LM);
