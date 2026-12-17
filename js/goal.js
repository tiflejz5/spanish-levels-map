/*
 * goal.js — the goal with a date and the weekly target (stage 9): "N days to <goal name>", "This week: x of 5 stops".
 *
 *   LM.goal.info()            { name, date, days, target, week } of the active profile, or null without a profile
 *   LM.goal.countdownText(i)  "74 days to <name>" / "1 day to <name>" / "<name>: today!" / "<name>: 3 days ago"
 *   LM.goal.weekText(i)       "This week: 2 of 5 stops"
 *   LM.goal.form(opts)        the "Set goal" form (name, date, stops a week); opts.onSaved()
 *   LM.goal.editDialog()      the same form in a dialog (profile menu)
 *
 *   LM.goal.plan(i)           stage 24: the plan to the date { pace, status, label, … } (js/pace-logic.js), or null
 *   LM.goal.planTexts(p)      { pace: "2 stops a day to finish A1–A2 and <track title> on time", status, today }
 *
 * Stage 24: without a saved date the plan uses LM.APP.goal.defaultDate; the scope (levels and tracks to finish) and the
 * study days a week come from slm.prefs planScope / studyDays (defaults in LM.APP.goal).
 * State: slm.prefs (goalName, goalDate, weeklyTarget, planScope, studyDays; js/profile-data.js). The default name comes from LM.APP.goal
 * (js/config.js), so this file stays language-neutral (spec 09). The weekly count: LM.trail.weekCount (Monday–Sunday, local).
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  let formCount = 0;

  function plural(n, one, other) { return LM.plural(n, one, other); }
  function defaultName() { return (LM.APP.goal && LM.APP.goal.defaultName) || "My goal"; }

  function cfg() { return LM.APP.goal || {}; }
  function defaultDate() { return cfg().defaultDate || ""; }

  function info() {
    if (!LM.app.getActiveProfile() || !LM.profileData) return null;
    const p = LM.profileData.prefs();
    const today = LM.learn.today();
    const date = p.goalDate || defaultDate(); // stage 24: the trip date by default
    return {
      name: p.goalName || defaultName(), custom: !!p.goalName, date: date, target: p.weeklyTarget,
      days: date ? LM.dailyLogic.daysUntil(date, today) : null,
      week: LM.trail && LM.trail.weekCount ? LM.trail.weekCount(today) : 0,
      scope: p.planScope || cfg().defaultScope || [], studyDays: p.studyDays
    };
  }

  // ---------- the plan (stage 24) ----------

  /** Levels and tracks the learner can put in a plan: [{ id, label, kind: "level" | "track", index }] (levels with content). */
  function scopeChoices() {
    const levels = LM.LEVEL_IDS.map(function (id, index) { return { id: id, label: LM.ui.landLabel(id), kind: "level", index: index }; })
      .filter(function (l) { return LM.syl.isAvailable(l.id); });
    const tracks = LM.syl.tracks().map(function (t) { return { id: t.id, label: t.title, kind: "track", index: 99 }; });
    return levels.concat(tracks);
  }

  function pad(n) { return String(n).padStart(2, "0"); }
  function localDay(iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function plan(i) {
    i = i || info();
    if (!i || !LM.trail || !LM.trail.ready || !LM.trail.ready() || !LM.paceLogic) return null;
    const choices = scopeChoices();
    const chosen = choices.filter(function (c) { return i.scope.indexOf(c.id) !== -1; });
    if (!chosen.length) return null;
    const levels = chosen.filter(function (c) { return c.kind === "level"; });
    const tracks = chosen.filter(function (c) { return c.kind === "track"; });
    const stops = LM.trail.scopeStops(levels.map(function (l) { return l.id; }), tracks.map(function (t) { return t.id; }))
      .map(function (s) { return { done: s.done, at: s.at ? localDay(s.at) : null }; });
    if (!stops.length) return null;
    const p = LM.paceLogic.plan({ stops: stops, today: LM.learn.today(), date: i.date, perWeek: i.studyDays });
    p.label = LM.paceLogic.scopeLabel(levels, tracks.map(function (t) { return t.label; }));
    return p;
  }

  const STATUS = { ahead: "Ahead of plan", "on-track": "On track", behind: "Behind plan", done: "Plan done", past: "Date reached" };

  function planTexts(p) {
    if (!p) return null;
    const stops = function (n) { return plural(n, "stop"); };
    const pace = p.status === "done" ? "Everything in " + p.label + " is passed."
      : p.status === "past" ? p.remaining + " of " + p.total + " stops in " + p.label + " still open."
      : stops(p.pace.n) + " a " + p.pace.per + " to finish " + p.label + " on time";
    const t = p.todayTarget;
    const today = {
      ahead: t ? "You are ahead. " + stops(t) + " today keeps the lead – or spend the time on reviews." : "You are ahead and today's stops are done. Reviews are a good next step.",
      "on-track": t ? "Pass " + stops(t) + " today to stay on track." : "Today's stops are done. Reviews are a good next step.",
      behind: t ? "Pass " + stops(t) + " today to catch up – the Start button picks the next one." : "Today's stops are done – you are catching up.",
      done: "Keep it fresh with reviews and Practice.",
      past: "Set a new date or a smaller plan in Change plan."
    }[p.status];
    return { pace: pace, status: STATUS[p.status], today: today, note: p.status === "done" || p.status === "past" ? "" : plural(p.remaining, "stop") + " left · " + plural(p.studyDays, "study day") + " to go · " + p.done + " of " + p.total + " passed" };
  }

  function countdownText(i) {
    if (!i || i.days === null) return "";
    if (i.days > 0) return plural(i.days, "day") + (i.custom ? " to " + i.name : " until " + (cfg().place || i.name));
    if (i.days === 0) return i.name + ": today!";
    return i.name + ": " + plural(-i.days, "day") + " ago";
  }

  /** The end screen of the daily session: "<name> in 74 days". */
  function inDaysText(i) {
    if (!i || i.days === null) return "";
    if (i.days > 0) return i.name + " in " + plural(i.days, "day");
    return countdownText(i);
  }

  function weekText(i) { return i ? "This week: " + i.week + " of " + plural(i.target, "stop") : ""; }

  /**
   * The form: goal name (empty = the default), date (required), stops a week (1–50). opts: { onSaved, submitLabel, submitVariant }.
   * Returns { node, submit() → true when saved }.
   */
  function form(opts) {
    opts = opts || {};
    const n = ++formCount;
    const p = LM.profileData.prefs();
    const id = function (k) { return "goal-" + k + "-" + n; };
    const name = el("input", { type: "text", class: "field", id: id("name"), maxlength: "60", autocomplete: "off", value: p.goalName, placeholder: defaultName() });
    const date = el("input", { type: "date", class: "field", id: id("date"), value: p.goalDate || defaultDate(), min: LM.learn.today(), required: true, "aria-describedby": id("error") });
    const target = el("input", { type: "number", class: "field goal-target", id: id("target"), min: "1", max: "50", step: "1", inputmode: "numeric", value: String(p.weeklyTarget) });
    // stage 23: the daily goal in minutes of active study (the streak counts days that reach it)
    const minutes = el("input", { type: "number", class: "field goal-target", id: id("minutes"), min: "5", max: "240", step: "5", inputmode: "numeric", value: String(p.dailyMinutes) });
    // stage 24: study days a week and what to finish before the date
    const studyDays = el("input", { type: "number", class: "field goal-target", id: id("days"), min: "1", max: "7", step: "1", inputmode: "numeric", value: String(p.studyDays) });
    const scopeNow = p.planScope || cfg().defaultScope || [];
    const boxes = scopeChoices().map(function (c) {
      const box = el("input", { type: "checkbox", id: id("scope-" + c.id), value: c.id });
      box.checked = scopeNow.indexOf(c.id) !== -1;
      return { c: c, box: box };
    });
    const error = el("p", { class: "dialog-error", id: id("error"), "aria-live": "polite" });
    function submit() {
      const day = date.value;
      if (!LM.learn.isDay(day)) {
        error.textContent = "Choose the date of your goal.";
        date.setAttribute("aria-invalid", "true");
        date.focus();
        return false;
      }
      const t = Math.floor(Number(target.value));
      if (!(t >= 1 && t <= 50)) {
        error.textContent = "Choose between 1 and 50 stops a week.";
        target.setAttribute("aria-invalid", "true");
        target.focus();
        return false;
      }
      const m = Math.floor(Number(minutes.value));
      if (!(m >= 5 && m <= 240)) {
        error.textContent = "Choose a daily goal between 5 and 240 minutes.";
        minutes.setAttribute("aria-invalid", "true");
        minutes.focus();
        return false;
      }
      const sd = Math.floor(Number(studyDays.value));
      if (!(sd >= 1 && sd <= 7)) {
        error.textContent = "Choose between 1 and 7 study days a week.";
        studyDays.setAttribute("aria-invalid", "true");
        studyDays.focus();
        return false;
      }
      const scope = boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.c.id; });
      if (boxes.length && !scope.length) {
        error.textContent = "Choose at least one level or track to finish before the date.";
        boxes[0].box.focus();
        return false;
      }
      [date, target, minutes, studyDays].forEach(function (x) { x.removeAttribute("aria-invalid"); });
      error.textContent = "";
      LM.profileData.setPref("goalName", name.value);
      LM.profileData.setPref("goalDate", day);
      LM.profileData.setPref("weeklyTarget", t);
      LM.profileData.setPref("dailyMinutes", m);
      LM.profileData.setPref("studyDays", sd);
      if (boxes.length) LM.profileData.setPref("planScope", scope);
      if (opts.onSaved) opts.onSaved();
      return true;
    }
    const field = function (input, label, hint) {
      return el("div", { class: "form-field goal-field" }, [el("label", { class: "field-label", for: input.id, text: label }), input, hint ? el("p", { class: "field-hint", text: hint }) : null]);
    };
    const node = el("form", { class: "goal-form", novalidate: true, onsubmit: function (e) { e.preventDefault(); submit(); } }, [
      el("div", { class: "goal-fields" }, [
        field(name, "Goal", "Empty = “" + defaultName() + "”"),
        field(date, "Date"),
        field(target, "Trail stops a week"),
        field(minutes, "Daily goal (minutes)", "Active study time"),
        field(studyDays, "Study days a week", "The plan counts only these")
      ]),
      boxes.length ? el("fieldset", { class: "goal-scope" }, [
        el("legend", { class: "field-label", text: "Finish before the date" }),
        el("div", { class: "goal-scope-list" }, boxes.map(function (b) {
          return el("label", { class: "goal-scope-item", for: b.box.id }, [b.box, el("span", { text: b.c.label })]);
        }))
      ]) : null,
      error,
      opts.submitLabel ? el("button", { type: "submit", class: "btn " + (opts.submitVariant || "btn-primary") }, opts.submitLabel) : null
    ]);
    return { node: node, submit: submit };
  }

  function editDialog() {
    LM.app.withProfile("Your goal is saved in your profile.", function () {
      let dlg = null;
      const f = form({ onSaved: function () { if (dlg) dlg.close(true); } });
      dlg = LM.dialogs.open({
        title: "Goal and plan",
        className: "dialog-goal",
        body: [el("p", { class: "tool-note", text: "Today counts down to the date, works out how many stops a day finish your plan on time, and shows your trail stops this week (Monday to Sunday) and your minutes of study today." }), f.node],
        cancelValue: false,
        actions: [
          { label: "Cancel", value: false },
          { label: "Save", variant: "btn-primary", value: true, onClick: function () { return f.submit(); } }
        ]
      });
      dlg.result.then(function (ok) { if (ok && LM.app) LM.app.renderAll(); });
    });
  }

  LM.goal = { info: info, plan: plan, planTexts: planTexts, scopeChoices: scopeChoices, countdownText: countdownText, inDaysText: inDaysText, weekText: weekText, form: form, editDialog: editDialog };
})(window.LM);
