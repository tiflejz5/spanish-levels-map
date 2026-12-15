/*
 * phrases.js — "phrases first" on topic pages (stage 10). Pure logic: js/phrases-logic.js.
 *
 *   LM.phrases.enhancePage(article, topic, md, meta)   called by js/handbook.js on every topic page:
 *     1. "Start here" right under the title: the front-matter summary as a lead, 5–7 sentences of the page
 *        (LM.phrasesLogic.fromPage), each with Spanish, English, a listen button and "Repeat" (play → your turn, 1.5 × its
 *        length → play again); "Add these phrases to my cards", "Listen & repeat" (#/review/listen?topic=…), optional
 *        "Record and compare" (LM.recorder) and "Read the explanation" (moves to the introduction and focuses it).
 *     2. Dialogues (a quote with speaker labels on two or more lines): "Play the dialogue" / "Stop" (LM.speech.speakScript,
 *        two voices when there are two) and "Slower"; the line being read is highlighted (.is-reading, plus a text status).
 *     3. Every two-column "| <language> | English |" table: "Add these phrases to my cards" under it (LM.words.addPhrases).
 *   LM.phrases.slow() / setSlow(on)   the "Slower" choice: the slowSpeech preference of the profile, else this visit only
 *   LM.phrases.rate()                 the speech rate for dialogues and Listen & repeat
 *   LM.phrases.stopAll()              ends any playback of this module (view change)
 *
 * The explanation is never hidden: on a phone the page stays one column and "Read the explanation" jumps past the block.
 * Only target-language text goes to speech (spec 05 §4). Without a voice the listen, Repeat and Play buttons are hidden
 * (html[data-voice="none"] .needs-voice) and a short note says so.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const U = LM.utils;
  const el = U.el;
  function PL() { return LM.phrasesLogic; }

  let slowVisit = false;   // without a profile the choice lasts until the tab closes
  let active = null;       // { cancel() } of the running Repeat or dialogue
  const slowListeners = [];

  function hasProfile() { return !!(LM.app && LM.app.getActiveProfile() && LM.profileData); }
  function slow() { return hasProfile() ? LM.profileData.prefs().slowSpeech === true : slowVisit; }
  function setSlow(on) {
    if (hasProfile()) LM.profileData.setPref("slowSpeech", !!on); else slowVisit = !!on;
    // Listeners tied to a node that left the page are dropped
    for (let i = slowListeners.length - 1; i >= 0; i--) if (slowListeners[i].node && !slowListeners[i].node.isConnected) slowListeners.splice(i, 1);
    slowListeners.slice().forEach(function (l) { try { l.fn(slow()); } catch (e) { console.error(e); } });
  }
  /** fn(on) after every change; node (optional): the listener goes away once that node is no longer in the page. */
  function onSlowChange(fn, node) { slowListeners.push({ fn: fn, node: node || null }); }
  /** Rate for dialogues and Listen & repeat; undefined = the app default (LM.APP.speech.rate). */
  function rate() { return slow() ? PL().RATE_SLOW : undefined; }
  function reduced() { return !!(LM.reducedMotion && LM.reducedMotion()); }

  function stopAll() {
    const a = active;
    active = null;
    if (a) a.cancel();
  }

  /** A "Slower" switch (aria-pressed), kept in step with every other one on the screen. */
  function slowerToggle() {
    const b = el("button", { type: "button", class: "btn btn-secondary btn-small slower-toggle needs-voice", "aria-pressed": slow() ? "true" : "false",
      onclick: function () { setSlow(!slow()); } }, [el("span", { class: "slower-box", "aria-hidden": "true" }), "Slower"]);
    onSlowChange(function (on) { b.setAttribute("aria-pressed", on ? "true" : "false"); }, b);
    return b;
  }

  // =====================================================================
  // REPEAT: play → your turn (1.5 × its length) → play again
  // =====================================================================

  function repeat(text, btn, item, status) {
    const mine = active && active.btn === btn;
    stopAll();
    if (mine) return; // a second press stops
    let timer = null, done = false;
    const label = btn.querySelector(".repeat-label");
    function paint(phase) {
      item.classList.toggle("is-speaking", phase === "say" || phase === "again");
      item.classList.toggle("is-turn", phase === "turn");
      btn.setAttribute("aria-pressed", phase ? "true" : "false");
      label.textContent = phase === "say" ? "Listen…" : phase === "turn" ? "Your turn" : phase === "again" ? "Once more…" : "Repeat";
      status.textContent = phase === "turn" ? "Your turn: say it aloud." : phase === "again" ? "Listen once more and compare." : "";
    }
    const me = {
      btn: btn,
      cancel: function () { if (done) return; done = true; clearTimeout(timer); if (LM.speech.speaking("repeat")) LM.speech.stop(); paint(""); }
    };
    active = me;
    const t0 = Date.now();
    paint("say");
    const ok = LM.speech.speak(text, { force: true, owner: "repeat", onstop: function () { if (!done) { me.cancel(); if (active === me) active = null; } }, onend: function () {
      if (done) return;
      const ms = Date.now() - t0;
      paint("turn");
      timer = setTimeout(function () {
        if (done) return;
        paint("again");
        LM.speech.speak(text, { force: true, owner: "repeat",
          onstop: function () { if (!done) { me.cancel(); if (active === me) active = null; } },
          onend: function () { if (!done) { done = true; if (active === me) active = null; paint(""); } } });
      }, PL().repeatPause(ms));
    } });
    if (!ok) { me.cancel(); active = null; }
  }

  // =====================================================================
  // START HERE
  // =====================================================================

  function sentenceItem(p, i, status) {
    const es = el("p", { class: "start-es", lang: LM.APP.targetLang, text: p.es });
    const item = el("li", { class: "start-item" });
    const listen = LM.markdown.listenButton(item, function () { return p.es; }, "Listen: " + p.es);
    if (listen) {
      listen.classList.add("needs-voice");
      listen.addEventListener("click", function () { if (active) stopAll(); }, true); // a plain listen ends a running Repeat first
    }
    const btn = el("button", { type: "button", class: "btn btn-secondary btn-small repeat-btn needs-voice", "aria-pressed": "false",
      "aria-label": "Repeat: " + p.es + ". Plays it, gives you time to say it, then plays it again." }, [
      LM.icon("rotate-ccw", { size: 18 }), el("span", { class: "repeat-label", text: "Repeat" })
    ]);
    btn.addEventListener("click", function () { repeat(p.es, btn, item, status); });
    item.setAttribute("data-listen", p.es);
    item.append(
      el("span", { class: "start-num num", "aria-hidden": "true", text: String(i + 1) }),
      el("div", { class: "start-text" }, [es, p.en ? el("p", { class: "start-en", text: p.en }) : null]),
      el("div", { class: "start-actions" }, [listen, btn])
    );
    return item;
  }

  function canRecord() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof window.MediaRecorder !== "undefined" && !!LM.loadModule;
  }

  function startHere(topic, md, meta, explanationTarget) {
    const found = PL().fromPage(md, topic.category, LM.APP.language);
    if (!found.items.length) return null;
    const status = el("p", { class: "start-status", role: "status", "aria-live": "polite" });
    const recBox = el("div", { class: "start-rec", hidden: true });
    let recorder = null;
    const recBtn = el("button", { type: "button", class: "btn btn-link btn-small start-rec-toggle", "aria-expanded": "false",
      onclick: function () {
        const open = recBox.hidden;
        recBox.hidden = !open;
        recBtn.setAttribute("aria-expanded", open ? "true" : "false");
        if (open && !recorder) {
          recorder = true; // js/recorder.js loads on first use (as in the speaking trainer)
          LM.loadModule("js/recorder.js").then(function () {
            recorder = LM.recorder.create({ exam: "phrases", card: topic.id,
              hint: "Play a sentence, record yourself saying it, then listen to both. The recording stays only in this browser tab." });
            recBox.appendChild(recorder.node);
          }).catch(function () { recorder = null; recBox.textContent = "Recording could not load. The page works without it."; });
        }
      } }, LM.ui.withIcon("mic", "Record and compare"));
    const source = { route: LM.syl.routeOf(topic.id), title: topic.level + " · " + (meta.title || topic.title) };
    const read = el("button", { type: "button", class: "btn btn-link start-read", onclick: function () {
      const t = explanationTarget();
      if (!t) return;
      t.setAttribute("tabindex", "-1");
      t.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      t.focus({ preventScroll: true });
    } }, [el("span", { text: "Read the explanation" }), LM.icon("chevron-down", { size: 18 })]);
    const box = el("section", { class: "card start-here", "aria-labelledby": "start-here-title", "data-source": found.source }, [
      el("h2", { class: "start-title", id: "start-here-title" }, [el("span", { class: "callout-icon", "aria-hidden": "true" }, LM.icon("volume-2", { size: 20 })), "Start here"]),
      meta.summary ? el("p", { class: "start-lead", text: meta.summary }) : null,
      el("p", { class: "start-how needs-voice", text: "Listen, then say each sentence aloud. “Repeat” plays it, leaves you time to say it, and plays it again." }),
      el("p", { class: "start-novoice", text: "This browser has no " + LM.APP.language + " voice, so there is no audio here. Read each sentence aloud anyway." }),
      el("ol", { class: "start-list" }, found.items.map(function (p, i) { return sentenceItem(p, i, status); })),
      status,
      el("div", { class: "start-foot" }, [
        el("div", { class: "start-tools" }, [
          addButton(function () { return found.items; }, source),
          el("a", { class: "btn btn-secondary btn-small needs-voice", href: "#/review/listen?topic=" + encodeURIComponent(topic.id) }, LM.ui.withIcon("play", "Listen & repeat")),
          canRecord() ? recBtn : null
        ]),
        read
      ]),
      recBox
    ]);
    return box;
  }

  // =====================================================================
  // ADD TO MY CARDS
  // =====================================================================

  function addButton(getPairs, source) {
    return el("button", { type: "button", class: "btn btn-secondary btn-small add-phrases", onclick: function () {
      if (LM.words && LM.words.addPhrases) LM.words.addPhrases(getPairs(), source);
    } }, LM.ui.withIcon("layers", "Add these phrases to my cards"));
  }

  /** Pairs of a rendered two-column table with a target column: { es, en } cleaned like Start here. */
  function tablePairs(table) {
    const out = [];
    table.querySelectorAll("tbody tr").forEach(function (tr) {
      const t = tr.querySelector("td.md-target-cell");
      if (!t) return;
      const other = Array.prototype.find.call(tr.cells, function (c) { return c !== t; });
      const p = PL().pairOf({ es: LM.markdown.targetText(t), en: other ? other.textContent : "" });
      if (p) out.push(p);
    });
    return out;
  }

  function enhanceTables(article, source) {
    article.querySelectorAll("table.md-examples").forEach(function (table) {
      if (table.querySelectorAll("thead th").length !== 2) return;
      const frame = table.closest(".md-table") || table.closest(".md-table-wrap") || table;
      if (frame.nextElementSibling && frame.nextElementSibling.classList.contains("table-add")) return;
      const row = el("p", { class: "table-add" }, addButton(function () { return tablePairs(table); }, source));
      frame.parentNode.insertBefore(row, frame.nextSibling);
    });
  }

  // =====================================================================
  // DIALOGUES
  // =====================================================================

  function dialogueLines(quote) {
    const lines = Array.prototype.slice.call(quote.querySelectorAll(".md-line"));
    const texts = lines.map(function (l) { return LM.markdown.targetText(l); });
    const labelled = texts.filter(function (t) { return LM.speech.SPEAKER.test(t); }).length;
    return lines.length >= 2 && labelled >= 2 ? { nodes: lines, texts: texts } : null;
  }

  function enhanceDialogue(quote) {
    const d = dialogueLines(quote);
    if (!d || quote.classList.contains("is-dialogue")) return;
    quote.classList.add("is-dialogue");
    const old = quote.querySelector(":scope > .listen-btn"); // one control: Play replaces the quote's own listen button
    if (old) old.remove();
    quote.classList.remove("has-listen");
    const status = el("span", { class: "dlg-status", role: "status", "aria-live": "polite" });
    const play = el("button", { type: "button", class: "btn btn-primary btn-small dlg-play needs-voice", "aria-pressed": "false" });
    let me = null;
    function paint(on) {
      play.replaceChildren.apply(play, on ? LM.ui.withIcon("square", "Stop") : LM.ui.withIcon("play", "Play the dialogue"));
      play.setAttribute("aria-pressed", on ? "true" : "false");
      quote.classList.toggle("is-playing", on);
      if (!on) { d.nodes.forEach(function (n) { n.classList.remove("is-reading"); n.removeAttribute("aria-current"); }); status.textContent = ""; }
    }
    function mark(i) {
      d.nodes.forEach(function (n, k) {
        n.classList.toggle("is-reading", k === i);
        if (k === i) n.setAttribute("aria-current", "true"); else n.removeAttribute("aria-current");
      });
      status.textContent = "Line " + (i + 1) + " of " + d.nodes.length;
      const r = d.nodes[i].getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 20) d.nodes[i].scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
    }
    play.addEventListener("click", function () {
      if (me && active === me) { stopAll(); return; }
      stopAll();
      let done = false;
      me = { cancel: function () { if (done) return; done = true; if (LM.speech.speaking("dialogue")) LM.speech.stop(); paint(false); } };
      active = me;
      paint(true);
      const started = LM.speech.speakScript(d.texts, {
        owner: "dialogue", rate: rate, onLine: mark,
        onend: function () { if (done) return; done = true; if (active === me) active = null; paint(false); status.textContent = "End of the dialogue."; },
        onstop: function () { if (!done) { done = true; if (active === me) active = null; paint(false); } }
      });
      if (!started) { done = true; active = null; paint(false); }
    });
    paint(false);
    quote.parentNode.insertBefore(el("div", { class: "dlg-bar" }, [play, slowerToggle(), status]), quote);
  }

  function enhanceDialogues(article) {
    if (!LM.speech || !LM.speech.supported()) return;
    article.querySelectorAll("blockquote.md-quote").forEach(enhanceDialogue);
  }

  // =====================================================================
  // PAGE
  // =====================================================================

  function enhancePage(article, topic, md, meta) {
    stopAll();
    const source = { route: LM.syl.routeOf(topic.id), title: topic.level + " · " + (meta.title || topic.title) };
    enhanceTables(article, source);
    enhanceDialogues(article);
    const h1 = article.querySelector("h1");
    const intro = h1 ? h1.nextElementSibling : article.firstElementChild;
    const block = startHere(topic, md, meta, function () { return intro; });
    if (block) {
      if (intro) intro.classList.add("page-intro");
      if (h1) h1.parentNode.insertBefore(block, h1.nextSibling); else article.insertBefore(block, article.firstChild);
    }
    return block;
  }

  window.addEventListener("hashchange", stopAll);

  LM.phrases = { enhancePage: enhancePage, enhanceTables: enhanceTables, enhanceDialogues: enhanceDialogues, tablePairs: tablePairs,
    slow: slow, setSlow: setSlow, onSlowChange: onSlowChange, rate: rate, slowerToggle: slowerToggle, stopAll: stopAll };
})(window.LM);
