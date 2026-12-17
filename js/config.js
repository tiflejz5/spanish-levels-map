/*
 * config.js — LM.APP: every value that names this app or its target language (spec 02 §3).
 * Language-neutral files read these values and never hard-code them (spec 09, rule 1).
 * LM.VERSION is the cache-busting stamp; `npm run build -- --bump` rewrites it together with ?v= in index.html.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  LM.VERSION = "198"; // lm-version (rewritten by tools/build.js --bump; do not edit by hand)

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
      ],
      // Stage 28: the "Test voice" sentence and how to add a voice, per system (js/voice-help.js picks the learner's system)
      sample: "Hola, ¿qué tal? Vamos a aprender español juntos.",
      voiceName: "Spanish (Spain)",
      install: {
        windows: { label: "Windows", steps: [
          "Open Settings → Time & language → Speech.",
          "Under “Manage voices”, choose “Add voices”.",
          "Find “Spanish (Spain)” – Español (España) – tick it and choose Add.",
          "When it is installed, close every browser window and open the app again."
        ], tip: "Microsoft Edge also brings its own online Spanish voices, with nothing to install." },
        macos: { label: "macOS", steps: [
          "Open System Settings → Accessibility → Spoken Content.",
          "Next to “System voice”, open the list and choose “Manage Voices…”.",
          "Open “Spanish (Spain)” and tick a voice, for example Mónica, to download it.",
          "Quit the browser (⌘Q) and open the app again."
        ], tip: "" },
        ios: { label: "iPhone and iPad", steps: [
          "Open Settings → Accessibility → Spoken Content → Voices.",
          "Choose Spanish, then a voice under “Spain” (for example Mónica) and download it.",
          "Close Safari completely (swipe it away) and open the app again."
        ], tip: "" },
        android: { label: "Android", steps: [
          "Open Settings and search for “Text-to-speech output”.",
          "Choose “Speech Services by Google” as the preferred engine and open its settings (the gear).",
          "Open “Install voice data”, choose Spanish (Spain) and download a voice.",
          "Close the browser completely and open the app again."
        ], tip: "Menu names differ a little between phone makers; the search in Settings finds the page." },
        other: { label: "Other systems", steps: [
          "Open your system's speech or text-to-speech settings and add a Spanish (Spain) voice.",
          "Restart the browser and open the app again."
        ], tip: "Google Chrome and Microsoft Edge bring their own online Spanish voices on most systems." }
      }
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
      topRankText: "The top rank. ¡Enhorabuena!",
      // stage 25: badges — Spanish names, English "how to earn"; the rule (kind and n / level / unit) is checked by js/badges-logic.js
      badges: [
        { id: "first-stop", kind: "stops", n: 1, name: "Primer paso", text: "Pass your first trail stop." },
        { id: "first-checkpoint", kind: "checkpoints", n: 1, name: "Control superado", text: "Pass your first unit checkpoint." },
        { id: "goal-first", kind: "goalDays", n: 1, name: "Meta cumplida", text: "Reach your daily goal for the first time." },
        { id: "level-a1", kind: "level", level: "A1", name: "Madrid, conquistado", text: "Pass every A1 stop." },
        { id: "level-a2", kind: "level", level: "A2", name: "Toledo, a tus pies", text: "Pass every A2 stop." },
        { id: "level-b1", kind: "level", level: "B1", name: "Valencia, al día", text: "Pass every B1 stop." },
        { id: "level-b2", kind: "level", level: "B2", name: "Sevilla, con arte", text: "Pass every B2 stop." },
        { id: "spain-u1", kind: "unit", unit: "spain-u1", name: "Recién llegado", text: "Pass every scenario of Life in Spain unit 1, The first days." },
        { id: "spain-u2", kind: "unit", unit: "spain-u2", name: "Con las llaves", text: "Pass every scenario of Life in Spain unit 2, Your flat." },
        { id: "spain-u3", kind: "unit", unit: "spain-u3", name: "Papeles en regla", text: "Pass every scenario of Life in Spain unit 3, University and offices." },
        { id: "spain-u4", kind: "unit", unit: "spain-u4", name: "Más vale prevenir", text: "Pass every scenario of Life in Spain unit 4, Health and problems." },
        { id: "spain-u5", kind: "unit", unit: "spain-u5", name: "De tapas", text: "Pass every scenario of Life in Spain unit 5, Friends, going out and weekends." },
        { id: "streak-7", kind: "streak", n: 7, name: "Una semana seguida", text: "Keep a 7-day goal streak." },
        { id: "streak-30", kind: "streak", n: 30, name: "Constancia de hierro", text: "Keep a 30-day goal streak." },
        { id: "hours-1", kind: "hours", n: 1, name: "La primera hora", text: "Study for 1 hour in total." },
        { id: "hours-10", kind: "hours", n: 10, name: "Diez horas", text: "Study for 10 hours in total." },
        { id: "hours-50", kind: "hours", n: 50, name: "Medio centenar", text: "Study for 50 hours in total." },
        { id: "cards-100", kind: "cards", n: 100, name: "Cien tarjetas", text: "Review 100 flashcards." },
        { id: "cards-500", kind: "cards", n: 500, name: "Memoria de elefante", text: "Review 500 flashcards." },
        { id: "exam-90", kind: "exam90", name: "Sobresaliente", text: "Score 90 % or more in a practice set in Exam mode." },
        { id: "cando-all", kind: "candoAll", name: "¡Lo puedo todo!", text: "Reach every “I can…” statement." }
      ]
    },
    // The profile created silently on the first visit (stage 9: no profile wall; one learner)
    defaultProfileName: "Me",
    reportUrl: "https://github.com/tiflejz5/spanish-levels-map/issues/new?labels=content&title=",
    reportMail: "",
    sourceUrl: "https://github.com/tiflejz5/spanish-levels-map"
  };
})(window.LM);
