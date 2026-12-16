/*
 * e2e.js — browser smoke tests: routes, level status, trail from the syllabus, generic exams (stage 1B), the language layer
 * (stage 3), every exercise item type with the Spanish content sets and the paradigm view (stage 4), the learning loop
 * (stage 5: first run → placement → trail stop → quiz; set → mistake log → review session; export → reset → import; a
 * foreign backup refused; E12 report links) with the owner's other app's data (elm_* keys) in the same origin.
 *
 *   node tools/e2e.js            (or: npm run e2e; E2E_ONLY=<regex> runs only the tests whose name matches)
 *
 * Needs the playwright-core package (e.g. `npm i --no-save playwright-core`, or NODE_PATH pointing at a copy) and a
 * Chromium / Chrome / Edge browser (CHROME_PATH may name it). Without either the script says so and exits with 0.
 * A dependency-free static server starts by itself.
 *
 * The exam cases serve the fixture exam tools/fixtures/exam-demo/ in place of the empty registry (spec 06 E8):
 * its data files are generated in memory by tools/build/exams.js and answered through request interception.
 */
"use strict";

const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");

// Content and language facts of the tests: tools/fixtures/lang/e2e.json and js/config.js (spec 09 rule 3)
const FX = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "fixtures", "lang", "e2e.json"), "utf8"));
global.window = global.window || global;
require(path.join(ROOT, "js", "config.js"));
const APP = global.LM.APP;
const TARGET = APP.targetLang;
/** "#/a1/<rest>" from "a1-<rest>": the level, then the rest of the topic id. */
function topicRoute(id) { return "#/" + id.slice(0, 2) + "/" + id.slice(3); }
const TOPIC_ROUTE = topicRoute(FX.topic), NOPAGE_ROUTE = topicRoute(FX.topicWithoutPage);

function findBrowser() {
  const env = process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const home = os.homedir();
  const cands = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ];
  const pw = path.join(home, "AppData", "Local", "ms-playwright");
  if (fs.existsSync(pw)) {
    fs.readdirSync(pw).filter(function (d) { return /^chromium-\d+$/.test(d); }).sort().reverse().forEach(function (d) {
      cands.unshift(path.join(pw, d, "chrome-win64", "chrome.exe"), path.join(pw, d, "chrome-linux", "chrome"));
    });
  }
  return cands.find(function (p) { return fs.existsSync(p); }) || null;
}

let pw = null;
try { pw = require("playwright-core"); } catch (e) { try { pw = require("playwright"); } catch (e2) { pw = null; } }
const exe = findBrowser();
if (!pw || !exe) {
  console.log("E2E: skipped (" + (!pw ? "no playwright-core package" : "no browser, set CHROME_PATH") + ").");
  process.exit(0);
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".md": "text/markdown" };
const server = http.createServer(function (req, res) {
  const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html";
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

let passed = 0;
const failures = [];
const ONLY = process.env.E2E_ONLY ? new RegExp(process.env.E2E_ONLY, "i") : null; // run only the tests whose name matches
async function test(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { failures.push(name); console.log("  FAIL " + name + "\n       " + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

const PROFILE_KEY = "slm.profiles";
/** Data of the owner's English app on the same origin (GitHub Pages): it must stay untouched and be ignored. */
const ELM_DATA = {
  elm_profiles_v1: JSON.stringify({ version: 1, activeId: "p1", profiles: [{ id: "p1", name: "English profile", progress: { "a1-czasy-present-simple": true } }] }),
  "elm.p1.fiszki": JSON.stringify({ version: 1, cards: { x: { due: "2026-01-01" } }, userCards: [] }),
  elm_journal_v1: JSON.stringify({ version: 1, profiles: { p1: { entries: [{ id: "j1", context: "She ___ in a bank", correct: "works" }] } } }),
  elm_activity_v1: JSON.stringify({ version: 1, profiles: { p1: { days: ["2026-11-20"] } } }),
  elm_theme_v1: "dark"
};
const PROFILE = { version: 1, activeId: "p_e2e", profiles: [{ id: "p_e2e", name: "Test Claude", progress: {} }] };

/** The fixture exam as in-memory data files (same code as the build). */
function examFixture() {
  const EX = require(path.join(ROOT, "tools", "build", "exams.js"));
  const EXI = require(path.join(ROOT, "tools", "build", "exercises.js"));
  const r = EX.collect(path.join(ROOT, "tools", "fixtures", "exam-demo"));
  if (r.errors.length) throw new Error("fixture: " + r.errors.join("; "));
  const files = EX.files(r);
  const extra = r.examSets.map(function (x) { return "LM.SETS_INDEX.sets[" + JSON.stringify(x.meta.id) + "] = " + JSON.stringify(EXI.examSetMeta(x)) + ";"; }).join("\n");
  files["data/sets-index.js"] = fs.readFileSync(path.join(ROOT, "data", "sets-index.js"), "utf8") + "\n" + extra + "\n";
  return files;
}

// The fixture track of stage 14 (tools/fixtures/track-demo/build.js): data files served in place of the real ones
function trackFixture() { return require(path.join(ROOT, "tools", "fixtures", "track-demo", "build.js"))(); }

async function main() {
  await new Promise(function (r) { server.listen(0, "127.0.0.1", r); });
  const URL = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await pw.chromium.launch({ executablePath: exe, headless: true });
  const syllabus = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "syllabus.json"), "utf8"));
  const status = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "levels.json"), "utf8")).levels;
  const a1 = syllabus.levels[0];
  const a1Topics = [].concat.apply([], a1.units.map(function (u) { return u.topics; }));

  async function session(w, h, withProfile, opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: { width: w || 1280, height: h || 800 }, reducedMotion: opts.reducedMotion || "no-preference" });
    await ctx.addInitScript(function (args) {
      if (localStorage.getItem("e2e_seeded")) return;
      localStorage.setItem("e2e_seeded", "1");
      if (args.profile) localStorage.setItem(args.key, JSON.stringify(args.profile));
      Object.keys(args.extra).forEach(function (k) { localStorage.setItem(k, args.extra[k]); });
    }, { key: PROFILE_KEY, profile: withProfile ? PROFILE : null, extra: opts.elm ? ELM_DATA : {} });
    if (opts.track) {
      const tfiles = trackFixture();
      await ctx.route("**/data/**", function (route) {
        const rel = new globalThis.URL(route.request().url()).pathname.replace(/^\/+/, "");
        if (tfiles[rel]) return route.fulfill({ status: 200, contentType: "text/javascript", body: tfiles[rel] });
        return route.fallback();
      });
    }
    if (opts.exams) {
      const files = examFixture();
      await ctx.route("**/data/**", function (route) {
        const rel = new globalThis.URL(route.request().url()).pathname.replace(/^\/+/, "");
        if (files[rel]) return route.fulfill({ status: 200, contentType: "text/javascript", body: files[rel] });
        return route.continue();
      });
    }
    const page = await ctx.newPage();
    page.errs = [];
    page.on("pageerror", function (e) { page.errs.push(e.message); });
    return { ctx: ctx, page: page };
  }
  async function visit(page, hash, wait) { await page.goto(URL + hash); await page.reload(); await page.waitForTimeout(wait || 900); }
  const viewText = function (page) { return page.innerText("#view").then(function (t) { return t.replace(/\s+/g, " ").trim(); }); };
  const progressOf = function (page) { return page.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)).profiles[0].progress; }, PROFILE_KEY); };

  console.log("\nRoutes (spec 02 §6)");
  await test("every route of spec 02 §6 renders something, without JS errors", async function () {
    const s = await session(1280, 800, true);
    const routes = ["#/", "#/today", "#/today/session", "#/trail", "#/a1", "#/a2", "#/c2", TOPIC_ROUTE, NOPAGE_ROUTE, "#/a1/test", "#/a1/cheatsheet",
      "#/placement", "#/review", "#/review/decks", "#/review/mistakes", "#/review/words", "#/review/session", "#/practice",
      "#/practice/set/" + FX.sets[0], "#/practice/session", "#/practice/weak", "#/lab", "#/writing", "#/writing/phrases", "#/stats", "#/stats/can-do", "#/notes"];
    for (const r of routes) {
      await visit(s.page, r, 700);
      const t = await viewText(s.page);
      ok(t.length > 30, r + ": empty view");
      ok(!/Page not found/.test(t), r + ": Page not found");
    }
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("unknown and legacy routes show Page not found with a link home; no redirects", async function () {
    const s = await session();
    for (const r of ["#/nope", "#/a1/no-such-topic", "#/dzis", "#/szlak", "#/powtorki", "#/cwiczenia", "#/a1/sciaga", "#/certyfikat-c1", "#/exams/exam-demo", "#/fiszki"]) {
      await visit(s.page, r, 600);
      ok(/Page not found/.test(await viewText(s.page)), r + ": no Page not found");
      ok(await s.page.evaluate(function () { return location.hash; }) === r, r + ": redirected");
      ok(await s.page.locator('#view a[href="#/"]').count() === 1, r + ": no link home");
    }
    await s.ctx.close();
  });
  await test("public pages without a profile are not empty and show no welcome card", async function () {
    const s = await session();
    for (const r of ["#/", "#/a1", "#/a2", TOPIC_ROUTE, NOPAGE_ROUTE, "#/practice", "#/lab", "#/writing"]) {
      await visit(s.page, r, 600);
      const t = await viewText(s.page);
      ok(t.length > 40, r + ": empty");
      ok(!/This page needs a profile/.test(t), r + ": welcome card on a public page");
    }
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  console.log("\nChecklist = topics (E2), level status (E1)");
  await test("A1: topics grouped by syllabus category, ticking writes progress[<topic id>]", async function () {
    const s = await session(1280, 900, true);
    await visit(s.page, "#/a1");
    const groups = await s.page.locator(".ess-group-title").allInnerTexts();
    const first = [];
    a1Topics.forEach(function (t) { const n = syllabus.categories[t.category]; if (first.indexOf(n) === -1) first.push(n); });
    ok(JSON.stringify(groups.map(function (g) { return g.trim(); })) === JSON.stringify(first), "groups: " + groups.join(" | "));
    ok(await s.page.locator(".ess-item input[type=checkbox]").count() === a1Topics.length, "checkbox count");
    await s.page.locator('li[data-topic="' + FX.topic + '"] input').check({ force: true });
    await s.page.waitForTimeout(200);
    ok((await progressOf(s.page))[FX.topic] === true, "progress not saved under the topic id");
    ok(/1 of 26 known/.test(await viewText(s.page)), "level progress text");
    await s.ctx.close();
  });
  await test("soon level: planned topics without links or checkboxes, no final test or cheat sheet, sidebar says soon", async function () {
    const soon = syllabus.levels.find(function (l) { return status[l.id] !== "available"; });
    if (!soon) return;
    const s = await session(1280, 900, true);
    await visit(s.page, "#/" + soon.id.toLowerCase());
    const t = await viewText(s.page);
    ok(t.indexOf(soon.id + " is on its way. The topics below are what it will cover.") !== -1, "no soon text");
    ok(await s.page.locator("#view input[type=checkbox]").count() === 0, "checkboxes on a soon level");
    ok(await s.page.locator("#view .ess-list a").count() === 0, "links on a soon level");
    ok(await s.page.locator(".lf-level-card").count() === 0, "final-test or cheat-sheet card");
    const sb = await s.page.locator("#level-list .sb-item.is-level.lvl-" + soon.id + " .sb-label-sub").textContent();
    ok(/soon/.test(sb), "sidebar label: " + sb);
    // Focus mode (stage 9, on by default): the "soon" level sits under "More", labelled "soon" there too
    ok(/soon/.test(await s.page.locator("#sb-more-list .sb-item.lvl-" + soon.id + " .sb-label-sub").textContent()), "no soon level under More");
    await visit(s.page, "#/" + soon.id.toLowerCase() + "/test");
    ok(/comes with it/.test(await viewText(s.page)), "final test of a soon level");
    await s.ctx.close();
  });
  await test("a topic without a page: This topic is being written", async function () {
    const s = await session();
    await visit(s.page, NOPAGE_ROUTE);
    ok(/This topic is being written/.test(await viewText(s.page)), "no being-written page");
    await s.ctx.close();
  });

  console.log("\nTrail generated from the syllabus (E9)");
  await test("trail: one stop per topic and a checkpoint per unit; soon lands dimmed with Coming soon", async function () {
    const s = await session(1280, 900, true);
    await visit(s.page, "#/trail", 1500);
    const lessons = a1Topics.length, checkpoints = a1.units.length;
    ok(await s.page.locator(".sz-level.lvl-A1 .sz-node").count() === lessons + checkpoints, "A1 nodes");
    ok(await s.page.locator(".sz-level.lvl-A1 .sz-node.is-review").count() === checkpoints, "checkpoints");
    const soonCount = syllabus.levels.filter(function (l) { return status[l.id] !== "available"; }).length;
    ok(await s.page.locator(".sz-level.is-soon").count() === soonCount, "soon lands");
    ok(await s.page.locator(".sz-level.is-soon .chip.is-soon").count() === soonCount, "Coming soon labels");
    ok((await s.page.locator(".sz-node.is-current").getAttribute("data-stop")) === a1Topics[0].id, "current stop is the first topic");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("stop sheet: topic as the checklist item; quiz ≥ 3/4 passes the stop but never ticks the topic", async function () {
    const s = await session(1280, 900, true);
    await visit(s.page, "#/trail", 1500);
    await s.page.click('.sz-node[data-stop="' + FX.topic + '"] button');
    await s.page.waitForSelector("dialog[open]");
    ok(new RegExp(FX.topic.split("-").pop()).test(await s.page.innerText("dialog[open] .sz-items")), "topic not listed in the sheet");
    await s.page.click("dialog[open] button:has-text('Quiz')");
    for (let i = 0; i < 4; i++) {
      await s.page.waitForSelector(".ex-option");
      const idx = await s.page.evaluate(function () {
        const it = LM.exercises.currentItem();
        const opts = [].slice.call(document.querySelectorAll(".ex-option .ex-option-text")).map(function (b) { return b.innerText.trim(); });
        return opts.indexOf(it.options[it.correct].trim());
      });
      await s.page.locator(".ex-option").nth(idx).click();
      await s.page.click(".ex-check");
      await s.page.click(".ex-next");
      await s.page.waitForTimeout(200);
    }
    await s.page.waitForSelector(".sz-result");
    ok(!(await progressOf(s.page))[FX.topic], "the quiz ticked the topic");
    const st = await s.page.evaluate(function () { return JSON.parse(localStorage.getItem("slm.trail.p_e2e")); });
    ok(st.version === 1 && st.stops[FX.topic] && st.stops[FX.topic].best === 4, "stored in slm.trail.<id>");
    await s.ctx.close();
  });

  console.log("\nExams: generic module (E8)");
  await test("empty registry: the sidebar group Exams is hidden", async function () {
    const s = await session(1280, 800, true);
    await visit(s.page, "#/a1");
    ok(await s.page.locator("#exams-nav").isHidden(), "exams nav visible");
    ok(await s.page.locator("#exams-nav .exam-chip").count() === 0, "exam tiles with an empty registry");
    await s.ctx.close();
  });
  await test("fixture exam: sidebar group, overview, page, practice list, set in the engine, writing trainer, soon exam", async function () {
    const s = await session(1280, 900, true, { exams: true });
    await visit(s.page, "#/exams/exam-demo", 1200);
    ok(await s.page.locator("#exams-nav").isVisible(), "exams nav hidden");
    ok(await s.page.locator('#exams-nav a[href="#/exams/exam-demo"]').count() >= 1, "no sidebar tile");
    ok(/This page belongs to a test fixture/.test(await viewText(s.page)), "overview page");
    await visit(s.page, "#/exams/exam-demo/format", 1000);
    ok(/Choose the right word/.test(await viewText(s.page)), "format page");
    await visit(s.page, "#/exams/exam-demo/practice", 1200);
    ok(/Demo set 1/.test(await viewText(s.page)), "set card in the practice list");
    await visit(s.page, "#/practice/set/exam-demo-set-1", 1200);
    ok(/Demo set 1/.test(await viewText(s.page)), "set in the engine");
    await visit(s.page, "#/exams/exam-demo/writing", 1200);
    ok(/An email to a friend/.test(await viewText(s.page)), "writing trainer list");
    await visit(s.page, "#/exams/exam-demo/writing/email-1", 1200);
    ok(await s.page.locator("textarea").count() >= 1, "writing trainer editor");
    await visit(s.page, "#/exams/exam-later", 1000);
    ok(/Later exam/.test(await viewText(s.page)), "soon exam page");
    await visit(s.page, "#/exams/exam-later/x", 600);
    ok(/Page not found/.test(await viewText(s.page)), "sub-page of a soon exam");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  console.log("\nLanguage layer (spec 05, spec 06 E3–E5; data from tools/fixtures/lang/)");
  const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "fixtures", "lang", "exercises.json"), "utf8"));
  const bankItem = function (id) { for (const s of BANK.sets) for (const it of s.items) if (it.id === id) return Object.assign({ topic: a1Topics[0].id, level: "A1" }, it); return null; };
  /** Voices for a test: a target-language voice, or only a voice of the UI language (the real browser may have none at all). */
  async function withVoices(ctx, target) {
    await ctx.addInitScript(function (on) {
      // built on first use, when LM.APP (js/config.js) is loaded: a voice of the first configured locale, and an English one
      speechSynthesis.getVoices = function () {
        const v = [{ lang: LM.APP.uiLang, name: "ui", localService: true, voiceURI: "ui" }];
        if (on) v.unshift({ lang: LM.APP.speech.voices[0], name: "target", localService: true, voiceURI: "t" });
        return v;
      };
      speechSynthesis.speak = function () {};
    }, !!target);
  }
  async function startItem(page, it) {
    await page.evaluate(function (x) { LM.exercises.startCustom({ items: [x], mode: "learn", autostart: true, title: "E2E" }); }, it);
    await page.waitForTimeout(500);
  }
  await test("character bar: inserts at the cursor and keeps the focus; Alt + letter gives the marked form", async function () {
    const s = await session(1280, 800, true);
    await visit(s.page, "#/practice", 600);
    const it = bankItem("fx-ser-estar-1-02");
    await startItem(s.page, it);
    const plan = await s.page.evaluate(function (word) {
      const i = Array.prototype.findIndex.call(word, function (c) { return LM.APP.chars.indexOf(c) !== -1; });
      return { before: word.slice(0, i), ch: word[i], after: word.slice(i + 1), base: LM.lang.keyBase(word[i]), keys: document.querySelectorAll(".ex-body .charbar-key").length, n: LM.APP.chars.length };
    }, it.accepted[0]);
    ok(plan.keys === plan.n, "bar keys: " + plan.keys);
    await s.page.click(".ex-body input");
    await s.page.keyboard.type(plan.before);
    await s.page.click('.charbar-key[data-char="' + plan.ch + '"]');
    await s.page.keyboard.type(plan.after);
    ok(await s.page.inputValue(".ex-body input") === it.accepted[0], "bar insert: " + await s.page.inputValue(".ex-body input"));
    ok(await s.page.evaluate(function () { return document.activeElement === document.querySelector(".ex-body input"); }), "focus left the field");
    await s.page.fill(".ex-body input", plan.before);
    await s.page.keyboard.press("Alt+Key" + plan.base.toUpperCase());
    ok(await s.page.inputValue(".ex-body input") === plan.before + plan.ch, "Alt + letter: " + await s.page.inputValue(".ex-body input"));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("answer check: accents-only is wrong with the accents hint; with lenientAccents right, the reminder stays, the attempt is marked lenient", async function () {
    const s = await session(1280, 800, true);
    await visit(s.page, "#/practice", 600);
    const it = bankItem("fx-ser-estar-1-02");
    const plain = await s.page.evaluate(function (w) { return LM.lang.stripMarks(w); }, it.accepted[0]);
    await startItem(s.page, it);
    await s.page.fill(".ex-body input", plain);
    await s.page.click(".ex-check");
    await s.page.waitForTimeout(300);
    let t = await s.page.innerText(".ex-status");
    ok(/Not quite/.test(t) && /Check the accents/.test(t) && t.indexOf(it.accepted[0]) !== -1, "strict: " + t);
    await s.page.evaluate(function () { LM.profileData.setPref("lenientAccents", true); });
    await startItem(s.page, it);
    await s.page.fill(".ex-body input", plain);
    await s.page.click(".ex-check");
    await s.page.waitForTimeout(300);
    t = await s.page.innerText(".ex-status");
    ok(/Right!/.test(t) && /Check the accents/.test(t) && /counted as right/.test(t), "lenient: " + t);
    const last = await s.page.evaluate(function () { const a = LM.profileData.attempts().items; return a[a.length - 1]; });
    ok(last.correct === true && last.lenient === true, "attempt: " + JSON.stringify(last));
    await s.ctx.close();
  });
  await test("topic page: lang on italics, the target column and its glosses; listen buttons per row only with a voice", async function () {
    const s = await session(1280, 800, true);
    await withVoices(s.ctx, true);
    await visit(s.page, TOPIC_ROUTE, 900);
    const r = await s.page.evaluate(function () {
      const T = LM.APP.targetLang;
      const rows = document.querySelectorAll(".md-examples tbody tr");
      return {
        em: document.querySelectorAll("#view em").length, emLang: document.querySelectorAll("#view em[lang='" + T + "']").length,
        rows: rows.length, cells: document.querySelectorAll(".md-examples td.md-target-cell .md-target[lang='" + T + "']").length,
        glossOutside: Array.prototype.every.call(document.querySelectorAll(".md-gloss"), function (g) { return !g.closest("[lang='" + T + "']"); }),
        visibleButtons: Array.prototype.filter.call(document.querySelectorAll(".md-examples .listen-btn"), function (b) { return b.offsetParent !== null; }).length,
        listen: Array.prototype.every.call(rows, function (tr) { return tr.getAttribute("data-listen") && tr.getAttribute("data-listen").indexOf("(") === -1; }),
        voice: document.documentElement.getAttribute("data-voice")
      };
    });
    ok(r.em > 0 && r.em === r.emLang, "italics: " + r.emLang + "/" + r.em);
    ok(r.rows > 0 && r.cells === r.rows, "target cells: " + r.cells + "/" + r.rows);
    ok(r.glossOutside, "a gloss inside a lang span");
    ok(r.voice === "ok" && r.visibleButtons === r.rows && r.listen, JSON.stringify(r));
    await s.ctx.close();
    const n = await session(1280, 800, true);
    await withVoices(n.ctx, null);
    await visit(n.page, TOPIC_ROUTE, 900);
    const hidden = await n.page.evaluate(function () {
      return { voice: document.documentElement.getAttribute("data-voice"), visible: Array.prototype.filter.call(document.querySelectorAll(".listen-btn"), function (b) { return b.offsetParent !== null; }).length };
    });
    ok(hidden.voice === "none" && hidden.visible === 0, "no voice: " + JSON.stringify(hidden));
    await startItem(n.page, bankItem("fx-preterito-1-04"));
    ok(/has no .* voice/.test(await n.page.innerText(".ex-card")), "dictation without a voice: no message");
    await n.ctx.close();
  });
  await test("quotes: target-language lines, the gloss outside, one listen button; My words menu only on target-language text", async function () {
    const s = await session(1280, 800, true);
    await withVoices(s.ctx, true);
    await visit(s.page, TOPIC_ROUTE, 900);
    const q = await s.page.evaluate(function () {
      const ex = document.querySelector(".md-examples .md-target").textContent;
      const box = document.createElement("article");
      box.className = "md";
      box.appendChild(LM.markdown.render(LM.markdown.parse("> A: " + ex + " (gloss)\n> B: " + ex).blocks));
      document.getElementById("view").appendChild(box);
      const bq = box.querySelector("blockquote");
      return { spans: bq.querySelectorAll(".md-target[lang='" + LM.APP.targetLang + "']").length, gloss: bq.querySelector(".md-gloss").textContent, buttons: bq.querySelectorAll(".listen-btn").length, listen: bq.getAttribute("data-listen").split("\n").length };
    });
    ok(q.spans === 2 && q.gloss === "(gloss)" && q.buttons === 1 && q.listen === 2, JSON.stringify(q));
    const menuFor = async function (sel) {
      await s.page.evaluate(function (selector) {
        const host = document.querySelector(selector);
        host.scrollIntoView({ block: "center" });
        const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        const n = walker.nextNode();
        const word = /\p{L}{3,}/u.exec(n.nodeValue);
        const r = document.createRange();
        r.setStart(n, word.index); r.setEnd(n, word.index + word[0].length);
        getSelection().removeAllRanges(); getSelection().addRange(r);
      }, sel);
      await s.page.waitForTimeout(400);
      return s.page.evaluate(function () { const m = document.querySelector(".fc-sel-menu"); return m && !m.hidden ? m.innerText : ""; });
    };
    ok(/Add to My words/.test(await menuFor(".md-examples .md-target")), "no Add to My words on target-language text");
    const en = await menuFor(".md-examples td:not(.md-target-cell)");
    ok(en && !/Add to My words/.test(en), "Add to My words on English text: " + en);
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("settings: the voice variant radios change the preference (one checked)", async function () {
    const s = await session(1280, 800, true);
    await withVoices(s.ctx, true);
    await visit(s.page, "#/review", 700);
    await s.page.click("#profile-btn");
    await s.page.waitForTimeout(300);
    const radios = await s.page.locator(".menu-radio[data-voice-variant]").count();
    ok(radios >= 2, "voice radios: " + radios);
    await s.page.locator(".menu-radio[data-voice-variant]").nth(1).click();
    const pref = await s.page.evaluate(function () { return { v: LM.profileData.prefs().voiceVariant, want: LM.APP.speech.variants[1].id, checked: document.querySelectorAll(".menu-radio[data-voice-variant][aria-checked='true']").length }; });
    ok(pref.v === pref.want && pref.checked === 1, JSON.stringify(pref));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  console.log("\nExercises with Spanish data (stage 4: every item type, paradigm E6)");
  /** Answers the current item through the page as a learner would, with the model answer (right) or a wrong one. */
  async function answerItem(page, it, right) {
    const t = it.type;
    if (t === "multiple-choice") {
      const want = right ? it.options[it.correct] : it.options[(it.correct + 1) % it.options.length];
      const i = await page.evaluate(function (w) { return Array.prototype.findIndex.call(document.querySelectorAll(".ex-option-text"), function (n) { return n.textContent === w; }); }, want);
      await page.click(".ex-option >> nth=" + i);
    } else if (t === "short-answer" || t === "transformation") {
      await page.fill(".ex-body input[type=text]", right ? (it.accepted || it.answers)[0] : "zzz");
    } else if (t === "translate" || t === "dictation") {
      if (t === "dictation") await page.click("[data-fk='listen']");
      await page.fill(".ex-body textarea", right ? (it.text || it.accepted[0]) : "zzz zzz");
    } else if (t === "gap-fill") {
      const inputs = await page.$$(".ex-body input.ex-gap-input");
      for (let i = 0; i < inputs.length; i++) await inputs[i].fill(right ? it.gaps[i].accepted[0] : "zzz");
    } else if (t === "paradigm") {
      const inputs = await page.$$(".ex-body input.ex-para-input:not(.is-given)");
      const open = it.cells.filter(function (c) { return !c.given; });
      for (let i = 0; i < inputs.length; i++) await inputs[i].fill(right ? open[i].accepted[0] : "zzz");
    } else if (t === "reorder") {
      const words = await page.evaluate(function (x) { return LM.exLogic.answerTokens(x.answers[0], x.answers.slice(1)); }, it);
      const order = right ? words : words.slice().reverse();
      for (const w of order) {
        const i = await page.evaluate(function (word) { return Array.prototype.findIndex.call(document.querySelectorAll(".ex-pool .ex-token"), function (n) { return n.textContent === word; }); }, w);
        await page.click(".ex-pool .ex-token >> nth=" + i);
      }
    } else if (t === "find-error") {
      if (it.noError) { if (right) await page.click(".ex-tools .btn"); else await page.click(".ex-word >> nth=0"); }
      else {
        await page.click(".ex-word >> nth=" + it.errorRange[0]);
        if (it.errorRange[1] !== it.errorRange[0]) await page.click(".ex-word >> nth=" + it.errorRange[1]);
        await page.fill("#ex-fix", right ? it.fixes[0] : "zzz");
      }
    } else if (t === "match") {
      for (let i = 0; i < it.pairs.length; i++) {
        const want = right ? it.pairs[i][1] : it.pairs[(i + 1) % it.pairs.length][1];
        await page.click("[data-fk='" + (i === 0 ? "first" : "L" + i) + "']");
        const j = await page.evaluate(function (w) { return Array.prototype.findIndex.call(document.querySelectorAll(".ex-match-col:nth-child(2) .ex-match-text"), function (n) { return n.textContent === w; }); }, want);
        const btns = await page.$$(".ex-match-col:nth-child(2) .ex-match-item");
        await btns[j].click();
      }
    }
    await page.click(".ex-check");
    await page.waitForTimeout(250);
  }
  /** Every item of the content sets (the real Spanish data), each solved right and wrong in the page. */
  const contentItems = [];
  fs.readdirSync(path.join(ROOT, "content", "exercises")).filter(function (f) { return /\.json$/.test(f) && f !== "topics.json" && f !== "mixes.json"; }).forEach(function (f) {
    const set = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "exercises", f), "utf8"));
    set.items.forEach(function (it) { contentItems.push(Object.assign({ topic: set.topic, level: set.level, setId: set.id }, it)); });
  });
  await test("every item type with Spanish data: the model answer is Right, a wrong answer is not; no JS errors", async function () {
    const s = await session(1280, 800, true);
    await withVoices(s.ctx, true);
    await visit(s.page, "#/practice", 600);
    const types = {};
    for (const it of contentItems) {
      for (const right of [true, false]) {
        await startItem(s.page, it);
        await answerItem(s.page, it, right);
        const v = await s.page.innerText(".ex-status .lt-verdict");
        if (right) ok(/Right!/.test(v), it.id + " model answer: " + v);
        else ok(!/Right!/.test(v), it.id + " wrong answer counted as right: " + v);
      }
      types[it.type] = true;
    }
    ok(Object.keys(types).length === 10, "types covered: " + Object.keys(types).join(", "));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("paradigm: Tab moves down the cells, Enter checks, wrong cells show the right form, character bar, live status", async function () {
    const s = await session(1280, 800, true);
    await visit(s.page, "#/practice", 600);
    const it = bankItem("fx-ser-estar-1-07");
    await startItem(s.page, it);
    const r = await s.page.evaluate(function () {
      return { bar: !!document.querySelector(".ex-body[data-charbar] .charbar-key, .ex-body + .charbar .charbar-key") || document.querySelectorAll(".charbar-key").length > 0,
        given: document.querySelectorAll(".ex-para-input.is-given[readonly]").length, live: document.querySelector(".ex-status").getAttribute("aria-live"), lang: document.querySelector(".ex-para-label").getAttribute("lang") === LM.APP.targetLang };
    });
    ok(r.bar && r.given === 1 && r.live === "polite" && r.lang === true, JSON.stringify(r));
    ok(await s.page.getAttribute("#ex-cell-1", "data-fk") === "first", "the first cell to fill takes the focus at the start");
    await s.page.click("#ex-cell-1");
    const open = it.cells.filter(function (c) { return !c.given; });
    for (let i = 0; i < open.length; i++) {
      await s.page.keyboard.type(i === 1 ? "zzz" : open[i].accepted[0]);
      if (i < open.length - 1) await s.page.keyboard.press("Tab");
    }
    ok(await s.page.evaluate(function () { return document.activeElement.id; }) === "ex-cell-" + (it.cells.length - 1), "Tab did not move down the cells");
    await s.page.keyboard.press("Enter");
    await s.page.waitForTimeout(300);
    const t = await s.page.innerText(".ex-status");
    ok(/Partly right/.test(t) && /4 \/ 5 points/.test(t), "verdict: " + t);
    const model = await s.page.innerText(".ex-para-row.is-bad .ex-gap-model");
    ok(model.indexOf(open[1].accepted[0]) !== -1, "right form next to the wrong cell: " + model);
    ok(await s.page.$$eval(".ex-para-row.is-ok", function (n) { return n.length; }) === 4, "four right cells");
    const last = await s.page.evaluate(function () { const a = LM.profileData.attempts().items; return a[a.length - 1]; });
    ok(last.type === "paradigm" && last.points === 4 && last.max === 5 && !last.correct, "attempt: " + JSON.stringify(last));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("paradigm on a phone (320 px): one column, targets ≥ 44 px, no horizontal scroll", async function () {
    const s = await session(320, 740, true);
    await visit(s.page, "#/practice", 600);
    await startItem(s.page, bankItem("fx-ser-estar-1-07"));
    const r = await s.page.evaluate(function () {
      const inputs = Array.prototype.slice.call(document.querySelectorAll(".ex-para-input"));
      const lefts = inputs.map(function (n) { return Math.round(n.getBoundingClientRect().left); });
      return { cols: new Set(lefts).size, minH: Math.min.apply(null, inputs.map(function (n) { return n.getBoundingClientRect().height; })),
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    ok(r.cols === 1 && r.minH >= 44 && r.scroll <= 0, JSON.stringify(r));
    await s.ctx.close();
  });
  await test("hub filters and the generator list Fill the table; a set result is in points", async function () {
    const s = await session(1280, 800, true);
    await withVoices(s.ctx, true);
    await visit(s.page, "#/practice", 900);
    const chips = await s.page.$$eval(".chip-filter [data-type]", function (n) { return n.map(function (x) { return x.dataset.type; }); });
    ok(chips.indexOf("paradigm") !== -1, "type chips: " + chips.join(", "));
    const setId = contentItems.find(function (it) { return it.type === "paradigm"; }).setId;
    await visit(s.page, "#/practice/set/" + setId, 900);
    await s.page.click("[data-fk='mode-exam']");
    await s.page.click("[data-fk='start']");
    for (let i = 0; i < 20; i++) {
      if (!(await s.page.$(".ex-check"))) break;
      await s.page.click(".ex-check");
      await s.page.waitForTimeout(120);
    }
    const score = await s.page.innerText(".ex-result-score");
    ok(/\d+\/\d+ points/.test(score), "result: " + score);
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  // ---------- Stage 5: the learning loop ----------
  /** Paths where two JSON values differ (for messages). */
  function jsonDiff(a, b, at) {
    if (JSON.stringify(a) === JSON.stringify(b)) return [];
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return [at + " " + JSON.stringify(a) + " → " + JSON.stringify(b)];
    return Object.keys(Object.assign({}, a, b)).reduce(function (out, k) { return out.concat(jsonDiff(a[k], b[k], at + "." + k)); }, []).slice(0, 8);
  }
  const elmUntouched = function (page) {
    return page.evaluate(function (E) { return Object.keys(E).filter(function (k) { return localStorage.getItem(k) !== E[k]; }); }, ELM_DATA);
  };
  const slmDump = function (page) {
    return page.evaluate(function () { const o = {}; Object.keys(localStorage).filter(function (k) { return /^slm\./.test(k); }).forEach(function (k) { o[k] = localStorage.getItem(k); }); return o; });
  };
  /** Every item of a session answered from its key (right) or wrong, up to the result screen. */
  async function runItems(page, right) {
    for (let i = 0; i < 40; i++) {
      if (!(await page.$(".ex-check"))) break;
      const it = await page.evaluate(function () { return LM.exercises.currentItem(); });
      await answerItem(page, it, typeof right === "function" ? right(i, it) : right);
      const next = await page.$(".ex-next");
      if (next) { await next.click(); await page.waitForTimeout(120); }
    }
    await page.waitForTimeout(400);
  }

  console.log("\nLearning loop (stage 5, spec 13 §1 Flows and Storage; elm_* data of the English app present)");
  await test("first run → placement → trail stop → quiz (no profile at start; elm_* keys untouched)", async function () {
    const s = await session(1280, 860, false, { elm: true });
    await withVoices(s.ctx, true);
    const p = s.page;
    await visit(p, "#/today", 800);
    ok(!/This page needs a profile/.test(await viewText(p)), "a profile wall on Today (stage 9: none)");
    ok(!/English profile/.test(await p.innerText("body")), "the English app's profile is shown");
    await visit(p, "#/trail", 800);
    ok(await p.locator(".sz-first").count() === 1, "no first-run card (placement test or start at A1)");
    ok(await p.locator(".sz-first button:has-text('Start at A1')").count() === 1, "no Start at A1");
    await p.click(".sz-first a.btn-primary");
    await p.waitForTimeout(500);
    await p.click(".lt-card .btn-primary");
    for (let i = 0; i < 12; i++) {
      await p.waitForSelector(".lt-option");
      const q = await p.evaluate(function () {
        const n = document.getElementById("lt-question");
        const x = LM.PLACEMENT.questions.find(function (y) { return y.question === n.textContent; });
        return { correct: x.correct, lang: n.getAttribute("lang"), optLang: document.querySelector(".lt-option-text").getAttribute("lang") };
      });
      ok(q.lang === TARGET && q.optLang === TARGET, "placement question without lang: " + JSON.stringify(q));
      await p.locator(".lt-option").nth(q.correct).click();
      await p.click(".lt-next");
    }
    await p.waitForSelector(".lt-result");
    const level = (await p.innerText(".lt-result-code")).trim();
    const startAt = await p.evaluate(function (l) { return LM.syl.startLevelFor(l); }, level);
    const order = syllabus.levels.map(function (l) { return l.id; });
    const expected = order.filter(function (id, i) { return status[id] === "available" && i <= order.indexOf(level); }).pop() || "A1";
    ok(startAt === expected, "start level " + startAt + " for result " + level + " (expected the highest available level up to it: " + expected + ")");
    const btn = (await p.textContent(".lt-result a.btn-primary")).trim();
    ok(btn === "Start the trail at " + startAt, "button: " + btn);
    if (status[level] !== "available") ok(/is on its way/.test(await p.textContent(".lt-result")), "no soon note for " + level);
    await p.click(".lt-result a.btn-primary");
    await p.waitForTimeout(1200);
    ok(await p.locator(".sz-first").count() === 0, "first-run card after the placement test");
    if (status[level] !== "available") ok(new RegExp(level + " is on its way, so the trail starts at " + startAt).test(await p.innerText(".sz-start-note")), "start note");
    // the first lesson stop of the level the trail starts at (the placement result may skip A1)
    const stop = startAt === "A1" ? FX.topic : syllabus.levels.find(function (l) { return l.id === startAt; }).units[0].topics[0].id;
    await p.click('.sz-node[data-stop="' + stop + '"] button');
    await p.waitForSelector("dialog[open]");
    await p.click("dialog[open] button:has-text('Quiz')");
    for (let i = 0; i < 4; i++) {
      await p.waitForSelector(".ex-option");
      const idx = await p.evaluate(function () {
        const it = LM.exercises.currentItem();
        return [].slice.call(document.querySelectorAll(".ex-option .ex-option-text")).map(function (b) { return b.innerText.trim(); }).indexOf(it.options[it.correct].trim());
      });
      await p.locator(".ex-option").nth(idx).click();
      await p.click(".ex-check");
      await p.click(".ex-next");
      await p.waitForTimeout(150);
    }
    await p.waitForSelector(".sz-result.is-passed");
    const href = await p.getAttribute(".sz-result .report-link a", "href");
    ok(href && href.indexOf(encodeURIComponent(stop + ": ")) !== -1, "report link: " + href);
    const pid = await p.evaluate(function () { return LM.app.getActiveProfile().id; });
    const st = await p.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, "slm.trail." + pid);
    ok(st.stops[stop] && st.stops[stop].best === 4 && st.start && st.start.source === "test", "trail state: " + JSON.stringify(st));
    ok(!(await elmUntouched(p)).length, "elm_* keys changed: " + (await elmUntouched(p)).join(", "));
    ok(!(await p.evaluate(function () { return Object.keys(localStorage).filter(function (k) { return !/^(slm\.|elm|e2e_)/.test(k); }); })).length, "a key outside slm.");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });

  await test("set → mistakes logged → review session two days later (lang, listen buttons, original task)", async function () {
    const s = await session(1280, 860, true, { elm: true });
    await withVoices(s.ctx, true);
    const p = s.page;
    await visit(p, "#/practice/set/" + FX.sets[0], 900);
    await p.click("[data-fk='start']");
    await runItems(p, false);
    ok(await p.locator(".ex-result").count() === 1, "no set result");
    ok(new RegExp(FX.topic + "%3A%20").test(await p.getAttribute(".ex-result .report-link a", "href")), "no report link on the set result");
    const n = await p.evaluate(function () { return LM.profileData.entries().length; });
    ok(n >= 8, "mistakes logged: " + n);
    const dump = await slmDump(p);
    await s.ctx.close();
    // Two days later the mistakes are due (the first review is tomorrow)
    const t = await session(1280, 860, false);
    await withVoices(t.ctx, true);
    await t.ctx.addInitScript(function (d) { if (localStorage.getItem("e2e_dump")) return; localStorage.setItem("e2e_dump", "1"); Object.keys(d).forEach(function (k) { localStorage.setItem(k, d[k]); }); }, dump);
    const q = t.page;
    await q.clock.install({ time: new Date(Date.now() + 2 * 864e5) });
    await visit(q, "#/review/mistakes", 900);
    const rows = await q.$$eval(".journal-entry", function (list) {
      return list.map(function (e) { const r = e.querySelector(".journal-row.is-right"); return { lang: r.querySelector("dd").getAttribute("lang"), listen: !!r.querySelector(".listen-btn") }; });
    });
    ok(rows.length === n, "log shows " + rows.length + " of " + n);
    ok(rows.every(function (r) { return r.lang === TARGET && r.listen; }), "right answers without lang or listen button");
    await visit(q, "#/review", 900);
    ok(new RegExp("Mistakes from the log " + n).test(await viewText(q)), "review page: " + (await viewText(q)).slice(0, 300));
    await visit(q, "#/review/session?only=mistakes", 1500);
    ok(/1 of \d+ · My mistakes/.test(await viewText(q)), "session header: " + (await viewText(q)).slice(0, 120));
    const it = await q.evaluate(function () { return LM.exercises.currentItem(); });
    ok(it && it.id && new RegExp("^" + FX.sets[0] + "-").test(it.id), "the mistake is not shown as its original task");
    await answerItem(q, it, true);
    ok(await q.locator(".ex-feedback.is-correct, .ex-verdict.is-ok, .is-correct").count() > 0, "right answer not accepted in the review session");
    ok(!q.errs.length, "JS errors: " + q.errs[0]);
    await t.ctx.close();
  });

  await test("flashcards: the A1 deck from content is on for a new profile; the back has lang, a listen button and a report link", async function () {
    const s = await session(1280, 860, true);
    await withVoices(s.ctx, true);
    const p = s.page;
    await visit(p, "#/review/session?only=decks", 1200);
    const deckTitle = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "decks", "index.json"), "utf8")).decks.find(function (x) { return x.id === FX.deck; }).title;
    ok(new RegExp(deckTitle).test(await viewText(p)), "the enabled A1 deck is not studied");
    if (await p.$(".fc-reveal")) await p.click(".fc-reveal");
    else { await p.fill(".fc-input", "zzz"); await p.keyboard.press("Enter"); }
    await p.waitForSelector(".fc-backside");
    const back = await p.evaluate(function () {
      const b = document.querySelector(".fc-backside");
      return { lang: (b.querySelector(".fc-text") || {}).lang, listen: !!b.querySelector(".listen-btn"), report: (b.querySelector(".report-link a") || {}).href || "" };
    });
    ok(back.lang === TARGET && back.listen && new RegExp(FX.deck + "-\\d+%3A").test(back.report), JSON.stringify(back));
    await visit(p, "#/a1", 800);
    ok(await p.locator('.ess-decks a[href="#/review/decks/topics/a1"]').count() === 1, "no deck link on the level page");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });

  await test("export → reset → import: the same slm.* data comes back; elm_* keys untouched", async function () {
    const s = await session(1280, 860, true, { elm: true });
    await withVoices(s.ctx, true);
    const p = s.page;
    await visit(p, "#/a1", 800);
    await p.locator('li[data-topic="' + FX.topic + '"] input').check({ force: true });
    await visit(p, "#/practice/set/" + FX.sets[1], 900);
    await p.click("[data-fk='start']");
    await runItems(p, function (i) { return i % 2 === 0; });
    await p.waitForTimeout(500); // the set result and the mistake cards are saved
    await p.click("#profile-btn");
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("button.menu-action:has-text('Export data')")]);
    const before = await slmDump(p);
    const file = path.join(os.tmpdir(), "slm-e2e-" + process.pid + ".json");
    await dl.saveAs(file);
    const text = fs.readFileSync(file, "utf8");
    fs.unlinkSync(file);
    ok(/^spanish-levels-map-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), "file name " + dl.suggestedFilename());
    ok(!/elm_|English profile/.test(text), "the export contains the English app's data");
    await p.click("#profile-btn");
    await p.click("button.menu-action:has-text('Reset data')");
    await p.click("dialog[open] button:has-text('Continue')");
    await p.click("dialog[open] button:has-text('Yes, delete')");
    await p.waitForTimeout(400);
    const left = await p.evaluate(function () { return Object.keys(localStorage).filter(function (k) { return /^slm\./.test(k) && k !== "slm.theme" && k !== "slm.sidebar"; }); });
    ok(!left.length, "after reset: " + left.join(", "));
    ok(!(await elmUntouched(p)).length, "reset touched elm_* keys");
    p.evaluate(function (t) { LM.dataMenu.importText(t); }, text);
    await p.waitForSelector("dialog[open]");
    ok(/1 profile \(Test Claude\)/.test(await p.innerText("dialog[open]")), "import summary: " + await p.innerText("dialog[open]"));
    await p.click("dialog[open] button:has-text('Import and replace')");
    await p.waitForTimeout(300);
    await p.click("dialog[open] .btn");
    const after = await slmDump(p);
    const lost = Object.keys(before).filter(function (k) { return k !== "slm.ui" && (!(k in after) || jsonDiff(JSON.parse(before[k]), JSON.parse(after[k]), "").length); }); // same data, key order may differ
    ok(!lost.length, "changed after the round trip: " + lost.map(function (k) { return k + ": " + (k in after ? jsonDiff(JSON.parse(before[k]), JSON.parse(after[k]), "").join(", ") : "missing"); }).join("; "));
    ok(!(await elmUntouched(p)).length, "import touched elm_* keys");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });

  await test("a backup of another app (english-levels-map), elm_* keys or broken JSON is refused and changes nothing", async function () {
    const s = await session(1280, 860, true, { elm: true });
    const p = s.page;
    await visit(p, "#/today", 800);
    const before = await slmDump(p);
    const files = [
      [JSON.stringify({ app: "english-levels-map", kind: "backup", version: 1, data: { profiles: { version: 1, activeId: null, profiles: [] } } }), /comes from "english-levels-map"/],
      [JSON.stringify(ELM_DATA), new RegExp("not a " + APP.appTitle + " backup")],
      ["{ not json", /not a valid JSON file/]
    ];
    for (const f of files) {
      p.evaluate(function (t) { LM.dataMenu.importText(t); }, f[0]);
      await p.waitForSelector("dialog[open]");
      const msg = await p.innerText("dialog[open]");
      ok(/Cannot import the data/.test(msg) && f[1].test(msg), "message: " + msg);
      await p.click("dialog[open] .btn");
      await p.waitForTimeout(150);
    }
    const after = await slmDump(p);
    ok(JSON.stringify(before) === JSON.stringify(after), "a refused file changed the data");
    ok(!(await elmUntouched(p)).length, "elm_* keys changed");
    await s.ctx.close();
  });

  await test("E12: report links on the topic page; home footer with version, privacy sentence and source link", async function () {
    const s = await session(1280, 860, false);
    const p = s.page;
    await visit(p, TOPIC_ROUTE, 800);
    ok(new RegExp(FX.topic + "%3A%20$").test(await p.getAttribute("#view > .report-link a", "href")), "topic page report link");
    await visit(p, "#/", 800);
    const foot = await p.innerText(".home-foot");
    ok(/No accounts\. Your progress stays in this browser\./.test(foot) && /Version \d+/.test(foot) && /Source code/.test(foot), "footer: " + foot);
    await s.ctx.close();
  });

  await test("storage blocked (private mode): the warning, and the app works in memory until the tab closes", async function () {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx.addInitScript(function () { Object.defineProperty(window, "localStorage", { get: function () { throw new Error("SecurityError"); } }); });
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", function (e) { errs.push(e.message); });
    await p.goto(URL + "#/today"); await p.waitForTimeout(800);
    ok(/storage \(localStorage\) is not available/.test(await p.innerText("body")), "no storage warning");
    ok(await p.locator(".hero-start").count() === 1, "no Today with a profile in memory (stage 9: no profile wall)");
    await p.goto(URL + "#/a1"); await p.waitForTimeout(600);
    await p.locator('li[data-topic="' + FX.topic + '"] input').check({ force: true });
    ok(await p.evaluate(function (id) { return LM.state.progress[id] === true; }, FX.topic), "the tick is not kept in memory");
    ok(!errs.length, "JS errors: " + errs[0]);
    await ctx.close();
  });

  console.log("\nDaily start (stage 9): no profile wall, the daily session, the goal, focus mode");
  /** Plays the daily session on screen to its end: flashcards "Good", the key sentences, items with right answers. */
  async function playDaily(p) {
    const seen = { card: 0, read: 0, items: 0, parts: [] };
    for (let i = 0; i < 160; i++) {
      if (await p.locator(".daily-end").count()) return seen;
      const part = await p.evaluate(function () { const n = document.querySelector(".daily-steps-text"); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; });
      if (part && seen.parts.indexOf(part) === -1) seen.parts.push(part);
      if (await p.locator(".fc-grades button").count()) {
        await p.click(".fc-grades button:has-text('Good')");
        seen.card++;
      } else if (await p.locator(".fc-card").count()) {
        await p.evaluate(function () {
          const b = [].slice.call(document.querySelectorAll("#view button")).find(function (x) { return /I don.t know|^Show/.test(x.textContent.trim()); });
          if (b) b.click();
        });
      } else if (await p.locator(".ex-next").count()) {
        await p.click(".ex-next");
      } else if (await p.locator(".ex-check").count()) {
        const it = await p.evaluate(function () { return LM.exercises.currentItem(); });
        if (it.type === "multiple-choice") {
          const idx = await p.evaluate(function (x) { return [].slice.call(document.querySelectorAll(".ex-option .ex-option-text")).map(function (b) { return b.innerText.trim(); }).indexOf(x.options[x.correct].trim()); }, it);
          await p.locator(".ex-option").nth(idx).click();
        } else await answerItem(p, it, true);
        await p.click(".ex-check");
        seen.items++;
      } else if (await p.locator(".daily-read").count()) {
        seen.read++;
        await p.click(".daily-actions .btn-primary");
      }
      await p.waitForTimeout(120);
    }
    throw new Error("the session did not end: " + JSON.stringify(seen));
  }
  const futureDay = function (n) { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  await test("first visit: no profile wall → Today → Start → reviews, key sentences, quiz → end screen; progress kept", async function () {
    const s = await session(1280, 860, false, { elm: true });
    const p = s.page;
    await visit(p, "#/today", 1200);
    const prof = await p.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, PROFILE_KEY);
    ok(prof && prof.profiles.length === 1 && prof.profiles[0].name === APP.defaultProfileName && prof.activeId === prof.profiles[0].id, "profile: " + JSON.stringify(prof));
    const t = await viewText(p);
    ok(!/needs a profile|Create a profile/.test(t), "a profile wall");
    ok(await p.locator(".today-hero .btn-primary").count() === 1, "the hero has not exactly one primary button");
    ok(/Start \(about 10 min\)/.test(await p.innerText(".hero-start")), "Start button text");
    const order = await p.evaluate(function () { return [].slice.call(document.querySelectorAll(".today-stack > *")).map(function (n) { return n.className.split(" ").filter(function (c) { return /^(today-hero|cando-card|next-card|pw-card|today-row|map-card)$/.test(c); })[0] || n.className; }); });
    ok(JSON.stringify(order) === JSON.stringify(["today-hero", "cando-card", "next-card", "pw-card", "today-row", "map-card"]), "Today order: " + order.join(", "));
    await p.click(".hero-start");
    await p.waitForSelector(".daily-steps");
    ok(/^Part 1 of 3/.test((await p.innerText(".daily-steps-text")).trim()), "step indicator: " + await p.innerText(".daily-steps-text"));
    const seen = await playDaily(p);
    ok(seen.parts.some(function (x) { return /Reviews/.test(x); }) && seen.parts.some(function (x) { return /Key sentences/.test(x); }) && seen.parts.some(function (x) { return /Quiz/.test(x); }), "parts: " + seen.parts.join(" | "));
    ok(seen.card > 0 && seen.card <= 15 && seen.read === 1 && seen.items === 4, "played: " + JSON.stringify(seen));
    const end = await viewText(p);
    ok(/Session done/.test(end) && /stop passed/.test(end) && /1 day streak/.test(end), "end screen: " + end);
    ok(await p.getAttribute(".daily-end a.btn-primary", "href") === "#/today", "Back to Today");
    const store = await p.evaluate(function () {
      const pid = LM.app.getActiveProfile().id;
      const first = LM.TRAIL.levels[0].units[0].stops[0].id;
      const cards = JSON.parse(localStorage.getItem("slm.cards." + pid));
      return { stop: JSON.parse(localStorage.getItem("slm.trail." + pid)).stops[first], graded: Object.keys(cards.cards).length, days: LM.profileData.activityDays(), today: LM.learn.today() };
    });
    ok(store.stop && store.stop.best === 4 && store.stop.done === true, "trail stop: " + JSON.stringify(store.stop));
    ok(store.graded === seen.card, "graded cards " + store.graded + " vs " + seen.card);
    ok(store.days.indexOf(store.today) !== -1, "no study day");
    await p.click(".daily-end a.btn-primary");
    await p.waitForTimeout(900);
    ok(/This week: 1 of 5 stops/.test(await p.innerText(".today-hero")), "week count: " + await p.innerText(".today-hero"));
    ok(!(await elmUntouched(p)).length, "elm_* keys changed");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("daily session: leaving half-way keeps the grades; coming back builds a new plan; the review page still works", async function () {
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/today/session", 1500);
    for (let i = 0; i < 3; i++) {
      await p.evaluate(function () { const b = [].slice.call(document.querySelectorAll("#view button")).find(function (x) { return /I don.t know|^Show/.test(x.textContent.trim()); }); if (b) b.click(); });
      await p.click(".fc-grades button:has-text('Good')");
      await p.waitForTimeout(100);
    }
    await p.click(".fc-back");
    await p.waitForTimeout(600);
    const st = await p.evaluate(function () { return { hash: location.hash, graded: Object.keys(JSON.parse(localStorage.getItem("slm.cards.p_e2e")).cards).length, active: LM.cards.hosted.active() }; });
    ok(st.hash === "#/today" && st.graded === 3 && st.active === false, JSON.stringify(st));
    await visit(p, "#/today/session", 1500);
    ok(/^Part 1 of/.test((await p.innerText(".daily-steps-text")).trim()), "a new plan");
    await visit(p, "#/review/session", 1200);
    ok(await p.locator(".daily-steps").count() === 0 && await p.locator(".fc-card, .fc-summary").count() === 1, "the review session outside the daily session");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("goal: Set a goal on Today; the countdown and the weekly target; edited from the profile menu", async function () {
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/today", 1200);
    ok(await p.locator(".goal-count").count() === 0, "a countdown without a date");
    await p.click(".goal-set summary");
    await p.click(".goal-set button:has-text('Set goal')");
    ok(/date/.test(await p.innerText(".goal-set .dialog-error")), "no error without a date");
    await p.fill(".goal-set input[type=date]", futureDay(74));
    await p.click(".goal-set button:has-text('Set goal')");
    await p.waitForTimeout(900);
    ok(new RegExp("74 days to " + APP.goal.defaultName).test(await p.innerText(".today-hero")), "countdown: " + await p.innerText(".today-hero"));
    ok(/This week: 0 of 5 stops/.test(await p.innerText(".today-hero")), "week");
    await p.click(".profile-btn");
    await p.click("[data-goal]");
    await p.fill("dialog[open] input[type=text]", "E2E goal");
    await p.fill("dialog[open] input[type=number]", "3");
    await p.click("dialog[open] button:has-text('Save')");
    await p.waitForTimeout(900);
    const hero = await p.innerText(".today-hero");
    ok(/74 days to E2E goal/.test(hero) && /of 3 stops/.test(hero), "after editing: " + hero);
    const prefs = await p.evaluate(function () { return JSON.parse(localStorage.getItem("slm.prefs")); });
    ok(prefs.version === 1 && prefs.profiles.p_e2e.goalName === "E2E goal" && prefs.profiles.p_e2e.weeklyTarget === 3, "prefs: " + JSON.stringify(prefs));
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("focus mode: on by default (Today, Trail, Review, Practice, Stats, Search; the rest under More); off from the profile menu; every route works", async function () {
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/a1", 900);
    const tools = function () { return p.$$eval("#tools-nav .sb-label-title", function (n) { return n.map(function (x) { return x.textContent; }); }); };
    ok(JSON.stringify(await tools()) === JSON.stringify(["Today", "Trail", "Review", "Practice", "Stats", "Search"]), "focus tools: " + (await tools()).join(", "));
    const available = syllabus.levels.filter(function (l) { return status[l.id] === "available"; }).length;
    ok(await p.locator("#level-list li:not([hidden]):not(.sb-track)").count() === available, "levels shown in focus mode");
    ok(await p.getAttribute("#more-nav .sb-more", "aria-expanded") === "false", "More open at start");
    await p.click("#more-nav .sb-more");
    const more = await p.$$eval("#sb-more-list .sb-label-title", function (n) { return n.map(function (x) { return x.textContent; }); });
    ok(more.indexOf(APP.lab.title) !== -1 && more.indexOf("Writing") !== -1 && more.indexOf("My notes") !== -1, "More: " + more.join(", "));
    await visit(p, "#/writing", 900);
    ok(await p.getAttribute("#more-nav .sb-more", "aria-expanded") === "true", "More does not open on its page");
    ok(await p.locator('#sb-more-list a[href="#/writing"][aria-current="page"]').count() === 1, "Writing not current");
    await p.click("#tools-nav .sb-search");
    await p.waitForTimeout(200);
    ok(await p.locator("#search-panel").isVisible(), "Search does not open the panel");
    await p.keyboard.press("Escape");
    await p.click(".profile-btn");
    await p.click('[data-switch="focusMode"]');
    await p.waitForTimeout(300);
    ok((await tools()).indexOf(APP.lab.title) !== -1 && (await tools()).indexOf("Writing") !== -1, "focus off: " + (await tools()).join(", "));
    ok(await p.locator("#more-nav").isHidden(), "More shown with focus mode off");
    await visit(p, "#/lab", 900);
    ok(await p.evaluate(function () { return LM.profileData.prefs().focusMode; }) === false, "not saved");
    ok(await p.locator("#level-list li:not([hidden]):not(.sb-track)").count() === syllabus.levels.length, "all levels with focus mode off");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("Today on a phone (390 px): the map folds behind Show the map and draws when opened; no horizontal scroll", async function () {
    const s = await session(390, 844, true);
    const p = s.page;
    await visit(p, "#/today", 1200);
    ok(await p.evaluate(function () { return document.querySelector(".map-fold").open; }) === false, "the map is open on a phone");
    await p.click(".map-fold-summary");
    await p.waitForTimeout(300);
    ok(await p.locator(".map-fold .trail-station").count() === 6, "no trail after opening");
    ok(/Hide the map/.test(await p.innerText(".map-fold-summary")), "summary label");
    const d = await p.evaluate(function () { return [document.documentElement.scrollWidth, document.documentElement.clientWidth]; });
    ok(d[0] <= d[1], "horizontal scroll " + d.join(">"));
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });


  console.log("\n\"I can…\" statements (stage 12): the Today card, the session announcement, the full list, ticks by hand");
  const canDo = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "can-do.json"), "utf8"));
  const firstStopId = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "trail.js"), "utf8").replace(/^[\s\S]*?LM\.TRAIL = /, "").replace(/;\s*$/, "")).levels[0].units[0].stops[0].id;
  // A statement of the first level that the first trail stop completes once its other links are ticked "I know this"
  const canFirst = canDo.groups[0].statements.filter(function (x) { return x.links.indexOf(firstStopId) !== -1 && x.links.length > 1; })[0];
  await test("a statement reached in the daily session is announced on the end screen and listed on Today", async function () {
    ok(canFirst, "no statement of the first level links the first stop " + firstStopId + " with other stops");
    const others = canFirst.links.filter(function (id) { return id !== firstStopId; });
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/a1", 900);
    await p.evaluate(function (ids) { ids.forEach(function (id) { LM.app.setProgress(id, true); }); }, others);
    await visit(p, "#/today", 1100);
    const card = (await p.innerText(".cando-card")).replace(/\s+/g, " ");
    ok(/You can already/.test(card) && card.indexOf(canFirst.text) !== -1 && /\(1 stop left\)/.test(card), "Today card before: " + card);
    await p.click(".hero-start");
    await p.waitForSelector(".daily-steps");
    await playDaily(p);
    const end = await p.innerText(".daily-can");
    ok(/New: you can now/.test(end) && end.indexOf(canFirst.text) !== -1, "end screen: " + end);
    ok(/New: you can now/.test(await p.innerText("body")), "no celebration card");
    await p.click(".daily-end a.btn-primary");
    await p.waitForTimeout(900);
    const after = (await p.innerText(".cando-recent")).replace(/\s+/g, " ");
    ok(after.indexOf(canFirst.text.replace(/^I can /, "")) !== -1, "Today card after: " + after);
    const seen = await p.evaluate(function () { const pid = LM.app.getActiveProfile().id; return JSON.parse(localStorage.getItem("slm.cando")).profiles[pid].seen; });
    ok(seen[canFirst.id] && Object.keys(seen).length === 1, "slm.cando seen: " + JSON.stringify(seen));
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("full list (#/stats/can-do): grouped by level, reached first; untick and tick by hand, saved per profile and in the backup", async function () {
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/a1", 900);
    await p.evaluate(function (ids) { ids.forEach(function (id) { LM.app.setProgress(id, true); }); }, canFirst.links);
    await visit(p, "#/stats", 900);
    ok(/What you can do/.test(await viewText(p)) && await p.locator(".cando-st a[href='#/stats/can-do']").count() === 1, "Stats tile");
    await p.click(".cando-st a[href='#/stats/can-do']");
    await p.waitForTimeout(700);
    const heads = await p.$$eval(".cando-group .tile-title", function (n) { return n.map(function (x) { return x.textContent; }); });
    ok(heads.length === canDo.groups.length && heads[0].indexOf(canDo.groups[0].id) === 0, "groups: " + heads.join(" | "));
    const first = await p.$eval(".cando-group .cando-row .cando-text", function (n) { return n.textContent; });
    ok(first === canFirst.text, "reached first: " + first);
    const box = "#cando-" + canFirst.id;
    ok(await p.isChecked(box), "not checked");
    await p.uncheck(box);
    await p.waitForTimeout(300);
    ok(!(await p.isChecked(box)) && /unticked by hand/.test(await p.innerText(".cando-group")), "untick");
    const other = canDo.groups[1].statements[0];
    await p.check("#cando-" + other.id);
    await p.waitForTimeout(300);
    const st = await p.evaluate(function () { const pid = LM.app.getActiveProfile().id; return JSON.parse(localStorage.getItem("slm.cando")).profiles[pid]; });
    ok(st.manual[canFirst.id] === false && st.manual[other.id] === true && !st.seen[canFirst.id] && st.seen[other.id], "stored: " + JSON.stringify(st));
    const backup = await p.evaluate(function () { return LM.storage.exportBackup(); });
    ok(backup.data.cando && JSON.stringify(backup.data.cando).indexOf(other.id) !== -1, "not in the backup");
    await visit(p, "#/today", 900);
    const card = await p.innerText(".cando-card");
    ok(card.indexOf(other.text.replace(/^I can /, "")) !== -1 && card.indexOf(canFirst.text.replace(/^I can /, "")) === -1, "Today after the ticks: " + card);
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("can-do list on a phone (390 px) and at 320 px: no horizontal scroll, targets of 44 px", async function () {
    const s = await session(320, 740, true);
    const p = s.page;
    await visit(p, "#/stats/can-do", 900);
    const d = await p.evaluate(function () { return [document.documentElement.scrollWidth, document.documentElement.clientWidth]; });
    ok(d[0] <= d[1], "horizontal scroll " + d.join(">"));
    const small = await p.$$eval(".cando-text", function (n) { return n.filter(function (x) { return x.getBoundingClientRect().height < 44; }).length; });
    ok(small === 0, small + " labels under 44 px");
    await s.ctx.close();
  });

  console.log("\nTracks (stage 14, spec 14): the fixture track tools/fixtures/track-demo, the real track while it is being written");
  const FXT = JSON.parse(fs.readFileSync(path.join(ROOT, "tools", "fixtures", "track-demo", "tracks.json"), "utf8")).tracks[0];
  async function quizRight(p) {
    for (let i = 0; i < 4; i++) {
      await p.waitForSelector(".ex-option");
      const idx = await p.evaluate(function () {
        const it = LM.exercises.currentItem();
        return [].slice.call(document.querySelectorAll(".ex-option .ex-option-text")).map(function (b) { return b.innerText.trim(); }).indexOf(it.options[it.correct].trim());
      });
      await p.locator(".ex-option").nth(idx).click();
      await p.click(".ex-check");
      await p.click(".ex-next");
      await p.waitForTimeout(150);
    }
  }
  await test("track page: units, states in words, Continue → the stop sheet → quiz → passed; back to the track; sidebar, Home and Stats", async function () {
    const s = await session(1280, 900, true, { track: true });
    const p = s.page;
    await visit(p, "#/" + FXT.id, 1000);
    const t = await viewText(p);
    ok(t.indexOf(FXT.title) !== -1 && /0 of 3 scenarios passed/.test(t), "head: " + t.slice(0, 200));
    ok(await p.locator(".trk-unit").count() === FXT.units.length, "units");
    ok(/next/.test(await p.innerText('.trk-row[data-stop="demo-cafe"]')) && /being written/.test(await p.innerText('.trk-row[data-stop="demo-office"]')), "states in words");
    ok(await p.locator('.trk-row[data-stop="demo-office"] .trk-open').count() === 0, "a stop without content has no Open");
    ok(await p.locator('.sb-track a[href="#/' + FXT.id + '"], a.is-track[href="#/' + FXT.id + '"]').count() === 1, "no sidebar entry for an available track");
    await p.click(".trk-continue");
    await p.waitForSelector("dialog[open]");
    ok(/Scenario 1 of 3/.test(await p.innerText("dialog[open]")), "sheet position: " + await p.innerText("dialog[open]"));
    await p.click("dialog[open] button:has-text('Quiz')");
    await quizRight(p);
    await p.waitForSelector(".sz-result.is-passed");
    ok(await p.getAttribute(".sz-result .tool-actions a.btn-secondary:last-child", "href") === "#/" + FXT.id, "back link to the track");
    const pid = await p.evaluate(function () { return LM.app.getActiveProfile().id; });
    const st = await p.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, "slm.trail." + pid);
    ok(st.stops["demo-cafe"] && st.stops["demo-cafe"].best === 4, "slm.trail: " + JSON.stringify(st.stops));
    await visit(p, "#/" + FXT.id, 900);
    ok(/1 of 3 scenarios passed/.test(await viewText(p)) && /next/.test(await p.innerText('.trk-row[data-stop="demo-bus"]')), "progress after the quiz");
    await visit(p, "#/", 900);
    ok(await p.locator(".trk-home").count() === 1 && /1 of 3 scenarios passed/.test(await p.innerText(".trk-home")), "Home card");
    await visit(p, "#/stats", 900);
    ok(/1\/3/.test(await p.innerText(".sz-st-row.is-track")), "Stats row");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("scenario page: track breadcrumbs, Grammar behind this, the trail bar names the scenario; the level stays unselected", async function () {
    const s = await session(1280, 900, true, { track: true });
    const p = s.page;
    await visit(p, "#/" + FXT.id + "/cafe", 1000);
    ok(/Demo track/.test(await p.innerText(".breadcrumbs")), "breadcrumbs");
    ok(await p.locator(".needs-box a").count() === 1, "Grammar behind this");
    ok(/Scenario 1 of 3 · Demo track/.test(await p.innerText(".sz-bar")), "trail bar");
    ok(await p.locator(".sb-list a.is-level.is-active:not(.is-track)").count() === 0, "a level is highlighted on a scenario page");
    ok(await p.locator(".sb-list a.is-track.is-active").count() === 1, "the track is not highlighted");
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  await test("daily session with dailySource track:<id>: the key sentences and quiz of the next scenario; the profile menu offers the choice", async function () {
    const s = await session(1280, 860, true, { track: true });
    const p = s.page;
    await visit(p, "#/today", 900);
    await p.click(".profile-btn");
    ok(await p.locator('[data-daily-source="alternate"][aria-checked="true"]').count() === 1, "the default is not alternate");
    await p.click('[data-daily-source="track:demo"]');
    await p.waitForTimeout(200);
    ok(await p.evaluate(function () { return LM.profileData.prefs().dailySource; }) === "track:demo", "the menu choice is not saved");
    await p.keyboard.press("Escape");
    await visit(p, "#/today", 900);
    await p.click(".hero-start");
    await p.waitForSelector(".daily-steps");
    const seen = await playDaily(p);
    ok(seen.read === 1 && seen.items === 4, "played: " + JSON.stringify(seen));
    const pid = await p.evaluate(function () { return LM.app.getActiveProfile().id; });
    const st = await p.evaluate(function (k) { return JSON.parse(localStorage.getItem(k)); }, "slm.trail." + pid);
    ok(st.stops["demo-cafe"] && st.stops["demo-cafe"].best === 4, "the scenario was not the session's stop: " + JSON.stringify(st.stops));
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });
  // The real track (spec 14): "soon" while it is written, "available" once every scenario has a page (batch 4)
  await test("the real track: every scenario page exists when it is available; sidebar entry and Home card match its status; the daily session takes only written scenarios", async function () {
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "tracks.json"), "utf8")).tracks[0];
    const slugOf = function (t) { return t.id.slice(real.id.length + 1); };
    const has = function (id) { return fs.existsSync(path.join(ROOT, "content", "pages", real.id, id.slice(real.id.length + 1) + ".md")); };
    const all = [].concat.apply([], real.units.map(function (u) { return u.topics; }));
    const s = await session(1280, 860, true);
    const p = s.page;
    await visit(p, "#/" + real.id, 900);
    const text = await viewText(p);
    ok(text.indexOf(real.title) !== -1, "track page");
    if (real.status === "available") {
      ok(all.every(function (t) { return has(t.id); }), "an available track with an unwritten scenario");
      ok(!/Being written/.test(text), "an available track says Being written");
      ok(await p.locator('.sb-track a[href="#/' + real.id + '"], a.is-track[href="#/' + real.id + '"]').count() === 1, "no sidebar entry for the available track");
      await visit(p, "#/" + real.id + "/" + slugOf(all[all.length - 1]), 900);
      ok((await viewText(p)).indexOf(all[all.length - 1].title) !== -1 && !/is being written/.test(await viewText(p)), "the last scenario page");
      await visit(p, "#/", 900);
      ok(await p.locator(".trk-home").count() === 1, "no Home card for the available track");
    } else {
      ok(/Being written/.test(text), "a soon track without its note");
      ok(await p.locator(".sb-track").count() === 0, "a soon track in the sidebar");
      const unwritten = all.find(function (t) { return !has(t.id); });
      if (unwritten) {
        await visit(p, "#/" + real.id + "/" + slugOf(unwritten), 900);
        ok(/is being written/.test(await viewText(p)) && (await viewText(p)).indexOf(unwritten.title) !== -1, "scenario page without content");
      }
    }
    const plan = await p.evaluate(function () { return LM.daily.planNow().steps.filter(function (x) { return x.stop; }).map(function (x) { return x.stop.id; }); });
    ok(plan.every(function (id) { return id.indexOf(real.id + "-") !== 0 || has(id); }), "the session took a scenario without content: " + plan.join());
    ok(!p.errs.length, "JS errors: " + p.errs[0]);
    await s.ctx.close();
  });

  console.log("\nLayout");
  await test("no horizontal scroll at 320 px on the main routes", async function () {

    const s = await session(320, 740, true);
    const bad = [];
    for (const r of ["#/", "#/today", "#/today/session", "#/a1", "#/a2", TOPIC_ROUTE, NOPAGE_ROUTE, "#/trail", "#/placement", "#/review", "#/review/mistakes",
      "#/review/words", "#/review/decks", "#/review/decks/topics/a1", "#/a1/test", "#/practice/weak", "#/stats", "#/stats/can-do", "#/notes", "#/" + JSON.parse(fs.readFileSync(path.join(ROOT, "content", "tracks.json"), "utf8")).tracks[0].id, "#/nope"]) {
      await s.page.goto(URL + r); await s.page.waitForTimeout(500);
      const d = await s.page.evaluate(function () { return [document.documentElement.scrollWidth, document.documentElement.clientWidth]; });
      if (d[0] > d[1]) bad.push(r + " (" + d[0] + ">" + d[1] + ")");
    }
    ok(!bad.length, "horizontal scroll: " + bad.join("; "));
    await s.ctx.close();
  });

  console.log("\nTense & Mood Lab (stage 6, spec 06 E7)");
  const labSrc = (function () {
    const read = function (f) { return JSON.parse(fs.readFileSync(path.join(ROOT, "content", "lab", f), "utf8")); };
    const c = read("cards.json");
    return { axes: c.axes, cards: c.cards, contrasts: read("contrasts.json").contrasts, trees: read("trees.json").trees };
  })();
  await test("map: the grid comes from the data axes (headers, row headers, one tile per card, empty cells say so); contrast cards and trees listed", async function () {
    const s = await session(1280, 900, false);
    await visit(s.page, "#/lab", 900);
    const m = await s.page.evaluate(function () {
      return {
        cols: Array.prototype.map.call(document.querySelectorAll(".lab-grid thead th"), function (n) { return n.textContent; }),
        rows: Array.prototype.map.call(document.querySelectorAll(".lab-grid tbody th"), function (n) { return n.textContent; }),
        tiles: Array.prototype.map.call(document.querySelectorAll(".lab-grid a.lab-tile"), function (n) { return n.getAttribute("href"); }),
        cells: document.querySelectorAll(".lab-grid td.lab-cell").length,
        empty: document.querySelectorAll(".lab-grid .lab-tile.is-empty").length,
        lang: document.querySelector(".lab-grid .lab-tile-name").getAttribute("lang") === LM.APP.targetLang,
        other: Array.prototype.map.call(document.querySelectorAll(".lab-section .lab-forms a.lab-tile"), function (n) { return n.getAttribute("href"); })
      };
    });
    ok(m.cols.join() === labSrc.axes.columns.map(function (c) { return c.label; }).join(), "columns " + m.cols);
    ok(m.rows.join() === labSrc.axes.rows.map(function (r) { return r.label; }).join(), "rows " + m.rows);
    ok(m.cells === labSrc.axes.columns.length * labSrc.axes.rows.length, "cells " + m.cells);
    ok(m.tiles.length === labSrc.cards.length && labSrc.cards.every(function (c) { return m.tiles.indexOf("#/lab/" + c.id) !== -1; }), "tiles " + m.tiles);
    ok(m.empty > 0 && m.lang, "empty cells / lang");
    ok(labSrc.contrasts.every(function (k) { return m.other.indexOf("#/lab/contrast/" + k.id) !== -1; }) && labSrc.trees.every(function (t) { return m.other.indexOf("#/lab/pick/" + t.id) !== -1; }), "contrasts / trees " + m.other);
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("map renders in under 500 ms on a warm cache (in-app navigation, data/lab.js from the HTTP cache)", async function () {
    const s = await session(1280, 900, true);
    await visit(s.page, "#/lab", 900); // the first visit fills the HTTP cache
    const times = [];
    for (let i = 0; i < 3; i++) {
      await visit(s.page, "#/", 900); // a fresh page: LM.LAB is not in memory, the files are cached
      times.push(await s.page.evaluate(function () {
        return new Promise(function (done) {
          const t0 = performance.now();
          location.hash = "#/lab";
          (function wait() { if (document.querySelector(".lab-grid a.lab-tile")) done(performance.now() - t0); else requestAnimationFrame(wait); })();
        });
      }));
    }
    times.sort(function (a, b) { return a - b; });
    ok(times[1] < 500, "median " + Math.round(times[1]) + " ms (" + times.map(Math.round).join(", ") + ")");
    await s.page.reload();
    await s.page.waitForSelector(".lab-grid a.lab-tile");
    const boot = await s.page.evaluate(function () { return performance.now(); });
    console.log("       #/lab map: " + times.map(Math.round).join(" / ") + " ms after navigation; full page reload on #/lab: " + Math.round(boot) + " ms");
    await s.ctx.close();
  });
  await test("card: formation rows from the data, timeline role=img with its description as text, scene chips switch the scene, listen buttons, notes button", async function () {
    const s = await session(1280, 900, true);
    const c = labSrc.cards.find(function (x) { return x.scenes.length > 1; });
    await visit(s.page, "#/lab/" + c.id, 900);
    const d = await s.page.evaluate(function () {
      const svg = document.querySelector(".tl-svg");
      return {
        rows: document.querySelectorAll(".lab-formation tbody tr").length,
        role: svg.getAttribute("role"), label: svg.getAttribute("aria-label"), caption: document.querySelector(".tl-caption").textContent,
        chips: document.querySelectorAll(".tl-scenes .chip-btn").length, pressed: document.querySelector(".tl-scenes .chip-btn[aria-pressed=true]").textContent,
        listen: document.querySelectorAll(".lab-uses .listen-btn").length, notes: !!document.querySelector("[data-note-key='lab:" + location.hash.split("/").pop() + "']"),
        current: document.querySelector(".lab-tab[aria-current=page]").textContent
      };
    });
    ok(d.rows === c.formation.length, "formation rows " + d.rows);
    ok(d.role === "img" && d.label.indexOf(c.scenes[0].description) !== -1 && d.caption.indexOf(c.scenes[0].description) !== -1, "timeline a11y");
    ok(d.chips === c.scenes.length && d.pressed === c.scenes[0].label, "chips");
    ok(d.listen === c.uses.length, "listen buttons " + d.listen);
    ok(d.notes, "notes button");
    ok(d.current === "Card", "tab " + d.current);
    await s.page.click(".tl-scenes .chip-btn >> nth=1");
    const after = await s.page.evaluate(function () { return [document.querySelector(".tl-caption").textContent, document.activeElement.getAttribute("aria-pressed")]; });
    ok(after[0].indexOf(c.scenes[1].description) !== -1 && after[1] === "true", "scene switch: " + after.join(" | "));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("contrast card: two sides, examples with listen buttons, Common mistakes; the mini quiz runs 4 items in the engine and comes back", async function () {
    const s = await session(1280, 900, true);
    const k = labSrc.contrasts[0];
    await visit(s.page, "#/lab/contrast/" + k.id, 900);
    const d = await s.page.evaluate(function () {
      return { sides: Array.prototype.map.call(document.querySelectorAll(".lab-side-title > span[lang]"), function (n) { return n.textContent; }),
        ex: document.querySelectorAll(".lab-rule-ex .listen-btn").length, traps: document.querySelectorAll(".lab-traps li").length,
        current: document.querySelector(".lab-tab[aria-current=page]").textContent };
    });
    ok(d.sides.join() === k.sides.map(function (x) { return x.name; }).join(), "sides " + d.sides);
    const nEx = [].concat.apply([], k.sides.map(function (x) { return x.rules; })).reduce(function (n, r) { return n + r.examples.length; }, 0);
    ok(d.ex === nEx, "listen " + d.ex + " / " + nEx);
    ok(d.traps === k.traps.length && d.current === "Contrasts", "traps / tab");
    await s.page.click(".lab-quiz .btn-primary");
    await s.page.waitForTimeout(500);
    ok(await s.page.evaluate(function () { return location.hash; }) === "#/practice/session", "quiz route");
    for (let i = 0; i < 4; i++) {
      await s.page.waitForSelector(".ex-option");
      const r = await s.page.evaluate(function () {
        const it = LM.exercises.currentItem();
        const opts = [].slice.call(document.querySelectorAll(".ex-option .ex-option-text")).map(function (b) { return b.innerText.trim(); });
        return { id: it.id, idx: opts.indexOf(it.options[it.correct].trim()) };
      });
      ok(r.id === k.quiz.items[i].id, "item " + (i + 1) + ": " + r.id);
      await s.page.locator(".ex-option").nth(r.idx).click();
      await s.page.click(".ex-check");
      await s.page.click(".ex-next");
      await s.page.waitForTimeout(200);
    }
    const t = await viewText(s.page);
    ok(/4\s*\/\s*4|4 of 4|100/.test(t), "result screen: " + t.slice(0, 160));
    ok(await s.page.locator('#view a[href="#/lab/contrast/' + k.id + '"]').count() > 0, "a way back to the contrast card");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("decide: the tree walks to a result (answer in the target language, example, linked card), Back and Start over work, focus moves to the new question", async function () {
    const s = await session(1280, 900, false);
    const t = labSrc.trees[0];
    await visit(s.page, "#/lab/pick", 900);
    if (labSrc.trees.length > 1) { // more trees: #/lab/pick lists them, each tree has its own address
      const listed = await s.page.evaluate(function () { return document.body.innerText; });
      ok(labSrc.trees.every(function (x) { return listed.indexOf(x.title) !== -1; }), "every tree listed");
      await visit(s.page, "#/lab/pick/" + t.id, 900);
    }
    ok((await s.page.innerText(".lab-question")) === t.nodes[t.start].question, "first question");
    const deep = t.nodes[t.start].options.findIndex(function (o) { return o.next; });
    await s.page.click(".lab-answer >> nth=" + deep);
    await s.page.waitForTimeout(100);
    ok(await s.page.evaluate(function () { return document.activeElement.id; }) === "lab-q", "focus on the new question");
    const node = t.nodes[t.nodes[t.start].options[deep].next];
    ok((await s.page.innerText(".lab-question")) === node.question, "second question");
    await s.page.click(".lab-answer >> nth=0");
    await s.page.waitForTimeout(100);
    const r = await s.page.evaluate(function () {
      return { word: (document.querySelector(".lab-answer-word") || {}).textContent, lang: document.querySelector(".lab-answer-word").getAttribute("lang") === LM.APP.targetLang,
        ex: document.querySelector(".lab-result-ex .lab-say span").textContent, links: document.querySelectorAll(".lab-results .btn").length,
        path: document.querySelectorAll(".lab-path li").length, focus: document.activeElement.classList.contains("lab-result-title") };
    });
    const o = node.options[0];
    ok(r.word === o.answer && r.lang, "answer " + r.word);
    ok(r.ex === o.example.text && r.links === o.result.length && r.path === 3 && r.focus, "result details " + JSON.stringify(r));
    await s.page.click("text=Back");
    ok((await s.page.innerText(".lab-question")) === node.question, "Back");
    await s.page.click("text=Start over");
    ok((await s.page.innerText(".lab-question")) === t.nodes[t.start].question, "Start over");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("compare: two cards side by side with compact timelines; the selects change the address; the rule written for the pair is listed", async function () {
    const s = await session(1280, 900, false);
    const a = labSrc.cards.find(function (c) { return (c.contrasts || []).some(function (k) { return labSrc.cards.some(function (x) { return x.id === k.with; }); }); });
    const b = a.contrasts.find(function (k) { return labSrc.cards.some(function (x) { return x.id === k.with; }); }).with;
    await visit(s.page, "#/lab/compare/" + a.id + "/" + b, 900);
    const d = await s.page.evaluate(function () {
      return { cols: document.querySelectorAll(".lab-compare-col").length, compact: document.querySelectorAll(".lab-compare .tl-svg.is-compact").length,
        rules: document.querySelectorAll(".lab-diff tbody tr").length, a: document.getElementById("lab-a").value, b: document.getElementById("lab-b").value };
    });
    ok(d.cols === 2 && d.compact === 2 && d.rules >= 1 && d.a === a.id && d.b === b, JSON.stringify(d));
    const third = labSrc.cards.find(function (c) { return c.id !== a.id && c.id !== b; });
    await s.page.selectOption("#lab-b", third.id);
    await s.page.waitForTimeout(300);
    ok(await s.page.evaluate(function () { return location.hash; }) === "#/lab/compare/" + a.id + "/" + third.id, "select → address");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("search finds lab cards, contrast cards and trees; a topic page's practice section links to its Lab entry", async function () {
    const s = await session(1280, 900, true);
    await visit(s.page, "#/", 700);
    const hits = await s.page.evaluate(function () {
      return LM.loadModule("data/search-index.js").then(function () {
        return LM.SEARCH_INDEX.records.filter(function (r) { return r.group === "lab"; }).map(function (r) { return r.route; });
      });
    });
    labSrc.cards.forEach(function (c) { ok(hits.indexOf("#/lab/" + c.id) !== -1, "search: card " + c.id); });
    labSrc.contrasts.forEach(function (k) { ok(hits.indexOf("#/lab/contrast/" + k.id) !== -1, "search: contrast " + k.id); });
    labSrc.trees.forEach(function (t) { ok(hits.indexOf("#/lab/pick/" + t.id) !== -1, "search: tree " + t.id); });
    await s.page.keyboard.press("/");
    await s.page.keyboard.type(labSrc.contrasts[0].sides[1].name);
    await s.page.waitForTimeout(400);
    ok(await s.page.locator('#search-list [href="#/lab/contrast/' + labSrc.contrasts[0].id + '"], #search-list [data-route="#/lab/contrast/' + labSrc.contrasts[0].id + '"]').count() > 0
      || /Contrast card/.test(await s.page.innerText("#search-list")), "search panel shows the contrast card");
    await s.ctx.close();
  });
  await test("lab on a phone (390 and 320 px): the grid becomes blocks with column labels, no horizontal scroll on every lab view", async function () {
    const s = await session(320, 740, true);
    const routes = ["#/lab", "#/lab/" + labSrc.cards[0].id, "#/lab/contrasts", "#/lab/contrast/" + labSrc.contrasts[0].id, "#/lab/pick", "#/lab/compare"];
    const bad = [];
    for (const r of routes) {
      await visit(s.page, r, 700);
      const d = await s.page.evaluate(function () { return [document.documentElement.scrollWidth, document.documentElement.clientWidth]; });
      if (d[0] > d[1]) bad.push(r + " (" + d[0] + ">" + d[1] + ")");
    }
    ok(!bad.length, "horizontal scroll: " + bad.join("; "));
    await visit(s.page, "#/lab", 700);
    const g = await s.page.evaluate(function () {
      const td = document.querySelector(".lab-grid td.lab-cell");
      return { display: getComputedStyle(td).display, label: getComputedStyle(td, "::before").content, head: getComputedStyle(document.querySelector(".lab-grid thead")).display };
    });
    ok(g.display === "block" && g.head === "none" && g.label.length > 2, JSON.stringify(g));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  console.log("\nPhrases first (stage 10: Start here, dialogue playback, Listen & repeat, add to my cards)");
  const FUNC_ROUTE = topicRoute(FX.functionsTopic);
  /** Speech that ends on its own (300 ms an utterance) and records what was read with its rate. */
  async function talkingVoices(ctx) {
    await ctx.addInitScript(function () {
      window.__spoken = [];
      speechSynthesis.getVoices = function () { return [{ lang: LM.APP.speech.voices[0], name: "target", localService: true, voiceURI: "t" }]; };
      let cur = null;
      speechSynthesis.speak = function (u) { window.__spoken.push({ text: u.text, rate: u.rate }); cur = u; setTimeout(function () { if (cur === u && u.onend) u.onend(); }, 300); };
      speechSynthesis.cancel = function () { cur = null; };
    });
  }
  await test("Start here: first block of every category's page, 4–7 target sentences with English, listen and Repeat; Read the explanation focuses the intro", async function () {
    const s = await session(1280, 800, true);
    await talkingVoices(s.ctx);
    const T = APP.targetLang;
    for (const id of [FX.topic, FX.functionsTopic, FX.vocabularyTopic, FX.grammarTopic]) {
      await visit(s.page, topicRoute(id), 800);
      const r = await s.page.evaluate(function (t) {
        const box = document.querySelector("article.md .start-here");
        const items = box ? box.querySelectorAll(".start-item") : [];
        return { first: box && box.previousElementSibling && box.previousElementSibling.tagName, n: items.length,
          lang: Array.prototype.every.call(items, function (li) { return li.querySelector(".start-es").getAttribute("lang") === t && li.querySelector(".start-en").textContent.trim(); }),
          buttons: Array.prototype.every.call(items, function (li) { return li.querySelector(".listen-btn") && li.querySelector(".repeat-btn"); }),
          lead: !!box.querySelector(".start-lead"), toc: (document.querySelector(".toc-list a") || {}).textContent };
      }, T);
      ok(r.first === "H1" && r.n >= 4 && r.n <= 7 && r.lang && r.buttons && r.lead, id + ": " + JSON.stringify(r));
    }
    await s.page.click(".start-read");
    await s.page.waitForTimeout(300);
    ok(await s.page.evaluate(function () { return document.activeElement.classList.contains("page-intro"); }), "Read the explanation: focus");
    await s.page.click(".start-item .repeat-btn");
    const seen = [];
    for (let k = 0; k < 12; k++) { seen.push(await s.page.textContent(".start-item .repeat-label")); await s.page.waitForTimeout(250); }
    const order = seen.filter(function (x, i) { return x !== seen[i - 1]; });
    ok(order.slice(0, 4).join(" > ") === "Listen… > Your turn > Once more… > Repeat", "Repeat states: " + order.join(" > "));
    ok(await s.page.evaluate(function () { return window.__spoken.length === 2 && window.__spoken[0].text === window.__spoken[1].text; }), "Repeat reads the sentence twice");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("dialogue: Play reads the lines in turn with the current one highlighted; Stop ends it; Slower is saved in the profile and read at 0.7", async function () {
    const s = await session(1280, 800, true);
    await talkingVoices(s.ctx);
    await visit(s.page, FUNC_ROUTE, 800);
    ok(await s.page.evaluate(function () { return document.querySelectorAll(".dlg-bar .dlg-play").length === 1 && !document.querySelector("blockquote.is-dialogue > .listen-btn"); }), "one Play button, no second listen button");
    await s.page.click(".dlg-play");
    await s.page.waitForTimeout(150);
    const a = await s.page.evaluate(function () { return { i: Array.prototype.indexOf.call(document.querySelectorAll(".is-dialogue .md-line"), document.querySelector(".md-line.is-reading")), label: document.querySelector(".dlg-play").textContent }; });
    await s.page.waitForTimeout(800);
    const b = await s.page.evaluate(function () { return Array.prototype.indexOf.call(document.querySelectorAll(".is-dialogue .md-line"), document.querySelector(".md-line.is-reading")); });
    ok(a.i === 0 && b > 0 && a.label === "Stop", "highlight moves: " + JSON.stringify([a, b]));
    await s.page.click(".dlg-play");
    await s.page.waitForTimeout(500);
    const c = await s.page.evaluate(function () { return { n: document.querySelectorAll(".md-line.is-reading").length, label: document.querySelector(".dlg-play").textContent, spoken: window.__spoken.length }; });
    await s.page.waitForTimeout(800);
    ok(c.n === 0 && c.label === "Play the dialogue" && await s.page.evaluate(function () { return window.__spoken.length; }) === c.spoken, "Stop: " + JSON.stringify(c));
    ok(!(await s.page.evaluate(function () { return window.__spoken.some(function (x) { return /\(/.test(x.text) || /^\w+:/.test(x.text); }); })), "a gloss or a speaker label was read");
    await s.page.click(".slower-toggle");
    await s.page.click(".dlg-play");
    await s.page.waitForTimeout(150);
    const slow = await s.page.evaluate(function () { return { rate: window.__spoken[window.__spoken.length - 1].rate, pref: JSON.parse(localStorage.getItem("slm.prefs")).profiles.p_e2e.slowSpeech, pressed: document.querySelector(".slower-toggle").getAttribute("aria-pressed") }; });
    ok(Math.abs(slow.rate - 0.7) < 0.01 && slow.pref === true && slow.pressed === "true", JSON.stringify(slow));
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("Listen & repeat: Start runs Listen → your turn → meaning → once more → next; Pause, Stop; deck and due sources; a note about the locked screen", async function () {
    const s = await session(390, 800, true);
    await talkingVoices(s.ctx);
    await visit(s.page, FUNC_ROUTE, 800);
    await s.page.click(".start-here a[href^='#/review/listen']");
    await s.page.waitForTimeout(700);
    ok(/Ready/.test(await s.page.textContent(".lr-step")) && /locks/.test(await s.page.textContent(".lr-note")), "ready + note");
    await s.page.click(".lr-start");
    const seen = [];
    for (let k = 0; k < 16; k++) { seen.push(await s.page.evaluate(function () { return document.querySelector(".lr-step").textContent + "|" + document.querySelector(".lr-count").textContent + "|" + !document.querySelector(".lr-en").classList.contains("is-hidden"); })); await s.page.waitForTimeout(300); }
    const order = seen.filter(function (x, i) { return x !== seen[i - 1]; });
    ok(/^Listen\|1 \/ \d+\|false$/.test(order[0]) && /^Your turn.*\|1 \/.*\|false$/.test(order[1]) && /^Meaning\|1 \/.*\|true$/.test(order[2]) && /^Once more/.test(order[3]) && order.some(function (x) { return /^Listen\|2 \//.test(x); }), "steps: " + order.join(" > "));
    await s.page.click(".lr-pause");
    await s.page.waitForTimeout(200);
    const n = await s.page.evaluate(function () { return window.__spoken.length; });
    await s.page.waitForTimeout(900);
    ok(await s.page.textContent(".lr-step") === "Paused" && await s.page.evaluate(function () { return window.__spoken.length; }) === n, "pause keeps quiet");
    await s.page.click(".lr-stop");
    ok(/^Stopped at/.test(await s.page.textContent(".lr-step")) && await s.page.$(".lr-again"), "stop");
    for (const h of ["#/review/listen?deck=" + FX.deck, "#/review/listen?due=1"]) {
      await visit(s.page, h, 1000);
      ok(await s.page.$(".lr-start") && /\d+ sentences/.test(await s.page.textContent(".lr-source")), h + ": " + await viewText(s.page));
    }
    await visit(s.page, "#/review/listen", 800);
    ok(/A topic/.test(await viewText(s.page)) && await s.page.$("#lr-deck"), "chooser");
    const d = await s.page.evaluate(function () { return [document.documentElement.scrollWidth, document.documentElement.clientWidth]; });
    ok(d[0] <= d[1], "horizontal scroll at 390 px");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });
  await test("add to my cards: Start here adds all, a table adds only the new rows (dedupe by normalized target text), Undo removes them", async function () {
    const s = await session(1280, 800, true);
    await talkingVoices(s.ctx);
    await visit(s.page, FUNC_ROUTE, 800);
    const count = function () { return s.page.evaluate(function () { return LM.words.cards().length; }); };
    const n0 = await count();
    await s.page.click(".start-here .add-phrases");
    await s.page.waitForTimeout(300);
    const n1 = await count();
    const start = await s.page.evaluate(function () { return document.querySelectorAll(".start-item").length; });
    ok(n1 - n0 === start && /^Added \d+ to My words/.test(await s.page.innerText(".toast-region")), "first add: " + (n1 - n0));
    const plan = await s.page.evaluate(function () {
      const table = document.querySelector("table.md-examples");
      const pairs = LM.phrases.tablePairs(table);
      const have = LM.words.cards().map(function (c) { return LM.phrasesLogic.keyOf(LM.words.wordOf(c)); });
      return { rows: pairs.length, dup: pairs.filter(function (p) { return have.indexOf(LM.phrasesLogic.keyOf(p.es)) !== -1; }).length };
    });
    await s.page.click(".table-add .add-phrases >> nth=0");
    await s.page.waitForTimeout(300);
    const n2 = await count();
    const toast = await s.page.evaluate(function () { const t = document.querySelectorAll(".toast-region > *"); return t[t.length - 1].innerText; });
    ok(plan.dup > 0 && n2 - n1 === plan.rows - plan.dup && toast.indexOf("Added " + (plan.rows - plan.dup) + ", " + plan.dup + " were already there") === 0, JSON.stringify({ plan: plan, added: n2 - n1, toast: toast }));
    await s.page.evaluate(function () { const t = document.querySelectorAll(".toast-region > *"); Array.prototype.find.call(t[t.length - 1].querySelectorAll("button"), function (b) { return b.textContent === "Undo"; }).click(); });
    await s.page.waitForTimeout(200);
    ok(await count() === n1, "Undo of the table add");
    await s.page.click(".table-add .add-phrases >> nth=0");
    await s.page.waitForTimeout(300);
    ok(await count() === n2, "added again after Undo");
    await s.page.click(".table-add .add-phrases >> nth=0");
    await s.page.waitForTimeout(300);
    ok(await count() === n2, "a second click adds nothing");
    ok(!s.page.errs.length, "JS errors: " + s.page.errs[0]);
    await s.ctx.close();
  });

  await browser.close();
  server.close();
  console.log("\nE2E: " + passed + " ok, " + failures.length + " failed");
  if (failures.length) process.exit(1);
}

main().catch(function (e) { console.error(e); server.close(); process.exit(1); });
