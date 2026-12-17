/*
 * studytime.js — the study-time clock (stage 22). Rules and sums: js/studytime-logic.js; storage: slm.studytime
 * (LM.profileData.studyTime / addStudyTime, js/profile-data.js).
 *
 * Once a second the clock asks which kind of learning is on screen (LM.studyTimeLogic.kindOfView with the view from
 * LM.state, the session kind of the exercise engine and of the daily session) and adds the time since the last tick when
 * the tab is visible (Page Visibility API) and the last input (scroll, click, key, touch) is at most 60 s old.
 * Time is kept in memory per profile, day and kind and saved every 15 s, on every page change, when the tab is hidden
 * and on pagehide. Without a profile nothing is counted.
 *
 *   LM.studyTime.kind()     the kind counted right now, or null
 *   LM.studyTime.flush()    saves what is in memory (e.g. before Stats draws the numbers)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const TICK_MS = 1000;
  const SAVE_MS = 15000;

  let lastTick = Date.now();
  let lastInput = Date.now();
  let lastSave = Date.now();
  const pending = {}; // "<profileId>|<day>|<kind>" → ms

  function L() { return LM.studyTimeLogic; }

  function visible() {
    try { return document.visibilityState !== "hidden"; } catch (e) { return true; }
  }

  function profileId() {
    const p = LM.app && LM.app.getActiveProfile && LM.app.getActiveProfile();
    return p ? p.id : null;
  }

  function kind() {
    if (!L() || !LM.state || !profileId()) return null;
    let engineKind = null, dailyKind = null;
    try { engineKind = LM.exercises && LM.exercises.timeKind ? LM.exercises.timeKind() : null; } catch (e) { engineKind = null; }
    try { dailyKind = LM.daily && LM.daily.timeKind ? LM.daily.timeKind() : null; } catch (e) { dailyKind = null; }
    return L().kindOfView(LM.state.view, { trackPage: !!(LM.state.route && LM.state.route.track), engineKind: engineKind, dailyKind: dailyKind });
  }

  function tick() {
    const now = Date.now();
    const k = kind();
    const ms = L() ? L().accrue(lastTick, now, { visible: visible(), kind: k, lastInput: lastInput }) : 0;
    lastTick = now;
    if (ms > 0 && LM.learn) {
      const key = profileId() + "|" + LM.learn.today() + "|" + k;
      pending[key] = (pending[key] || 0) + ms;
    }
    if (now - lastSave >= SAVE_MS) flush(false);
  }

  function profileExists(pid) {
    const list = LM.state && LM.state.profiles && LM.state.profiles.profiles;
    return !!(list && list.some(function (p) { return p.id === pid; }));
  }

  /** Saves whole seconds (all = true: rounds the rest too, used when the page goes away). */
  function flush(all) {
    lastSave = Date.now();
    if (!LM.profileData || !LM.profileData.addStudyTime) return;
    Object.keys(pending).forEach(function (key) {
      const parts = key.split("|");
      const ms = pending[key];
      const sec = all ? Math.round(ms / 1000) : Math.floor(ms / 1000);
      if (sec > 0 && profileExists(parts[0])) LM.profileData.addStudyTime(parts[0], parts[1], parts[2], sec);
      const rest = ms - sec * 1000;
      if (all || rest <= 0 || !profileExists(parts[0])) delete pending[key]; else pending[key] = rest;
    });
    if (LM.motivation) LM.motivation.reconcile(); // the daily goal may have just been reached (stage 23)
  }

  function onInput() { lastInput = Date.now(); }

  function onVisibility() {
    if (visible()) { lastTick = Date.now(); lastInput = lastTick; } // a hidden tab never adds time
    else { tick(); flush(true); }
  }

  function init() {
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (t) { window.addEventListener(t, onInput, { passive: true, capture: true }); });
    window.addEventListener("scroll", onInput, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    // A page change: count the old page up to now, save, and treat the navigation as input
    window.addEventListener("hashchange", function () { tick(); flush(false); onInput(); }, true);
    window.addEventListener("pagehide", function () { tick(); flush(true); });
    setInterval(tick, TICK_MS);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  }

  LM.studyTime = { kind: kind, flush: function () { tick(); flush(false); } };
})(window.LM);
