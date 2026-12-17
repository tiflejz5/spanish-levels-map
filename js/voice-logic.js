/*
 * voice-logic.js — pure logic of choosing a speech voice (stage 28): no DOM and no speechSynthesis (tests: node tools/tests.js).
 * The locale codes come from LM.APP.speech (js/config.js); this file knows no language.
 *
 *   fits(lang, prefix)                  "es_ES" / "es-es" fits "es-ES"; a bare prefix "es" fits every "es-…"
 *   order(voices, prefixes)             voices matching the prefixes, in the order of the prefixes, local voices first in each
 *   choose(voices, wanted, all)         → { voice, match: "exact" | "other" | "none" }
 *                                         wanted = the chosen variant's prefixes (e.g. ["es-ES"]), all = every target prefix;
 *                                         "other": no voice of the wanted variant, a voice of another one (another accent)
 *   region(lang)                        "es-MX" → "MX" ("" for a bare language)
 *   detectOS(ua, platform, touchPoints) → "windows" | "macos" | "ios" | "android" | "other"
 *                                         (an iPad that reports a Mac with a touch screen counts as iOS)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  function norm(s) { return String(s || "").replace(/_/g, "-").toLowerCase(); }

  function fits(lang, prefix) {
    const l = norm(lang), p = norm(prefix);
    if (!l || !p) return false;
    return l === p || l.indexOf(p + "-") === 0;
  }

  function order(voices, prefixes) {
    const all = Array.isArray(voices) ? voices : [];
    const out = [];
    (prefixes || []).forEach(function (p) {
      const group = all.filter(function (v) { return v && fits(v.lang, p) && out.indexOf(v) === -1; });
      group.sort(function (a, b) { return (b.localService ? 1 : 0) - (a.localService ? 1 : 0); });
      group.forEach(function (v) { out.push(v); });
    });
    return out;
  }

  function choose(voices, wanted, all) {
    const exact = order(voices, wanted);
    if (exact.length) return { voice: exact[0], match: "exact" };
    const other = order(voices, (all || []).concat(wanted || []));
    if (other.length) return { voice: other[0], match: "other" };
    return { voice: null, match: "none" };
  }

  function region(lang) {
    const parts = norm(lang).split("-");
    return parts.length > 1 && /^[a-z]{2}$|^\d{3}$/.test(parts[1]) ? parts[1].toUpperCase() : "";
  }

  function detectOS(ua, platform, touchPoints) {
    const u = String(ua || ""), p = String(platform || "");
    if (/android/i.test(u)) return "android";
    if (/iphone|ipad|ipod/i.test(u) || /^(iphone|ipad|ipod)/i.test(p)) return "ios";
    if (/mac/i.test(p) || /macintosh|mac os x/i.test(u)) return (touchPoints || 0) > 1 ? "ios" : "macos";
    if (/win/i.test(p) || /windows/i.test(u)) return "windows";
    return "other";
  }

  LM.voiceLogic = { fits: fits, order: order, choose: choose, region: region, detectOS: detectOS };
})(window.LM);
