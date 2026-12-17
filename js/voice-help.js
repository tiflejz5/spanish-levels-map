/*
 * voice-help.js — help with the speech voice (stage 28): the voice line of the profile menu and the dialog
 * "How to add a voice", with the learner's system picked first. Steps and the sample sentence: LM.APP.speech (js/config.js);
 * the choice of voice: js/voice-logic.js and LM.speech.status().
 *
 *   LM.voiceHelp.os()             the learner's system: "windows" | "macos" | "ios" | "android" | "other"
 *   LM.voiceHelp.regionName(code) "CA" → "Canada" (Intl.DisplayNames; the code itself where that is missing)
 *   LM.voiceHelp.statusText(st)   one sentence about LM.speech.status() for the menu, or "" when nothing needs saying
 *   LM.voiceHelp.openDialog()     the dialog with the steps for this system and buttons for the other systems
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const el = LM.utils.el;
  const ORDER = ["windows", "macos", "ios", "android", "other"];

  function cfg() { return (LM.APP && LM.APP.speech) || {}; }

  function os() {
    try {
      const n = window.navigator || {};
      const platform = (n.userAgentData && n.userAgentData.platform) || n.platform || "";
      return LM.voiceLogic.detectOS(n.userAgent, platform, n.maxTouchPoints);
    } catch (e) { return "other"; }
  }

  function regionName(code) {
    if (!code) return "";
    try {
      if (typeof Intl !== "undefined" && Intl.DisplayNames) return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
    } catch (e) { /* an unknown code */ }
    return code;
  }

  function statusText(st) {
    if (!st) return "";
    const lang = LM.APP.language;
    if (st.state === "unsupported") return "This browser cannot read text aloud: listening shows the transcript and dictation is skipped. Google Chrome, Microsoft Edge and Safari can.";
    if (st.state === "loading") return "Looking for " + lang + " voices…";
    if (st.state === "none") return "This browser has no " + lang + " voice: listening shows the transcript and dictation is skipped. You can add one in your system settings.";
    if (st.state === "other") {
      const where = st.region ? "from " + regionName(st.region) : "of another region";
      return "No voice from " + st.variant + " in this browser, so the app uses one " + where + " (" + st.voice.lang + "). It works fine; only the accent is a little different.";
    }
    return st.voice ? "Voice: " + st.voice.name + " (" + st.voice.lang + ")" : "";
  }

  function stepsNode(id) {
    const all = cfg().install || {};
    const it = all[id] || all.other || { label: "", steps: [] };
    return el("div", { class: "voice-steps", "aria-live": "polite" }, [
      el("h3", { class: "voice-steps-title", text: it.label }),
      el("ol", { class: "voice-steps-list" }, (it.steps || []).map(function (s) { return el("li", { text: s }); })),
      it.tip ? el("p", { class: "tool-note", text: it.tip }) : null
    ]);
  }

  function openDialog() {
    const all = cfg().install || {};
    const ids = ORDER.filter(function (k) { return all[k]; });
    let cur = os();
    if (ids.indexOf(cur) === -1) cur = "other";
    const holder = el("div", {}, stepsNode(cur));
    const buttons = ids.map(function (k) {
      return el("button", {
        type: "button", class: "chip-btn voice-os", "aria-pressed": k === cur ? "true" : "false", "data-os": k,
        onclick: function () {
          cur = k;
          holder.replaceChildren(stepsNode(k));
          buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.os === k ? "true" : "false"); });
        }
      }, all[k].label);
    });
    const name = cfg().voiceName || LM.APP.language;
    LM.dialogs.open({
      title: "How to add a " + name + " voice",
      className: "voice-dialog",
      body: [
        el("p", { text: "The app reads " + LM.APP.language + " with the voices of your system and browser. Nothing is downloaded from this site and nothing leaves your device." }),
        holder,
        el("p", { class: "voice-os-label", id: "voice-os-label", text: "Another system:" }),
        el("div", { class: "voice-os-row", role: "group", "aria-labelledby": "voice-os-label" }, buttons)
      ],
      actions: [{ label: "Close", value: true, variant: "btn-primary", autofocus: true }]
    });
  }

  LM.voiceHelp = { os: os, regionName: regionName, statusText: statusText, openDialog: openDialog };
})(window.LM);
