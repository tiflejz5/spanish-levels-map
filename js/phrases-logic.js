/*
 * phrases-logic.js — LM.phrasesLogic: pure logic of "phrases first" (stage 09). No DOM: tools/tests.js and
 * tools/validate-content.js require this file.
 *
 *   SOURCES                         category → page sections that supply "Start here" sentences, best first (spec 07 §1)
 *   MIN, MAX, WARN_BELOW            5–7 sentences on a page; fewer than 4 is a validator warning
 *   tableRows(md, heading, lang)    rows { es, en } (raw cells) of the "| <language> | … |" tables of one ## section
 *   cleanCell(text)                 Markdown and "(…)" notes removed, one space
 *   pairOf(row)                     { es, en } ready to show and speak: the first of "A / B" alternatives (the same one in English
 *                                   when both sides have as many), or null when there is no target text
 *   pick(list, min, max)            all when ≤ max, else max items spread evenly over the list (first and last included)
 *   fromPage(md, category, lang)    { items: [{ es, en }], source: heading } — the "Start here" sentences of a page
 *   keyOf(es)                       dedup key: LM.lang.normalizeSentence
 *   planAdd(pairs, existingKeys)    { add: [pairs not there yet, each once], skipped: number already there or repeated }
 *   pairOfCard(card)                { es, en } of a flashcard (typed, cloze, basic) or null
 *   repeatPause(ms)                 the learner's turn after a sentence: 1.5 × its spoken length, 1–15 s
 *   estimateMs(text, rate)          spoken length when the browser cannot tell (≈ 380 ms a word at rate 1)
 *   RATE_SLOW                       the "Slower" rate
 *   STEPS                           one sentence in Listen & repeat: Spanish → your turn → English → Spanish again → gap
 *
 * Language facts come from LM.lang and LM.APP (spec 09 rule 1): the target column is the one headed LM.APP.language.
 */
(function (root) {
  "use strict";
  const LM = root.LM = root.LM || {};

  const SOURCES = {
    verbs: ["Examples"],
    grammar: ["Examples"],
    cases: ["Examples"],
    functions: ["Key phrases"],
    vocabulary: ["Word partners", "Words"]
  };
  const MIN = 5, MAX = 7, WARN_BELOW = 4;
  const RATE_SLOW = 0.7;
  const STEPS = ["say", "turn", "meaning", "say-again", "gap"];

  function str(x) { return String(x == null ? "" : x); }
  function lang() { return LM.lang; }
  function language(l) { return str(l || (LM.APP && LM.APP.language) || "").toLowerCase(); }

  function splitRow(line) {
    let t = line.trim();
    if (t.charAt(0) === "|") t = t.slice(1);
    if (t.charAt(t.length - 1) === "|") t = t.slice(0, -1);
    return t.split("|").map(function (c) { return c.trim(); });
  }
  function bare(h) { return str(h).replace(/[*_`]/g, "").trim().toLowerCase(); }

  /** Lines of one "## heading" section (up to the next ## or #). */
  function sectionLines(md, heading) {
    const lines = str(md).replace(/\r\n/g, "\n").split("\n");
    const want = bare(heading);
    const out = [];
    let inside = false;
    for (let i = 0; i < lines.length; i++) {
      const h = /^(#{1,2})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
      if (h) { if (inside) break; inside = h[1] === "##" && bare(h[2]) === want; continue; }
      if (inside) out.push(lines[i]);
    }
    return out;
  }

  /** Rows { es, en } of the tables in a section whose header has a column named after the target language. */
  function tableRows(md, heading, lng) {
    const name = language(lng);
    const lines = sectionLines(md, heading);
    const rows = [];
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*\|/.test(lines[i]) || !/^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || "")) continue;
      const head = splitRow(lines[i]).map(bare);
      const t = head.indexOf(name);
      const g = head.findIndex(function (h, k) { return k !== t && h; });
      i += 2;
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        if (t === -1) continue;
        const cells = splitRow(lines[i]);
        rows.push({ es: cells[t] || "", en: g === -1 ? "" : cells[g] || "" });
      }
    }
    return rows;
  }

  /** Markdown emphasis, [[links]] and "(…)" notes removed; one space. */
  function cleanCell(text) {
    return str(text)
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/\s*\([^()]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** "A / B" → ["A", "B"]; notes in parentheses go first, so "(informal / formal)" never splits a cell. */
  function alternatives(text) { return cleanCell(text).split(/\s+\/\s+/).map(cleanCell).filter(Boolean); }

  function pairOf(row) {
    if (!row) return null;
    const es = alternatives(row.es), en = alternatives(row.en);
    if (!es.length || !/\p{L}/u.test(es[0])) return null;
    return { es: es[0], en: en.length === es.length ? en[0] : en.join(" / ") };
  }

  function words(s) { return lang() ? lang().countWords(s) : str(s).split(/\s+/).filter(Boolean).length; }
  function keyOf(es) { return lang() ? lang().normalizeSentence(es) : str(es).toLowerCase().trim(); }

  function pick(list, min, max) {
    list = list || [];
    max = max || MAX;
    if (list.length <= max) return list.slice();
    const out = [];
    for (let k = 0; k < max; k++) out.push(list[Math.round(k * (list.length - 1) / (max - 1))]);
    return out;
  }

  /**
   * "Start here" sentences: rows of the category's sections in order, cleaned and deduplicated. Phrases of two or more words
   * come first; single words only fill up to MIN. From the first section that has any rows; later sections only fill up to MIN.
   */
  function fromPage(md, category, lng) {
    const sources = SOURCES[category] || [];
    const seen = {};
    let items = [], source = "";
    for (let s = 0; s < sources.length && items.length < MIN; s++) {
      const pairs = tableRows(md, sources[s], lng).map(pairOf).filter(function (p) {
        if (!p) return false;
        const k = keyOf(p.es);
        if (!k || seen[k]) return false;
        seen[k] = true;
        return true;
      });
      if (!pairs.length) continue;
      const long = pairs.filter(function (p) { return words(p.es) >= 2; });
      const short = pairs.filter(function (p) { return words(p.es) < 2; });
      if (!items.length) {
        source = sources[s];
        items = pick(long.length >= MIN ? long : long.concat(short.slice(0, MIN - long.length)), MIN, MAX);
      } else {
        items = items.concat(long.concat(short).slice(0, MIN - items.length));
      }
    }
    return { items: items, source: source };
  }

  /** Pairs not in existingKeys (keys of keyOf), each once; skipped counts the rest. */
  function planAdd(pairs, existingKeys) {
    const have = {};
    (existingKeys || []).forEach(function (k) { have[k] = true; });
    const add = [];
    let skipped = 0;
    (pairs || []).forEach(function (p) {
      const k = p && keyOf(p.es);
      if (!k) return;
      if (have[k]) { skipped++; return; }
      have[k] = true;
      add.push(p);
    });
    return { add: add, skipped: skipped };
  }

  function isTarget(s) { return !!(lang() && lang().isTarget(s)); }

  /** { es, en } of a flashcard: typed (front EN → back target), cloze (gap filled; en, else the hint), basic (either side). */
  function pairOfCard(card) {
    if (!card) return null;
    let es = "", en = "";
    if (card.type === "cloze") {
      const t = str(card.text);
      es = t.replace(/\{\{([^{}]+)\}\}/g, function (_, inner) { return inner.split("|")[0]; });
      en = str(card.en || card.hint);
    } else if (card.type === "typed") {
      es = str(card.back || (card.accepted || [])[0]); en = str(card.front);
    } else {
      const f = str(card.front), b = str(card.back);
      if (isTarget(f) && !isTarget(b)) { es = f; en = b; } else { es = b; en = f; }
    }
    es = cleanCell(alternatives(es)[0] || ""); en = cleanCell(en);
    return es && /\p{L}/u.test(es) ? { es: es, en: en } : null;
  }

  function repeatPause(ms) {
    const v = Math.round(1.5 * (Number(ms) || 0));
    return Math.max(1000, Math.min(15000, v));
  }

  function estimateMs(text, rate) {
    return Math.round((words(text) * 380 + 300) / (rate || 1));
  }

  LM.phrasesLogic = {
    SOURCES: SOURCES, MIN: MIN, MAX: MAX, WARN_BELOW: WARN_BELOW, RATE_SLOW: RATE_SLOW, STEPS: STEPS,
    tableRows: tableRows, cleanCell: cleanCell, pairOf: pairOf, pick: pick, fromPage: fromPage,
    keyOf: keyOf, planAdd: planAdd, pairOfCard: pairOfCard, repeatPause: repeatPause, estimateMs: estimateMs
  };
})(typeof window !== "undefined" ? window : globalThis);
