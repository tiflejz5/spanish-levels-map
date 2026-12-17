/*
 * motivation.js — XP, ranks, the goal streak and the daily goal in the app (stage 23). Rules: js/motivation-logic.js;
 * values: LM.APP.motivation (js/config.js); storage: slm.motivation (LM.profileData.editMotivation), slm.studytime, slm.cards.
 *
 *   LM.motivation.enabled()        the profile preference "Motivation features (XP, streak, badges)" (on by default)
 *   LM.motivation.goalMinutes()    the daily goal in minutes (prefs dailyMinutes)
 *   LM.motivation.reconcile()      awards XP for stops, checkpoints and scenarios passed since the last call, marks today's
 *                                  goal, notices a new rank; the first call per profile reads the history in once (seed)
 *                                  and announces nothing. Called after learning changes, after study time is saved and on Today.
 *   LM.motivation.sessionDone(run, score)  a finished exercise set: its points as XP (trail quizzes and review items excluded)
 *   LM.motivation.state()          { total, rank, streak, ring, today } for the views
 *   LM.motivation.heroPanel()      Today: the daily-goal ring, the streak and the XP bar to the next rank (null when off)
 *   LM.motivation.streakTile()     Today: the goal streak with freezes (null when off: Today keeps its activity streak)
 *   LM.motivation.badgeFacts()     stage 25: the numbers the badge rules read (js/badges-logic.js)
 *   LM.motivation.xpByDay()        stage 27: { day: xp } of the active profile (the week summary, js/week.js)
 *   LM.motivation.localDay(iso)    stage 27: the learner's own calendar day of an ISO time
 *   LM.motivation.badges()         stage 25: [{ def, earned: day | null, progress: { now, of } }] in the order of LM.APP.motivation.badges
 *
 * Stage 25: badges are checked in reconcile(); the first check of a profile records the badges already earned silently.
 * A new badge, a new rank and a passed checkpoint get confetti (js/confetti.js) on top of their card or toast.
 *
 * XP is always counted, also with the features off, so turning them on later shows the right numbers; only what is shown
 * and announced depends on the switch. Announcements: one small toast ("+20 XP · Stop passed"), a celebration for a new rank.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;

  let scheduled = false;
  let buffer = [];
  let bufferTimer = null;

  function ML() { return LM.motivationLogic; }
  function cfg() { return LM.APP.motivation; }
  function pd() { return LM.profileData; }
  function today() { return LM.learn.today(); }
  function profileId() { const p = LM.app && LM.app.getActiveProfile && LM.app.getActiveProfile(); return p ? p.id : null; }
  function plural(n, one, other) { return LM.plural(n, one, other); }

  function enabled() { return !!profileId() && pd().prefs().motivation !== false; }
  function goalMinutes() { return pd().prefs().dailyMinutes || cfg().dailyMinutes; }

  function pad(n) { return String(n).padStart(2, "0"); }
  /** The local day of an ISO time ("2026-12-17T21:30:00Z" → the learner's own calendar day). */
  function localDay(iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function studyDays() {
    const rec = pd().studyTime(), out = {};
    Object.keys(rec.days).forEach(function (d) { out[d] = LM.studyTimeLogic.daySeconds(rec, d); });
    return out;
  }
  function cardsDaily() {
    try { return (LM.cardsStore && profileId() && LM.cardsStore.data().daily) || {}; } catch (e) { return {}; }
  }
  function sources() { return { studyDays: studyDays(), cardsDaily: cardsDaily() }; }
  function minutesToday() { return Math.floor(LM.studyTimeLogic.daySeconds(pd().studyTime(), today()) / 60); }

  /** XP, rank, streak and today's ring of the active profile. */
  function state() {
    const rec = pd().motivation();
    const t = ML().totals(rec, sources(), cfg());
    const days = rec.goalDays.concat(rec.legacyDays);
    return {
      total: t.total, today: t.byDay[today()] || 0,
      rank: ML().rankOf(t.total, cfg()),
      streak: ML().streak(days, today(), cfg()),
      ring: ML().goalRing(minutesToday(), goalMinutes()),
      goalDays: rec.goalDays, legacyDays: rec.legacyDays
    };
  }

  // ---------- awarding ----------

  function nodeAward(n) {
    const xp = cfg().xp;
    if (n.type === "review") return { key: "cp:" + n.id, xp: xp.checkpoint, label: "Checkpoint passed" };
    if (n.track) return { key: "scn:" + n.id, xp: xp.scenario, label: "Scenario passed" };
    return { key: "stop:" + n.id, xp: xp.stop, label: "Stop passed" };
  }

  // ---------- badges (stage 25) ----------

  function badgeFacts(rec) {
    rec = rec || pd().motivation();
    const nodes = LM.trail && LM.trail.ready && LM.trail.ready() ? LM.trail.doneNodes() : [];
    const study = studyDays(), daily = cardsDaily();
    const levels = {};
    if (LM.trail && LM.trail.ready && LM.trail.ready()) {
      LM.LEVEL_IDS.forEach(function (lv) {
        const st = LM.trail.scopeStops([lv], []);
        levels[lv] = st.length > 0 && st.every(function (s) { return s.done; });
      });
    }
    return {
      stops: nodes.filter(function (n) { return n.type === "lesson"; }).length,
      checkpoints: nodes.filter(function (n) { return n.type === "review"; }).length,
      goalDays: rec.goalDays.length,
      longestStreak: ML().streak(rec.goalDays.concat(rec.legacyDays), today(), cfg()).longest,
      studySeconds: Object.keys(study).reduce(function (s, d) { return s + study[d]; }, 0),
      cardAnswers: Object.keys(daily).reduce(function (s, d) { return s + ((daily[d] && daily[d].answers) || 0); }, 0),
      exam90: !!rec.exam90,
      levels: levels,
      units: LM.trail && LM.trail.unitsDone ? LM.trail.unitsDone() : {},
      cando: LM.cando && LM.cando.ready && LM.cando.ready() ? { reached: LM.cando.reachedIds().length, total: LM.cando.total() } : { reached: 0, total: 0 }
    };
  }

  function badgeDef(id) { return (cfg().badges || []).find(function (d) { return d.id === id; }) || null; }

  function badges() {
    const rec = pd().motivation();
    const facts = badgeFacts(rec);
    return (cfg().badges || []).map(function (d) {
      return { def: d, earned: rec.badges[d.id] || null, progress: LM.badgesLogic.progress(d, facts) };
    });
  }

  function reconcileNow() {
    scheduled = false;
    const pid = profileId();
    if (!pid || !pd() || !ML()) return;
    const day = today();
    const ready = !!(LM.trail && LM.trail.ready && LM.trail.ready());
    const nodes = ready ? LM.trail.doneNodes() : [];
    const mins = minutesToday(), goal = goalMinutes();
    const src = sources();
    const facts = LM.badgesLogic ? badgeFacts() : null;
    const news = pd().editMotivation(pid, function (rec) {
      const out = [];
      let seeding = false;
      if (!rec.seeded) {
        if (!ready) return out; // wait for the trail, so old stops keep their own dates and are not announced
        ML().seed(rec, day, { activityDays: pd().activityDays(), setBests: pd().setBests() });
        seeding = true;
      }
      nodes.forEach(function (n) {
        const a = nodeAward(n);
        const when = (n.at && localDay(n.at)) || day;
        if (ML().award(rec, a.key, when, a.xp) && !seeding && when === day) out.push({ xp: a.xp, label: a.label, confetti: n.type === "review" });
      });
      if (ML().markGoal(rec, day, mins, goal)) out.push({ xp: cfg().xp.dailyGoal, label: "Daily goal reached" });
      if (facts) {
        // the goal day just added and the stops just awarded count at once
        facts.goalDays = rec.goalDays.length;
        facts.longestStreak = ML().streak(rec.goalDays.concat(rec.legacyDays), day, cfg()).longest;
        facts.exam90 = !!rec.exam90;
        const quiet = !rec.badgeSeeded; // the first check records what was earned before badges existed, silently
        LM.badgesLogic.newlyEarned(cfg().badges, facts, rec.badges).forEach(function (id) {
          rec.badges[id] = day;
          if (!quiet && !seeding) out.push({ badge: badgeDef(id) });
        });
        rec.badgeSeeded = rec.badgeSeeded || day;
      }
      const rank = ML().rankOf(ML().totals(rec, src, cfg()).total, cfg());
      if (rank.index > rec.rank) {
        if (!seeding) out.push({ rank: rank });
        rec.rank = rank.index;
      }
      return out;
    });
    (news || []).forEach(announce);
  }

  /** Coalesces calls (a finished quiz refreshes several things at once). */
  function reconcile() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(reconcileNow, 0);
  }

  function sessionDone(run, score) {
    const pid = profileId();
    if (!pid || !run || !score || !(score.score > 0)) return;
    if (run.key === "single:" || run.timeKind === "quiz" || run.timeKind === "scenario") return; // trail quizzes give stop XP; review items give card XP
    const xp = score.score * cfg().xp.setPoint;
    // stage 25: an exercise set in Exam mode with 90 % or more (not a level final test) earns the "exam-90" badge
    const exam90 = run.mode === "exam" && !/^final:/.test(run.key || "") && score.total > 0 && score.score / score.total >= 0.9;
    pd().editMotivation(pid, function (rec) { ML().addEvent(rec, today(), xp); if (exam90 && !rec.exam90) rec.exam90 = today(); });
    announce({ xp: xp, label: "Set finished" });
    reconcile();
  }

  // ---------- announcements ----------

  /**
   * Gathers what happened within a moment. XP alone → one small toast. With a new badge or rank → their celebration cards
   * (and confetti), the XP line on the first card instead of a toast, so the two never cover each other.
   */
  function announce(item) {
    if (!enabled()) return;
    buffer.push(item);
    clearTimeout(bufferTimer);
    bufferTimer = setTimeout(flushAnnouncements, 120);
  }

  function flushAnnouncements() {
    const items = buffer;
    buffer = [];
    if (!items.length) return;
    const xpItems = items.filter(function (x) { return x.xp; });
    const xp = xpItems.reduce(function (s, x) { return s + x.xp; }, 0);
    const labels = [];
    xpItems.forEach(function (x) { if (labels.indexOf(x.label) === -1) labels.push(x.label); });
    const xpLine = xp ? "+" + xp + " XP · " + labels.join(", ") : "";
    const cards = [];
    items.forEach(function (x) {
      if (x.badge) cards.push({ icon: "award", title: x.badge.name, text: "Badge earned · " + x.badge.text });
      if (x.rank) cards.push({ icon: "award", title: "New rank: " + x.rank.name, text: x.rank.next ? "Next: " + x.rank.next + " in " + x.rank.need + " XP." : cfg().topRankText });
    });
    if (cards.length || items.some(function (x) { return x.confetti; })) confetti();
    if (cards.length && LM.celebrate && LM.celebrate.moment) {
      if (xpLine) cards[0].text = xpLine + ". " + cards[0].text;
      cards.forEach(function (c) { LM.celebrate.moment(c); });
      return;
    }
    if (xpLine && LM.ui && LM.ui.toast) LM.ui.toast({ text: xpLine, icon: "sparkles", duration: 2800 });
  }

  // ---------- views (Today) ----------

  function ringLabel(r) { return r.done ? "Daily goal reached: " + r.minutes + " of " + r.goal + " min" : r.minutes + " of " + r.goal + " min today"; }

  function heroPanel() {
    if (!enabled()) return null;
    const s = state();
    const r = s.ring, k = s.rank, st = s.streak;
    const ring = LM.ui.progressRing(r.progress * 100, { size: 64, stroke: 6, text: String(r.minutes), label: ringLabel(r) });
    return el("div", { class: "hero-motivation", "aria-label": "Your day" }, [
      el("div", { class: "hm-item hm-goal" + (r.done ? " is-done" : "") }, [
        ring,
        el("p", { class: "hm-text" }, [
          el("strong", { text: r.done ? "Daily goal reached" : r.minutes + " of " + r.goal + " min" }),
          el("span", { class: "hm-sub", text: r.done ? r.minutes + " min of active study today" : "daily goal · active study" })
        ])
      ]),
      el("div", { class: "hm-item hm-streak" }, [
        el("span", { class: "hm-icon", "aria-hidden": "true" }, LM.icon("flame", { size: 22 })),
        el("p", { class: "hm-text" }, [
          el("strong", { class: "num", text: plural(st.current, "day") + " streak" }),
          el("span", { class: "hm-sub", text: st.freezes ? plural(st.freezes, "freeze") + " ready" : st.todayDone ? "today counts" : "reach the goal to count today" })
        ])
      ]),
      el("div", { class: "hm-item hm-xp" }, [
        el("p", { class: "hm-text" }, [
          el("strong", { text: k.name }),
          el("span", { class: "hm-sub num", text: s.total + " XP" + (s.today ? " · +" + s.today + " today" : "") })
        ]),
        el("div", { class: "progress hm-xp-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(k.progress * 100)),
          "aria-label": k.top ? "Top rank reached" : k.need + " XP to " + k.next }, el("div", { class: "progress-fill", style: "transform:scaleX(" + k.progress.toFixed(3) + ")" })),
        el("p", { class: "hm-sub num", text: k.top ? "Top rank" : k.need + " XP to " + k.next })
      ])
    ]);
  }

  function dateOf(day) { return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 12); }

  function streakTile() {
    if (!enabled()) return null;
    const s = state(), st = s.streak, d0 = today();
    const met = new Set(s.goalDays.concat(s.legacyDays)), frozen = new Set(st.frozen);
    const week = [];
    for (let i = 6; i >= 0; i--) week.push(LM.studyTimeLogic.addDays(d0, -i));
    const note = st.todayDone ? "Today counts. The streak grows."
      : st.current ? "Reach today's goal of " + s.ring.goal + " min to keep it going."
      : "A day counts when you reach your daily goal of " + s.ring.goal + " min.";
    return el("section", { class: "card bento-tile streak-card", "aria-labelledby": "streak-title" }, [
      el("div", { class: "streak-main" }, [
        el("h2", { class: "tile-title", id: "streak-title", text: "Streak · " + plural(st.current, "day") }),
        el("p", { class: "tool-note", text: note }),
        el("p", { class: "tool-note streak-freezes", text: "Freezes: " + st.freezes + " of " + cfg().maxFreezes + " – one saves a single missed day; you earn one every " + cfg().freezeEvery + " days of streak." })
      ]),
      el("ol", { class: "week-dots", "aria-label": "Last 7 days" }, week.map(function (day) {
        const js = dateOf(day), isToday = day === d0;
        const on = met.has(day), fr = frozen.has(day);
        return el("li", { class: "week-day" + (on ? " is-active" : "") + (fr ? " is-frozen" : "") + (isToday ? " is-today" : "") }, [
          el("span", { class: "week-dot", "aria-hidden": "true" }, on ? LM.icon("check", { size: 12 }) : fr ? "*" : null),
          el("span", { class: "visually-hidden", text: (isToday ? "today, " : "") + LM.fmt.weekday(js) + " " + LM.fmt.dayMonth(js) + ": " + (on ? "goal reached" : fr ? "saved by a freeze" : "goal not reached") })
        ]);
      }))
    ]);
  }

  function confetti() { if (LM.confetti) LM.confetti.burst(); }

  LM.motivation = {
    badgeFacts: badgeFacts, badges: badges,
    enabled: enabled, goalMinutes: goalMinutes, reconcile: reconcile, reconcileNow: reconcileNow, sessionDone: sessionDone,
    state: state, heroPanel: heroPanel, streakTile: streakTile,
    xpByDay: function () { return ML().totals(pd().motivation(), sources(), cfg()).byDay; }, localDay: localDay
  };
})(window.LM);
