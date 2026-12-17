/*
 * daily.js — the daily session (#/today/session, stage 9): one tap on Today leads to about 10 minutes of learning.
 *
 *   Parts, in this order (the plan: js/daily-logic.js):
 *     1. reviews       — due flashcards and mistakes, capped (the review engine of js/cards.js, hosted here)
 *     2. key sentences — the next trail stop: its summary and the first table of "Examples" / "Key phrases", with listen buttons
 *     3. quiz          — that stop's 4 questions (the exercise engine, hosted here; saved in slm.trail like on the trail)
 *   Nothing to review and the trail done → a weak-spots set instead. A step indicator ("Part 1 of 3") above every part,
 *   a short end screen (what you did, streak, the goal countdown, "Back to Today") with a celebration card (js/celebrate.js);
 *   "I can…" statements reached during the session are announced there (stage 12, js/cando.js).
 *
 * The session can be left at any point: each engine saves as it goes (card grades, quiz result, answers), and a review
 * part left half-way is closed like a normal session (minutes, a study day from 5 items). Coming back starts a new plan.
 * No state of its own in localStorage.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  const HASH = "#/today/session";
  const TODAY = "#/today";
  const BACK = { href: TODAY, label: "Today" };
  const PART_NAME = { review: "Reviews", read: "Key sentences", quiz: "Quiz", weak: "Weak spots" };

  let ds = null; // { profileId, plan, i, parts, startedAt, loading }

  function D() { return LM.dailyLogic; }
  function pd() { return LM.profileData; }
  function profileId() { const p = LM.app.getActiveProfile(); return p ? p.id : null; }
  function plural(n, one, other) { return LM.plural(n, one, other); }

  function parseRoute(hash) {
    return /^#\/today\/session\/?$/.test(hash || "") ? { kind: "session" } : null;
  }

  // =====================================================================
  // PLAN
  // =====================================================================

  /** A trail or track node in the plan's format. */
  function stopOf(n) {
    const topicId = (n.stop.items || [])[0] || n.id;
    return {
      id: n.id, title: n.stop.title, level: n.level, topicId: topicId, page: n.stop.page || null,
      hasPage: !!(LM.syl.hasPage(topicId) && keySentencesOf(topicId)), hasQuiz: !!n.stop.quiz,
      position: LM.trail.positionText(n), track: n.track || null
    };
  }

  /**
   * The stop of today's session (spec 14 §1.4): the next course stop or the next scenario of a track, by the profile's
   * dailySource (course · track:<id> · alternate, js/daily-logic.js chooseStop); null when both are done or not loaded.
   */
  function nextStop() {
    if (!LM.trail || !LM.trail.ready()) return null;
    const cur = LM.trail.current();
    const src = D().parseSource(pd().prefs().dailySource);
    let trk = null;
    if (src.kind !== "course" && LM.trail.trackCurrent) {
      const ids = src.kind === "track" ? [src.track] : LM.syl.tracks().map(function (t) { return t.id; });
      for (let i = 0; i < ids.length && !trk; i++) trk = LM.trail.trackCurrent(ids[i]);
    }
    const pick = D().chooseStop(pd().prefs().dailySource, cur ? cur.node : null, trk ? trk.node : null, D().daysBefore(pd().activityDays(), LM.learn.today()));
    return pick.stop ? stopOf(pick.stop) : null;
  }

  /** Summary and the key-sentence table of a topic page, or null. */
  function keySentencesOf(topicId) {
    const topic = LM.syl.topic(topicId);
    const md = topic && LM.PAGES && LM.PAGES.pages ? LM.PAGES.pages[topic.file] : null;
    if (!md) return null;
    const doc = LM.markdown.parse(md);
    const found = D().keySentences(doc.blocks);
    return found ? { title: doc.meta.title || topic.title, summary: doc.meta.summary || "", heading: found.heading, table: found.table } : null;
  }

  function buildPlan() {
    const b = LM.reviewQueue ? LM.reviewQueue.breakdown() : { total: 0, fresh: { card: 0, mistake: 0 } };
    const unseen = LM.reviewQueue ? LM.reviewQueue.unseen() : 0;
    const weak = LM.stats && pd() ? LM.stats.weakTopics(pd().attempts()).length : 0;
    return D().plan({ queue: b.total, newAvailable: Math.max(0, unseen - b.fresh.card - b.fresh.mistake), stop: nextStop(), weakTopics: weak });
  }

  function start() {
    // canBefore: the "I can…" statements reached at the start; the end screen announces the new ones (stage 12)
    ds = { profileId: profileId(), plan: buildPlan(), i: 0, parts: {}, startedAt: Date.now(), loading: false, canBefore: LM.cando ? LM.cando.reachedIds() : [] };
  }

  /** Leaving the session: a hosted review part is closed like a normal session; nothing else needs saving. */
  function leave() {
    if (LM.cards && LM.cards.hosted.active()) LM.cards.hosted.end();
    if (LM.exercises) LM.exercises.dropHosted();
    ds = null;
  }

  function step() { return ds && ds.plan.steps[ds.i] || null; }

  function next() {
    ds.i++;
    ds.loading = false;
    render();
    U.setScroll(0);
    const h = document.querySelector("#view h1, #view h2");
    if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  }

  // =====================================================================
  // VIEW
  // =====================================================================

  /** "Part 1 of 3: Reviews" with one segment per part (done / current / next as text, not color only). */
  function stepper() {
    const steps = ds.plan.steps;
    const cur = step();
    return el("div", { class: "daily-steps" }, [
      el("p", { class: "daily-steps-text" }, [el("strong", { class: "num", text: "Part " + (ds.i + 1) + " of " + steps.length }), cur ? " · " + PART_NAME[cur.kind] : ""]),
      el("ol", { class: "daily-steps-bar", "aria-label": "Session parts" }, steps.map(function (s, k) {
        const state = k < ds.i ? "done" : k === ds.i ? "current" : "next";
        return el("li", { class: "daily-seg is-" + state }, el("span", { class: "visually-hidden", text: PART_NAME[s.kind] + ": " + state }));
      }))
    ]);
  }

  function frame(view) {
    view.className = "view tool-view daily-view";
    view.dataset.file = HASH;
    view.replaceChildren();
    document.title = "Today’s session · " + LM.APP.appTitle;
  }

  function loading(view, text) {
    view.appendChild(stepper());
    view.appendChild(el("p", { class: "tool-note", role: "status", text: text }));
  }

  function render() {
    const view = document.getElementById("view");
    if (!ds || ds.profileId !== profileId()) { leave(); start(); }
    const s = step();
    // A hosted engine is in the middle of an item: let it redraw itself (it owns the view while an item is on screen)
    if (s && (s.kind === "quiz" || s.kind === "weak") && LM.exercises.renderHosted()) return;
    frame(view);
    if (ds.plan.empty) return renderEmpty(view);
    if (!s) return renderEnd(view);
    if (s.kind === "review") return renderReview(view, s);
    if (s.kind === "read") return renderRead(view, s);
    return renderExercises(view, s);
  }

  // ---------- part 1: reviews (js/cards.js, hosted) ----------

  function renderReview(view, s) {
    const hosted = LM.cards.hosted;
    if (hosted.active()) {
      const root = el("div", { class: "fc-session daily-review" });
      view.appendChild(root);
      hosted.paint(root);
      return;
    }
    loading(view, "Preparing your reviews…");
    if (ds.loading) return;
    ds.loading = true;
    const mine = ds;
    hosted.start({
      max: s.max, extraNew: s.extraNew, back: BACK, stepper: stepper,
      repaint: function () { if (ds === mine && parseRoute(location.hash)) render(); },
      onFinish: function (sum) {
        if (ds !== mine) return;
        ds.parts.review = sum;
        hosted.end();
        next();
      }
    }).then(function () {
      if (ds !== mine) return;
      ds.loading = false;
      if (parseRoute(location.hash)) render();
    });
  }

  // ---------- part 2: key sentences of the next stop ----------

  function renderRead(view, s) {
    const stop = s.stop;
    const ks = keySentencesOf(stop.topicId);
    if (!ks) { ds.parts.read = { skipped: true }; return next(); }
    const following = ds.plan.steps[ds.i + 1];
    const table = el("div", { class: "md daily-table" }, LM.markdown.render([ks.table]));
    view.appendChild(stepper());
    view.appendChild(el("section", { class: "card daily-read lvl-" + stop.level, "aria-labelledby": "daily-read-title" }, [
      el("p", { class: "daily-kicker" }, [el("span", { "aria-hidden": "true" }, LM.ui.landIcon(stop.level, { size: 20 })), " Next stop · " + stop.position]),
      el("h1", { class: "daily-title", id: "daily-read-title", text: ks.title }),
      ks.summary ? el("p", { class: "daily-summary", text: ks.summary }) : null,
      el("h2", { class: "daily-sub", text: ks.heading }),
      el("p", { class: "tool-note", text: "Listen to each line, then say it aloud." }),
      table,
      el("div", { class: "tool-actions daily-actions" }, [
        el("button", { type: "button", class: "btn btn-primary", onclick: function () { ds.parts.read = { title: ks.title }; LM.markActivity(); next(); } },
          LM.ui.withIcon("arrow-right", following ? "Next: " + (following.kind === "quiz" ? "the quiz (4 questions)" : PART_NAME[following.kind].toLowerCase()) : "Finish the session")),
        el("a", { class: "btn btn-secondary", href: "#/" + (stop.page || "") }, "Read the whole topic")
      ])
    ]));
  }

  // ---------- part 3: the stop's quiz, or the weak-spots set (js/exercise-engine.js, hosted) ----------

  function renderExercises(view, s) {
    loading(view, s.kind === "quiz" ? "Loading the quiz…" : "Picking your weak spots…");
    if (ds.loading) return;
    ds.loading = true;
    const mine = ds;
    const source = s.kind === "quiz" ? LM.trail.quizSession(s.stop.id) : LM.exercises.weakSet();
    source.then(function (set) {
      if (ds !== mine || !parseRoute(location.hash)) return;
      if (!set || !set.items.length) { ds.parts[s.kind] = { missing: true }; return next(); }
      const pass = LM.trailLogic.PASS_QUIZ;
      LM.exercises.startHosted({
        title: set.title, intro: set.intro, items: set.items, back: BACK,
        timeKind: s.kind === "quiz" ? "quiz" : null, // a stop's quiz is not an exercise set (no set XP, stage 23)
        hooks: {
          lead: stepper,
          nextLabel: "Next",
          finish: s.kind === "quiz" ? function (run, score) {
            const rec = LM.trailStore.recordQuiz(s.stop.id, score.score);
            return { kind: "quiz", passed: score.score >= pass, best: rec ? rec.best : score.score };
          } : null,
          afterFinish: function () { if (LM.app.refreshLearning) LM.app.refreshLearning(); },
          renderDone: function (v, run) {
            if (ds !== mine) return;
            ds.parts[s.kind] = { score: run.score, total: run.total, passed: !!(run.final && run.final.passed), wrong: run.items.filter(function (p) { return !(p.res && (p.res.correct || p.res.skipped)); }).length };
            LM.exercises.dropHosted();
            next();
          }
        }
      });
    }, function () {
      if (ds !== mine) return;
      ds.parts[s.kind] = { missing: true };
      next();
    });
  }

  // ---------- end and empty screens ----------

  /** Lines of "What you did". */
  function doneLines() {
    const p = ds.parts, out = [];
    if (p.review) out.push(["layers", p.review.done ? "Reviews: " + plural(p.review.done, "item") + " · " + p.review.goodPct + "% Good or Easy" : "Reviews: nothing left to do"]);
    if (p.read && p.read.title) out.push(["notebook-text", "Key sentences: " + p.read.title]);
    if (p.quiz && !p.quiz.missing) out.push([p.quiz.passed ? "check" : "rotate-ccw", "Quiz: " + p.quiz.score + "/" + p.quiz.total + (p.quiz.passed ? " · stop passed" : " · not yet – try it again on the trail")]);
    if (p.weak && !p.weak.missing) out.push(["target", "Weak spots: " + p.weak.score + "/" + p.weak.total]);
    return out;
  }

  /** "<goal> in 74 days" and the week, or nothing without a goal date (stage 9). */
  function goalFact() {
    const g = LM.goal ? LM.goal.info() : null;
    if (!g || g.date === "") return null;
    return el("li", { class: "daily-goal" }, [el("strong", { text: LM.goal.inDaysText(g) }), el("span", { class: "num", text: LM.goal.weekText(g) })]);
  }

  function renderEnd(view) {
    const today = LM.learn.today();
    const streak = LM.learn.streak(pd().activityDays(), today);
    const minutes = Math.max(1, Math.round((Date.now() - ds.startedAt) / 60000));
    const lines = doneLines();
    if (!ds.canNew) ds.canNew = LM.cando ? LM.cando.newlySince(ds.canBefore) : [];
    const can = ds.canNew;
    view.appendChild(el("section", { class: "card daily-end", "aria-labelledby": "daily-end-title" }, [
      el("p", { class: "daily-kicker", text: "Today’s session" }),
      el("h1", { class: "daily-title", id: "daily-end-title", text: "Session done" }),
      el("ul", { class: "daily-did" }, lines.map(function (l) {
        return el("li", null, [el("span", { class: "daily-did-icon", "aria-hidden": "true" }, LM.icon(l[0], { size: 18 })), el("span", { text: l[1] })]);
      })),
      el("ul", { class: "daily-facts" }, [
        el("li", null, [el("strong", { class: "num", text: plural(streak.current, "day") }), el("span", { text: "streak" })]),
        el("li", null, [el("strong", { class: "num", text: minutes + " min" }), el("span", { text: "of study" })]),
        goalFact()
      ]),
      can.length ? el("div", { class: "daily-can", role: "status" }, [
        el("h2", { class: "daily-sub", text: can.length === 1 ? "New: you can now…" : "New: you can now… (" + can.length + ")" }),
        el("ul", { class: "daily-can-list" }, can.map(function (x) {
          return el("li", null, [el("span", { class: "cando-tick", "aria-hidden": "true" }, LM.icon("check", { size: 14 })), el("strong", { text: x.text })]);
        })),
        el("a", { class: "btn btn-link btn-small", href: LM.cando.HASH }, LM.ui.withIcon("list-checks", "See all you can do"))
      ]) : null,
      el("div", { class: "tool-actions" }, [el("a", { class: "btn btn-primary", href: TODAY }, LM.ui.withIcon("arrow-left", "Back to Today"))])
    ]));
    if (!ds.celebrated) {
      ds.celebrated = true;
      if (LM.celebrate) {
        LM.celebrate.check();
        LM.celebrate.moment({ icon: "sparkles", title: "Session done", text: plural(lines.length, "part") + " in " + minutes + " min. See you tomorrow." });
        // Stage 12: a new "I can…" statement gets its own card (the queue shows one at a time; reduced motion: no movement)
        if (can.length) LM.celebrate.moment({ icon: "award", title: can.length === 1 ? "New: you can now…" : "New: " + plural(can.length, "thing") + " you can do", text: can[0].text + (can.length > 1 ? " · and " + (can.length - 1) + " more" : "") });
      }
    }
  }

  function renderEmpty(view) {
    view.appendChild(el("section", { class: "card daily-end", "aria-labelledby": "daily-end-title" }, [
      el("h1", { class: "daily-title", id: "daily-end-title", text: "Nothing waiting today" }),
      LM.ui.emptyState({ art: "nothing-due", title: "No reviews are due, the trail is done and there are no weak spots. Draw a mixed set on the Practice page." }),
      el("div", { class: "tool-actions" }, [
        el("a", { class: "btn btn-primary", href: LM.exercises.BASE }, "Open Practice"),
        el("a", { class: "btn btn-secondary", href: TODAY }, "Back to Today")
      ])
    ]));
  }

  window.addEventListener("hashchange", function () { if (ds && !parseRoute(location.hash)) leave(); });

  /** Study-time kind of the current part (js/studytime.js, stage 22); null on the end screen or without a session. */
  const TIME_KIND = { review: "review", read: "topic", quiz: "quiz", weak: "practice" };
  function timeKind() { const s = step(); return s ? TIME_KIND[s.kind] || null : null; }

  LM.daily = { HASH: HASH, parseRoute: parseRoute, render: render, planNow: buildPlan, timeKind: timeKind };
})(window.LM);
