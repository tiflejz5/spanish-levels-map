/*
 * listen.js — "Listen & repeat" (stage 10): a hands-free queue of sentences.
 *
 *   #/review/listen                     choose a source
 *   #/review/listen?topic=<topic id>    the "Start here" sentences of a topic page (works without a profile)
 *   #/review/listen?deck=<deck id>      a deck (built-in or your own, My words included)
 *   #/review/listen?due=1               today's due flashcards (deck cards only; mistakes and exercises stay in Review)
 *
 * One sentence = LM.phrasesLogic.STEPS: the target sentence is read → your turn (1.5 × its length) → the English meaning is
 * shown → the sentence is read again → a short gap → the next one. English is shown, never spoken: only target-language
 * text goes to speech (spec 05 §4). Controls: Start, Pause / Resume, Skip, Slower (slowSpeech, shared with dialogues), Stop.
 * The Screen Wake Lock API keeps the screen on while it plays, when the browser has it; the note says plainly that a
 * locked phone usually stops the voice. Nothing is saved apart from the Slower choice; listening is not a study day.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  const HASH = "#/review/listen";
  const MAX_ITEMS = 40;

  function PL() { return LM.phrasesLogic; }
  function hasProfile() { return !!(LM.app && LM.app.getActiveProfile()); }
  function F() { return LM.cards && LM.cards.internal; }

  function parseRoute(hash) {
    const m = /^#\/review\/listen\/?(?:\?(.*))?$/.exec(hash || "");
    if (!m) return null;
    const q = {};
    String(m[1] || "").split("&").forEach(function (kv) {
      const i = kv.indexOf("=");
      if (i > 0) { try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* a broken value is ignored */ } }
    });
    if (q.topic) return { kind: "topic", topic: q.topic };
    if (q.deck) return { kind: "deck", deck: q.deck };
    if (q.due) return { kind: "due" };
    return { kind: "choose" };
  }

  // =====================================================================
  // SOURCES → Promise<{ title, items: [{ es, en }], back: { href, label } } | { error }>
  // =====================================================================

  function fromTopic(id) {
    const t = LM.syl.topic(id);
    const md = t && LM.PAGES && LM.PAGES.pages && LM.PAGES.pages[t.file];
    if (!md) return Promise.resolve({ error: "This topic has no page yet." });
    return Promise.resolve({
      title: "Start here · " + LM.handbook.titleOf(t), items: PL().fromPage(md, t.category, LM.APP.language).items,
      back: { href: LM.syl.routeOf(t.id), label: "Back to the topic" }
    });
  }

  function pairs(cards) {
    const seen = {};
    return cards.map(PL().pairOfCard).filter(function (p) {
      if (!p) return false;
      const k = PL().keyOf(p.es);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    }).slice(0, MAX_ITEMS);
  }

  function fromDeck(id) {
    if (!hasProfile()) return Promise.resolve({ error: "Decks are part of a profile. Create or choose a profile first." });
    return F().loadDecks().then(function () {
      const d = F().deckById(id);
      if (!d) return { error: "There is no such deck." };
      return { title: d.title, items: pairs(F().cardsOf(id)), back: { href: "#/review/decks/deck/" + encodeURIComponent(id), label: "Back to the deck" } };
    });
  }

  function fromDue() {
    if (!hasProfile()) return Promise.resolve({ error: "Reviews are part of a profile. Create or choose a profile first." });
    return F().loadDecks().then(function () {
      const cards = LM.reviewQueue.queue().filter(function (it) { return it.kind === "card"; })
        .map(function (it) { return F().cardById(it.id); }).filter(Boolean);
      return { title: "Today's flashcards", items: pairs(cards), back: { href: "#/review", label: "Back to Review" } };
    });
  }

  // =====================================================================
  // WAKE LOCK
  // =====================================================================

  let lock = null, wantLock = false;
  function lockSupported() { return !!(navigator.wakeLock && navigator.wakeLock.request); }
  function keepAwake() {
    wantLock = true;
    if (!lockSupported() || lock) return;
    navigator.wakeLock.request("screen").then(function (l) {
      if (!wantLock) { l.release().catch(function () {}); return; }
      lock = l;
      l.addEventListener("release", function () { if (lock === l) lock = null; });
    }).catch(function () { lock = null; });
  }
  function letSleep() {
    wantLock = false;
    if (lock) { const l = lock; lock = null; l.release().catch(function () {}); }
  }
  // The browser drops the lock when the page is hidden: take it again on return
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && wantLock) keepAwake(); });

  // =====================================================================
  // PLAYER
  // =====================================================================

  let player = null; // the running one (one at a time)

  function stepLabel(step) {
    return { say: "Listen", turn: "Your turn: say it aloud", meaning: "Meaning", "say-again": "Once more", gap: "Next…" }[step] || "";
  }

  function makePlayer(src) {
    const items = src.items;
    const steps = PL().STEPS;
    let i = 0, step = 0, gen = 0, timer = null, lastMs = 0, state = "ready"; // ready | playing | paused | done | stopped

    const stepEl = el("p", { class: "lr-step", role: "status", "aria-live": "polite", text: "Ready" });
    const esEl = el("p", { class: "lr-es", lang: LM.APP.targetLang });
    const enEl = el("p", { class: "lr-en is-hidden" });
    const count = el("span", { class: "num lr-count" });
    const fill = el("div", { class: "progress-fill" });
    const bar = el("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(items.length), "aria-label": "Sentences done" }, fill);
    const controls = el("div", { class: "lr-controls" });
    const note = el("p", { class: "lr-note", text: lockSupported()
      ? "The screen stays on while this plays. If the phone locks anyway, the voice usually stops: unlock it and press Resume."
      : "Keep the screen on: on most phones the voice stops when the screen locks." });
    const node = el("section", { class: "card lr-card", "aria-label": "Listen & repeat player" }, [
      el("p", { class: "lr-source", text: src.title + " · " + LM.plural(items.length, "sentence") }),
      el("div", { class: "lr-progress" }, [bar, count]), stepEl, esEl, enEl, controls, note
    ]);

    function paint() {
      const it = items[Math.min(i, items.length - 1)];
      const s = steps[step];
      esEl.textContent = it.es;
      enEl.textContent = it.en || "";
      enEl.classList.toggle("is-hidden", !(state === "done" || s === "meaning" || s === "say-again" || s === "gap"));
      count.textContent = Math.min(i + 1, items.length) + " / " + items.length;
      const done = state === "done" ? items.length : i;
      fill.style.transform = "scaleX(" + done / items.length + ")";
      bar.setAttribute("aria-valuenow", String(done));
      stepEl.textContent = state === "ready" ? "Ready: press Start" : state === "paused" ? "Paused" : state === "done" ? "Done: " + LM.plural(items.length, "sentence")
        : state === "stopped" ? "Stopped at " + (i + 1) + " of " + items.length : stepLabel(s);
      const btn = function (cls, icon, text, fn, primary) {
        return el("button", { type: "button", class: "btn " + (primary ? "btn-primary" : "btn-secondary") + " lr-" + cls, onclick: fn }, LM.ui.withIcon(icon, text));
      };
      const list = [];
      if (state === "ready") list.push(btn("start", "play", "Start", start, true));
      if (state === "playing") list.push(btn("pause", "pause", "Pause", pause, true));
      if (state === "paused") list.push(btn("resume", "play", "Resume", resume, true));
      if (state === "playing" || state === "paused") list.push(btn("skip", "chevron-right", "Skip", skip), btn("stop", "square", "Stop", stop));
      if (state === "done" || state === "stopped") list.push(btn("again", "rotate-ccw", "Play again", again, true));
      list.push(LM.phrases.slowerToggle());
      controls.replaceChildren.apply(controls, list);
    }

    function later(fn, ms) { const g = gen; timer = setTimeout(function () { if (g === gen) fn(); }, ms); }

    function run() {
      gen++;
      clearTimeout(timer);
      const g = gen;
      const it = items[i];
      const s = steps[step];
      paint();
      if (s === "say" || s === "say-again") {
        const t0 = Date.now();
        const ok = LM.speech.speak(it.es, { force: true, owner: "listen", rate: LM.phrases.rate(), onend: function () {
          if (g !== gen) return;
          if (s === "say") lastMs = Date.now() - t0;
          advance();
        } });
        if (!ok) { lastMs = PL().estimateMs(it.es, LM.phrases.rate()); later(advance, lastMs); }
      } else if (s === "turn") later(advance, PL().repeatPause(lastMs || PL().estimateMs(it.es, LM.phrases.rate())));
      else if (s === "meaning") later(advance, Math.max(1500, PL().estimateMs(it.en || "", 1)));
      else later(advance, 800);
    }

    function advance() {
      step++;
      if (step >= steps.length) { step = 0; i++; }
      if (i >= items.length) { i = items.length - 1; finish("done"); return; }
      run();
    }

    function halt() { gen++; clearTimeout(timer); if (LM.speech.speaking("listen")) LM.speech.stop(); }
    function finish(how) { halt(); state = how; letSleep(); paint(); }
    function start() { if (LM.phrases.stopAll) LM.phrases.stopAll(); state = "playing"; keepAwake(); run(); }
    function pause() { halt(); state = "paused"; paint(); }
    function resume() { state = "playing"; keepAwake(); run(); } // the current step again (a sentence is read from its start)
    function skip() { halt(); step = 0; i++; if (i >= items.length) { i = items.length - 1; finish("done"); return; } if (state === "playing") run(); else paint(); }
    function stop() { finish("stopped"); }
    function again() { i = 0; step = 0; lastMs = 0; start(); }

    paint();
    return { node: node, stop: function () { if (state === "playing" || state === "paused") finish("stopped"); else halt(); letSleep(); },
      state: function () { return state; }, index: function () { return i; }, step: function () { return steps[step]; } };
  }

  // =====================================================================
  // VIEW
  // =====================================================================

  function head(lead) { return LM.ui.pageHead({ eyebrow: "Learn", title: "Listen & repeat", lead: lead }); }

  function chooser(view) {
    const box = el("div", { class: "lr-choose" });
    const last = LM.profileData && LM.profileData.lastPage ? LM.profileData.lastPage() : null;
    const lastTopic = last && last.hash ? LM.handbook.parseRoute(last.hash) : null;
    box.appendChild(el("section", { class: "card" }, [
      el("h2", { class: "section-title", text: "A topic" }),
      el("p", { text: "Every topic page has a “Start here” block with its key sentences. Open a page and choose “Listen & repeat” there." }),
      lastTopic && lastTopic.kind === "topic"
        ? el("p", null, el("a", { class: "btn btn-secondary", href: HASH + "?topic=" + encodeURIComponent(lastTopic.topicId) }, LM.ui.withIcon("play", "Your last page: " + LM.handbook.titleOf(LM.syl.topic(lastTopic.topicId)))))
        : null
    ]));
    if (!hasProfile()) {
      box.appendChild(el("p", { class: "tool-note", text: "With a profile you can also listen to today's flashcards or to any deck." }));
      view.appendChild(box);
      return;
    }
    box.appendChild(el("section", { class: "card" }, [
      el("h2", { class: "section-title", text: "Today's flashcards" }),
      el("p", { text: "The deck cards due today, read one by one. Rating them still happens in Review." }),
      el("p", null, el("a", { class: "btn btn-primary", href: HASH + "?due=1" }, LM.ui.withIcon("play", "Listen to today's cards")))
    ]));
    const decks = F().allDecks().filter(function (d) { return d.count > 0 && d.system !== "mistakes"; });
    const sel = el("select", { id: "lr-deck", "aria-label": "Deck" }, decks.map(function (d) { return el("option", { value: d.id, text: d.title + (d.level ? " (" + d.level + ")" : "") }); }));
    box.appendChild(el("section", { class: "card" }, [
      el("h2", { class: "section-title", text: "A deck" }),
      decks.length ? el("div", { class: "lr-choose-row" }, [
        el("label", { for: "lr-deck", class: "visually-hidden", text: "Deck" }), sel,
        el("button", { type: "button", class: "btn btn-secondary", onclick: function () { location.hash = HASH + "?deck=" + encodeURIComponent(sel.value); } }, LM.ui.withIcon("play", "Listen"))
      ]) : el("p", { text: "No decks with cards yet." })
    ]));
    view.appendChild(box);
  }

  function render(route) {
    const view = document.getElementById("view");
    route = route || parseRoute(location.hash) || { kind: "choose" };
    // The same address redrawn (profile badge, theme) keeps a running player
    if (player && view.dataset.file === location.hash && view.contains(player.node)) return;
    if (player) { player.stop(); player = null; }
    view.className = "view tool-view listen-view";
    view.dataset.file = location.hash;
    view.replaceChildren();
    document.title = "Listen & repeat · " + LM.APP.appTitle;
    if (route.kind === "choose") {
      view.appendChild(head("Sentences read aloud one by one: listen, say it, see the meaning, hear it again. Hands free."));
      chooser(view);
      U.setScroll(0);
      return;
    }
    view.appendChild(head("Listen, say it aloud in the pause, check the meaning, hear it again."));
    const slot = el("div", { class: "lr-slot" }, el("p", { class: "tool-note", text: "Loading…" }));
    view.appendChild(slot);
    const load = route.kind === "topic" ? fromTopic(route.topic) : route.kind === "deck" ? fromDeck(route.deck) : fromDue();
    const hash = location.hash;
    load.then(function (src) {
      if (location.hash !== hash) return;
      const back = src.back ? el("p", null, el("a", { class: "crumb", href: src.back.href }, LM.ui.withIcon("arrow-left", src.back.label))) : null;
      if (src.error || !src.items.length) {
        slot.replaceChildren(el("div", { class: "empty-state" }, [
          el("p", { class: "empty-state-text", text: src.error || "There are no sentences to listen to here." }),
          el("p", null, el("a", { href: HASH }, "Choose something else"))
        ]));
        return;
      }
      if (!LM.speech || !LM.speech.available()) {
        slot.replaceChildren(el("p", { class: "tool-note", text: "This browser has no " + LM.APP.language + " voice, so Listen & repeat cannot play. You can read the sentences on the topic page." }), back);
        return;
      }
      player = makePlayer(src);
      slot.replaceChildren(player.node, back);
    });
    U.setScroll(0);
  }

  window.addEventListener("hashchange", function () { if (player && !parseRoute(location.hash)) { player.stop(); player = null; } });
  window.addEventListener("pagehide", letSleep);

  LM.listen = { HASH: HASH, parseRoute: parseRoute, render: render, current: function () { return player; } };
})(window.LM);
