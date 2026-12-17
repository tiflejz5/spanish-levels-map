/*
 * config.js — LM.APP: every value that names this app or its target language (spec 02 §3).
 * Language-neutral files read these values and never hard-code them (spec 09, rule 1).
 * LM.VERSION is the cache-busting stamp; `npm run build -- --bump` rewrites it together with ?v= in index.html.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  LM.VERSION = "188"; // lm-version (rewritten by tools/build.js --bump; do not edit by hand)

  LM.APP = {
    id: "es",
    language: "Spanish",
    nativeName: "español",
    appTitle: "Spanish Levels Map",
    tagline: "Your map of Spanish, A1–C2",
    targetLang: "es",
    uiLang: "en",
    storagePrefix: "slm.",
    exportName: "spanish-levels-map",
    speech: {
      voices: ["es-ES", "es-MX", "es-US", "es"],
      rate: 0.9,
      variants: [
        { id: "es-ES", label: "Spain", voices: ["es-ES"] },
        { id: "es-419", label: "Latin America", voices: ["es-MX", "es-US", "es"] }
      ]
    },
    chars: "á é í ó ú ü ñ ¿ ¡".split(" "),
    // Example rows in the flashcard import field (tab-separated: type, front, back)
    importSample: "basic\tEstoy de acuerdo.\tI agree.\ncloze\tAyer {{fui}} al cine.",
    mistakesHeading: "Common mistakes",
    lab: { title: "Tense & Mood Lab" },
    // The goal with a date on Today (stage 9): the default name when the learner leaves the field empty
    // stage 24: the plan to the trip — the default date, the place named in "N days until Spain", what to finish before
    // the date (level ids and track ids) and study days a week
    goal: { defaultName: "Trip to Spain", defaultDate: "2027-02-27", place: "Spain", defaultScope: ["A1", "A2", "spain"], studyDaysPerWeek: 6 },
    // Motivation (stage 23): every XP value, the rank curve and names, the streak freezes and the default daily goal.
    // Ranks are independent of the CEFR levels; XP from rank n to n + 1 = rankBase × n^rankExp.
    motivation: {
      xp: { stop: 20, checkpoint: 40, scenario: 30, setPoint: 1, cardGood: 2, minute: 1, dailyGoal: 25 },
      rankBase: 250,
      rankExp: 1.4,
      ranks: ["Turista", "Mochilero", "Viajero", "Vecino", "Local", "Madrileño de adopción"],
      freezeEvery: 7,      // every 7 days of streak earn one freeze
      maxFreezes: 2,
      dailyMinutes: 20,    // default daily goal in minutes of active study (js/studytime.js)
      topRankText: "The top rank. ¡Enhorabuena!"
    },
    // The profile created silently on the first visit (stage 9: no profile wall; one learner)
    defaultProfileName: "Me",
    reportUrl: "https://github.com/tiflejz5/spanish-levels-map/issues/new?labels=content&title=",
    reportMail: "",
    sourceUrl: "https://github.com/tiflejz5/spanish-levels-map"
  };
})(window.LM);
