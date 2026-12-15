/*
 * markdown.js — a small Markdown renderer (no libraries), enough
 * for the pages in content/:
 *   - YAML front matter (simple "key: value" pairs),
 *   - headings #…######, paragraphs (each line on a new line),
 *   - bullet and numbered lists (also nested by indentation),
 *   - GFM tables (| a | b | + a | --- | row),
 *   - quotes > (each line on its own — good for dialogues),
 *   - **bold**, *italics*, ***both***, `code`, a --- rule,
 *   - links [text](https://…) and internal [text](#/a1),
 *   - [[id]] links (resolved by LM.markdown.resolveWiki),
 *   - task lists "- [ ] …" as checkboxes (input.md-task).
 *
 * Target-language text gets lang = LM.APP.targetLang by three conventions (spec 05 §5): *italics*, every cell of a table
 * column headed with the language name (LM.APP.language), and quotes (a final English "(gloss)" stays outside the span).
 * Rows of such a table and quotes get a listen button (LM.speech, spec 06 E5) and data-listen for the S key.
 *
 * SECURITY: the output is built from DOM elements and text nodes.
 * Raw HTML from a .md file is NOT interpreted (it shows as text).
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const el = LM.utils.el;

  const RE_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
  const RE_LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const RE_QUOTE = /^\s*>\s?(.*)$/;
  const RE_TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
  const RE_HR = /^\s*([-*_])(\s*\1){2,}\s*$/;

  // =====================================================================
  // FRONTMATTER
  // =====================================================================

  /** Splits the front matter (--- … ---) from the text. Returns { meta, body }. */
  function parseFrontmatter(text) {
    text = String(text || "").replace(/\r\n/g, "\n");
    const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
    if (!m) return { meta: {}, body: text };
    const meta = {};
    m[1].split("\n").forEach(function (line) {
      const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
      if (!kv) return;
      let v = kv[2].trim();
      if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
      meta[kv[1]] = /^-?\d+$/.test(v) ? Number(v) : v;
    });
    return { meta: meta, body: text.slice(m[0].length) };
  }

  // =====================================================================
  // BLOCKS
  // =====================================================================

  function indentOf(line) {
    return line.match(/^\s*/)[0].replace(/\t/g, "    ").length;
  }

  function isTableStart(lines, i) {
    return lines[i].trim().charAt(0) === "|" && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]);
  }

  /** Whether a line starts a new block (it then ends a paragraph). */
  function startsBlock(lines, i) {
    const l = lines[i];
    return RE_HEADING.test(l) || RE_QUOTE.test(l) || RE_LIST.test(l) || RE_HR.test(l) || isTableStart(lines, i);
  }

  /** Turns lines of text into a list of blocks (a simple "AST"). */
  function parseBlocks(lines) {
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i++; continue; }

      if ((m = RE_HEADING.exec(line))) {
        blocks.push({ type: "heading", level: m[1].length, text: m[2] });
        i++;
      } else if (RE_HR.test(line)) {
        blocks.push({ type: "hr" });
        i++;
      } else if (isTableStart(lines, i)) {
        const t = parseTable(lines, i);
        blocks.push(t.block);
        i = t.next;
      } else if (RE_QUOTE.test(line)) {
        const q = [];
        while (i < lines.length && RE_QUOTE.test(lines[i])) {
          q.push(RE_QUOTE.exec(lines[i])[1]);
          i++;
        }
        blocks.push({ type: "quote", lines: q });
      } else if (RE_LIST.test(line)) {
        const l = parseList(lines, i);
        blocks.push(l.block);
        i = l.next;
      } else {
        // Paragraph: consecutive non-empty lines, up to an empty line or a new block
        const p = [line.trim()];
        i++;
        while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
          p.push(lines[i].trim());
          i++;
        }
        blocks.push({ type: "paragraph", lines: p });
      }
    }
    return blocks;
  }

  function splitRow(line) {
    let s = line.trim();
    if (s.charAt(0) === "|") s = s.slice(1);
    if (s.slice(-1) === "|") s = s.slice(0, -1);
    return s.split("|").map(function (c) { return c.trim(); });
  }

  function parseTable(lines, start) {
    const header = splitRow(lines[start]);
    const align = splitRow(lines[start + 1]).map(function (c) {
      const l = c.charAt(0) === ":", r = c.slice(-1) === ":";
      return l && r ? "center" : r ? "right" : l ? "left" : null;
    });
    const rows = [];
    let i = start + 2;
    while (i < lines.length && lines[i].trim().charAt(0) === "|") {
      const cells = splitRow(lines[i]);
      // Pad the number of cells to the header
      while (cells.length < header.length) cells.push("");
      rows.push(cells.slice(0, header.length));
      i++;
    }
    return { block: { type: "table", header: header, align: align, rows: rows }, next: i };
  }

  function parseList(lines, start) {
    const first = RE_LIST.exec(lines[start]);
    const base = indentOf(first[1]);
    const ordered = /\d/.test(first[2]);
    const block = { type: "list", ordered: ordered, start: ordered ? parseInt(first[2], 10) : 1, items: [] };
    const sameKind = function (m) { return m && indentOf(m[1]) === base && /\d/.test(m[2]) === ordered; };

    let i = start;
    while (i < lines.length) {
      let m = RE_LIST.exec(lines[i]);
      if (!lines[i].trim()) {
        // An empty line between items of the same list — the list goes on
        let k = i + 1;
        while (k < lines.length && !lines[k].trim()) k++;
        if (k < lines.length && sameKind(RE_LIST.exec(lines[k]))) { i = k; continue; }
        break;
      }
      if (!sameKind(m)) break;

      // Task list: "- [ ] text" / "- [x] text" → checkbox
      const task = /^\[([ xX])\]\s+(.*)$/.exec(m[3]);
      const item = { lines: [task ? task[2] : m[3]], children: [], task: task ? { checked: task[1] !== " " } : null };
      const sub = [];
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          let k = i + 1;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k < lines.length && indentOf(lines[k]) > base && !sameKind(RE_LIST.exec(lines[k]))) {
            sub.push("");
            i++;
            continue;
          }
          break;
        }
        if (indentOf(l) > base) { sub.push(l); i++; continue; }      // indented: content of the item
        if (!startsBlock(lines, i)) { item.lines.push(l.trim()); i++; continue; } // continuation of the line
        break;
      }
      if (sub.length) {
        const cut = Math.min.apply(null, sub.filter(function (s) { return s.trim(); }).map(indentOf));
        item.children = parseBlocks(sub.map(function (s) { return s.slice(Math.min(cut, indentOf(s))); }));
      }
      block.items.push(item);
    }
    return { block: block, next: i };
  }

  // =====================================================================
  // INLINE FORMATTING (**bold**, *italics*, `code`)
  // =====================================================================

  const SPACE = /\s/;

  /** Text → DOM fragment. */
  function inline(text) {
    const frag = document.createDocumentFragment();
    String(text).split(/(`[^`]+`)/).forEach(function (part) {
      if (/^`[^`]+`$/.test(part)) frag.appendChild(el("code", { text: part.slice(1, -1) }));
      else if (part) appendWikiLinks(frag, part);
    });
    return frag;
  }

  /**
   * [[id]] links — replaced through LM.markdown.resolveWiki(id),
   * which returns { href, text, level?, soon? } or null (unknown id → plain text
   * + a console warning). href null (soon: true) → a chip that is not a link
   * (the topic exists in the syllabus, its page does not yet).
   * Without that function [[id]] stays as it is.
   */
  function appendWikiLinks(parent, text) {
    const resolver = LM.markdown.resolveWiki;
    if (typeof resolver !== "function" || text.indexOf("[[") === -1) { appendLinks(parent, text); return; }
    text.split(/(\[\[[^\]\s]+\]\])/).forEach(function (part) {
      const m = /^\[\[([^\]\s]+)\]\]$/.exec(part);
      if (!m) { if (part) appendLinks(parent, part); return; }
      const target = resolver(m[1]);
      if (target) {
        // [[id]] link as a small chip in the level colour of the target page
        const cls = "wiki-chip" + (target.level ? " lvl-" + target.level : "");
        const inner = [
          LM.icon ? LM.icon("notebook-text", { size: 14 }) : null,
          target.level ? el("span", { class: "wiki-chip-level", text: target.level }) : null,
          el("span", { class: "wiki-chip-text", text: target.text })
        ];
        if (target.href) parent.appendChild(el("a", { href: target.href, class: "wiki-link " + cls }, inner));
        else parent.appendChild(el("span", { class: cls + " is-soon" }, inner.concat(el("span", { class: "wiki-chip-soon", text: "coming soon" }))));
      } else {
        console.warn("Unknown link [[" + m[1] + "]] — shown as plain text.");
        parent.appendChild(document.createTextNode(m[1]));
      }
    });
  }

  // Links [text](address) — safe addresses only; anything else stays plain text
  const RE_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  const SAFE_HREF = /^(https?:\/\/|mailto:|#\/)/i;

  function appendLinks(parent, text) {
    let last = 0;
    let m;
    RE_LINK.lastIndex = 0;
    while ((m = RE_LINK.exec(text))) {
      if (!SAFE_HREF.test(m[2])) continue;
      if (m.index > last) appendEmphasis(parent, text.slice(last, m.index));
      const external = /^(https?:|mailto:)/i.test(m[2]);
      const a = el("a", {
        href: m[2],
        target: external ? "_blank" : null,
        rel: external ? "noopener noreferrer" : null
      });
      appendEmphasis(a, m[1]);
      parent.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < text.length) appendEmphasis(parent, text.slice(last));
  }

  /**
   * Asterisks: a simplified "delimiter runs" algorithm from CommonMark.
   * Handles e.g. *She work**s** in a bank.* and ***THIR**ty*.
   * Underscores (_) are deliberately NOT formatting — in exercises "___" is a gap.
   */
  function appendEmphasis(parent, text) {
    const nodes = [];
    let buf = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === "\\" && i + 1 < text.length && /[\\*`|#>_-]/.test(text[i + 1])) {
        buf += text[i + 1];
        i += 2;
        continue;
      }
      if (ch === "*") {
        let j = i;
        while (j < text.length && text[j] === "*") j++;
        const before = i > 0 ? text[i - 1] : " ";
        const after = j < text.length ? text[j] : " ";
        // More lenient than CommonMark: asterisks next to punctuation can also
        // open/close, e.g. I**'ve been** or brother**, who…,**
        // (strictly by the spec they would show as plain asterisks).
        const left = !SPACE.test(after);
        const right = !SPACE.test(before);
        if (buf) { nodes.push({ t: "text", v: buf }); buf = ""; }
        nodes.push({ t: "delim", n: j - i, orig: j - i, open: left, close: right });
        i = j;
        continue;
      }
      buf += ch;
      i++;
    }
    if (buf) nodes.push({ t: "text", v: buf });

    processEmphasis(nodes);
    nodes.forEach(function (nd) { parent.appendChild(toDom(nd)); });
  }

  function processEmphasis(nodes) {
    let c = 0;
    while (c < nodes.length) {
      const closer = nodes[c];
      if (closer.t !== "delim" || !closer.close || closer.n === 0) { c++; continue; }

      // Look for the nearest matching opener
      let found = -1;
      for (let o = c - 1; o >= 0; o--) {
        const op = nodes[o];
        if (op.t !== "delim" || !op.open) continue;
        // The "multiple of 3" rule from CommonMark
        if ((op.close || closer.open) && (op.orig + closer.orig) % 3 === 0 &&
            !(op.orig % 3 === 0 && closer.orig % 3 === 0)) continue;
        found = o;
        break;
      }
      if (found === -1) { c++; continue; }

      const opener = nodes[found];
      const use = opener.n >= 2 && closer.n >= 2 ? 2 : 1;
      // Unused asterisks in the middle become plain text
      const inner = nodes.slice(found + 1, c).map(function (nd) {
        return nd.t === "delim" ? { t: "text", v: "*".repeat(nd.n) } : nd;
      });
      nodes.splice(found + 1, c - found - 1, { t: use === 2 ? "strong" : "em", children: inner });
      c = found + 2;
      opener.n -= use;
      closer.n -= use;
      if (opener.n === 0) { nodes.splice(found, 1); c--; }
      if (closer.n === 0) nodes.splice(c, 1);
    }
    for (let k = 0; k < nodes.length; k++) {
      if (nodes[k].t === "delim") nodes[k] = { t: "text", v: "*".repeat(nodes[k].n) };
    }
  }

  function toDom(nd) {
    if (nd.t === "text") return document.createTextNode(nd.v);
    // Convention 1 (spec 05 §5): *italics* = target-language text; English emphasis uses **bold**
    const node = el(nd.t, nd.t === "em" ? { lang: target() } : null);
    nd.children.forEach(function (ch) { node.appendChild(toDom(ch)); });
    return node;
  }

  /** Several lines → a fragment with <br> between them. */
  function inlineLines(lines) {
    const frag = document.createDocumentFragment();
    lines.forEach(function (line, i) {
      if (i > 0) frag.appendChild(el("br"));
      frag.appendChild(inline(line));
    });
    return frag;
  }

  // =====================================================================
  // TARGET-LANGUAGE MARKUP (spec 05 §5) AND LISTEN BUTTONS (spec 06 E5)
  // =====================================================================

  function target() { return LM.APP.targetLang; }

  /**
   * An English gloss in parentheses at the end of a line: "<text> (gloss)" → { main: "<text>", gloss: "(gloss)" }.
   * A line that is only a parenthesis keeps it as the main text.
   */
  function splitGloss(line) {
    const m = /^(.*\S)\s*(\([^()]*\))\s*$/.exec(String(line));
    return m ? { main: m[1], gloss: m[2] } : { main: String(line), gloss: "" };
  }

  /** Target-language text with its gloss outside the lang span: [span[lang] main, " ", span.md-gloss]. */
  function targetLine(line) {
    const g = splitGloss(line);
    const span = el("span", { class: "md-target", lang: target() }, inline(g.main));
    return g.gloss ? [span, " ", el("span", { class: "md-gloss", text: g.gloss })] : [span];
  }

  /** A column whose header is the name of the target language (convention 2). */
  function isTargetHeader(h) {
    return String(h).replace(/[*_`]/g, "").trim().toLowerCase() === String(LM.APP.language).toLowerCase();
  }

  /**
   * A listen button for text in the target language; hidden by CSS when there is no voice (html[data-voice="none"]).
   * The host (a table row, a quote) carries data-listen, so S reads it when the focus is inside (js/shortcuts.js).
   */
  function listenButton(host, getText, label) {
    if (!LM.speech || !LM.speech.supported()) return null;
    return el("button", {
      type: "button", class: "btn btn-link listen-btn", "aria-label": label, "data-tooltip": "Listen",
      onclick: function () {
        const text = getText();
        if (/\n/.test(text)) LM.speech.speakScript(text, { force: true });
        else LM.speech.speak(text);
      },
      onfocus: function () { host.setAttribute("data-listen", getText()); }
    }, LM.icon ? LM.icon("volume-2", { size: 18 }) : "Listen");
  }

  /** Text for speech: the target-language spans of a node (never the glosses or other English). */
  function targetText(node, sep) {
    return Array.prototype.map.call(node.querySelectorAll(".md-target"), function (s) { return s.textContent.trim(); })
      .filter(Boolean).join(sep || " ");
  }

  // =====================================================================
  // DRAWING BLOCKS
  // =====================================================================

  function renderBlock(b) {
    switch (b.type) {
      case "heading":
        return el("h" + b.level, null, inline(b.text));
      case "paragraph":
        return el("p", null, inlineLines(b.lines));
      case "quote": {
        // Convention 3: a quote is target-language text or dialogue, one line per line; a final "(gloss)" stays English
        // Each line in its own .md-line span (a dialogue highlights the line being read, js/phrases.js)
        const p = el("p");
        b.lines.forEach(function (line, i) {
          if (i > 0) p.appendChild(el("br"));
          const span = el("span", { class: "md-line" });
          targetLine(line).forEach(function (n) { span.appendChild(typeof n === "string" ? document.createTextNode(n) : n); });
          p.appendChild(span);
        });
        const quote = el("blockquote", { class: "md-quote" }, p);
        const btn = listenButton(quote, function () { return targetText(quote, "\n"); }, "Listen to the quote");
        if (btn) { quote.classList.add("has-listen"); quote.appendChild(btn); }
        quote.setAttribute("data-listen", targetText(quote, "\n"));
        return quote;
      }
      case "hr":
        return el("hr");
      case "list": {
        const isTasks = b.items.some(function (item) { return item.task; });
        const list = el(b.ordered ? "ol" : "ul", {
          start: b.ordered && b.start !== 1 ? b.start : null,
          class: isTasks ? "task-list" : null
        });
        b.items.forEach(function (item) {
          // Task list item: a checkbox with a label (the page that uses it saves the state)
          const li = item.task
            ? el("li", { class: "task-item" }, el("label", null, [
                el("input", { type: "checkbox", class: "md-task", checked: item.task.checked }),
                el("span", null, inline(item.lines.join(" ")))
              ]))
            : el("li", null, inline(item.lines.join(" ")));
          item.children.forEach(function (child) { li.appendChild(renderBlock(child)); });
          list.appendChild(li);
        });
        return list;
      }
      case "table": {
        const cellAttrs = function (i) { return b.align[i] ? { style: "text-align:" + b.align[i] } : null; };
        // Convention 2: every cell of a column headed with the language name is target-language text, with a listen button
        const tcol = b.header.findIndex(isTargetHeader);
        return el("div", { class: "md-table-wrap" }, el("table", { class: tcol !== -1 ? "md-examples" : null }, [
          el("thead", null, el("tr", null, b.header.map(function (h, i) {
            return el("th", cellAttrs(i), inline(h));
          }))),
          el("tbody", null, b.rows.map(function (row) {
            const tr = el("tr");
            row.forEach(function (c, i) {
              if (i !== tcol || !String(c).trim()) { tr.appendChild(el("td", cellAttrs(i), inline(c))); return; }
              const td = el("td", Object.assign({ class: "md-target-cell" }, cellAttrs(i)), targetLine(c));
              const btn = listenButton(tr, function () { return targetText(td); }, "Listen: " + splitGloss(c).main.replace(/[*_`]/g, ""));
              if (btn) td.appendChild(btn);
              tr.appendChild(td);
            });
            tr.setAttribute("data-listen", (function () { const t = tr.querySelector(".md-target"); return t ? t.textContent.trim() : ""; })());
            return tr;
          }))
        ]));
      }
    }
    return document.createTextNode("");
  }

  /**
   * Draws a document. Blocks are grouped into <section> elements by ## headings.
   * opts.hiddenSections: section names that are hidden
   * behind a "Show answers" button (e.g. ["Answers"]).
   */
  function render(blocks, opts) {
    opts = opts || {};
    const hidden = (opts.hiddenSections || []).map(function (s) { return s.toLowerCase(); });
    const root = document.createDocumentFragment();
    let target = root;

    blocks.forEach(function (b) {
      if (b.type === "heading" && b.level <= 2) {
        if (b.level === 1) { root.appendChild(renderBlock(b)); target = root; return; }
        const section = el("section", { class: "md-section" }, renderBlock(b));
        root.appendChild(section);
        target = section;
        if (hidden.indexOf(b.text.trim().toLowerCase()) !== -1) {
          // Answers section: content hidden behind a button
          const box = el("div", { class: "md-answers", hidden: true });
          const btn = el("button", {
            type: "button",
            class: "btn btn-secondary btn-small md-answers-toggle",
            "aria-expanded": "false",
            onclick: function () {
              const show = box.hidden;
              box.hidden = !show;
              btn.textContent = show ? "Hide answers" : "Show answers";
              btn.setAttribute("aria-expanded", show ? "true" : "false");
            }
          }, "Show answers");
          section.classList.add("is-answers");
          section.appendChild(btn);
          section.appendChild(box);
          target = box;
        }
        return;
      }
      target.appendChild(renderBlock(b));
    });
    return root;
  }

  /** Full processing of a .md file: { meta, blocks }. */
  function parse(text) {
    const fm = parseFrontmatter(text);
    return { meta: fm.meta, blocks: parseBlocks(fm.body.split("\n")) };
  }

  LM.markdown = {
    parse: parse,
    parseFrontmatter: parseFrontmatter,
    render: render,
    inline: inline,
    listenButton: listenButton, // also used by flashcards and the mistake log (spec 06 E5)
    targetText: targetText,     // the target-language text of a node (js/phrases.js)
    isTargetHeader: isTargetHeader
  };
})(window.LM);
