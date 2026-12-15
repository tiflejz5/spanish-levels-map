// Builds the stage 14 fixture track in memory (used by tools/e2e.js and screenshot scripts). Not shipped.
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
/**
 * The fixture track tools/fixtures/track-demo/ (stage 14) in place of content/tracks.json: data/syllabus.js gets its
 * LM.TRACKS, data/pages.js its pages, data/trail.js its LM.TRAIL.tracks, and data/quizzes-demo.js its quiz.
 */
module.exports = function trackFixture() {
  const TR = require(path.join(ROOT, "tools", "build", "tracks.js"));
  const TRAIL = require(path.join(ROOT, "tools", "build", "trail.js"));
  const dir = path.join(ROOT, "tools", "fixtures", "track-demo");
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "syllabus.json"), "utf8"));
  const topics = {};
  syl.levels.forEach(function (l) { l.units.forEach(function (u) { u.topics.forEach(function (t) { topics[t.id] = t; }); }); });
  const r = TR.check(JSON.parse(fs.readFileSync(path.join(dir, "tracks.json"), "utf8")), { levels: ["A1", "A2", "B1", "B2", "C1", "C2"], categories: syl.categories, topics: topics });
  if (r.errors.length) throw new Error("track fixture: " + r.errors.join("; "));
  const pages = {}, quizzes = {};
  fs.readdirSync(path.join(dir, "pages", "demo")).forEach(function (f) { pages["demo/" + f] = fs.readFileSync(path.join(dir, "pages", "demo", f), "utf8").replace(/\r\n/g, "\n"); });
  fs.readdirSync(path.join(dir, "quizzes", "demo")).forEach(function (f) { const q = JSON.parse(fs.readFileSync(path.join(dir, "quizzes", "demo", f), "utf8")); quizzes[q.id] = q; });
  const pageIds = {};
  Object.keys(r.topics).forEach(function (id) { if (pages[r.topics[id].file]) pageIds[id] = true; });
  const tracks = TRAIL.generateTracks(r.tracks, { pages: pageIds, quizzes: quizzes, sets: {}, titles: {} });
  const read = function (f) { return fs.readFileSync(path.join(ROOT, "data", f), "utf8"); };
  return {
    "data/syllabus.js": read("syllabus.js") + "\nLM.TRACKS = " + JSON.stringify(r.tracks) + ";\n",
    "data/pages.js": read("pages.js") + "\nObject.assign(LM.PAGES.pages, " + JSON.stringify(pages) + ");\n",
    "data/trail.js": read("trail.js") + "\nLM.TRAIL.tracks = " + JSON.stringify(tracks) + ";\n",
    "data/quizzes-demo.js": "window.LM = window.LM || {};\n" + Object.keys(quizzes).map(function (id) { return "(LM.QUIZZES = LM.QUIZZES || {})[" + JSON.stringify(id) + "] = " + JSON.stringify(quizzes[id]) + ";"; }).join("\n") + "\n"
  };
};
