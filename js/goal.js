/*
 * goal.js — the goal with a date and the weekly target (stage 9): "N days to <goal name>", "This week: x of 5 stops".
 *
 *   LM.goal.info()            { name, date, days, target, week } of the active profile, or null without a profile
 *   LM.goal.countdownText(i)  "74 days to <name>" / "1 day to <name>" / "<name>: today!" / "<name>: 3 days ago"
 *   LM.goal.weekText(i)       "This week: 2 of 5 stops"
 *   LM.goal.form(opts)        the "Set goal" form (name, date, stops a week); opts.onSaved()
 *   LM.goal.editDialog()      the same form in a dialog (profile menu)
 *
 * State: slm.prefs (goalName, goalDate, weeklyTarget; js/profile-data.js). The default name comes from LM.APP.goal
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

  function info() {
    if (!LM.app.getActiveProfile() || !LM.profileData) return null;
    const p = LM.profileData.prefs();
    const today = LM.learn.today();
    return {
      name: p.goalName || defaultName(), date: p.goalDate, target: p.weeklyTarget,
      days: p.goalDate ? LM.dailyLogic.daysUntil(p.goalDate, today) : null,
      week: LM.trail && LM.trail.weekCount ? LM.trail.weekCount(today) : 0
    };
  }

  function countdownText(i) {
    if (!i || i.days === null) return "";
    if (i.days > 0) return plural(i.days, "day") + " to " + i.name;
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
    const date = el("input", { type: "date", class: "field", id: id("date"), value: p.goalDate, min: LM.learn.today(), required: true, "aria-describedby": id("error") });
    const target = el("input", { type: "number", class: "field goal-target", id: id("target"), min: "1", max: "50", step: "1", inputmode: "numeric", value: String(p.weeklyTarget) });
    // stage 23: the daily goal in minutes of active study (the streak counts days that reach it)
    const minutes = el("input", { type: "number", class: "field goal-target", id: id("minutes"), min: "5", max: "240", step: "5", inputmode: "numeric", value: String(p.dailyMinutes) });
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
      [date, target, minutes].forEach(function (x) { x.removeAttribute("aria-invalid"); });
      error.textContent = "";
      LM.profileData.setPref("goalName", name.value);
      LM.profileData.setPref("goalDate", day);
      LM.profileData.setPref("weeklyTarget", t);
      LM.profileData.setPref("dailyMinutes", m);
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
        field(minutes, "Daily goal (minutes)", "Active study time")
      ]),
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
        title: "Goal, daily and weekly target",
        className: "dialog-goal",
        body: [el("p", { class: "tool-note", text: "Today counts down to the date, shows your trail stops this week (Monday to Sunday) and your minutes of study today." }), f.node],
        cancelValue: false,
        actions: [
          { label: "Cancel", value: false },
          { label: "Save", variant: "btn-primary", value: true, onClick: function () { return f.submit(); } }
        ]
      });
      dlg.result.then(function (ok) { if (ok && LM.app) LM.app.renderAll(); });
    });
  }

  LM.goal = { info: info, countdownText: countdownText, inDaysText: inDaysText, weekText: weekText, form: form, editDialog: editDialog };
})(window.LM);
