/*
 * quizzes.js — trail stop quizzes (quiz part of the reference trail builder).
 *
 *   content/quizzes/<level>/<topic id>.json → data/quizzes-<level>.js   LM.QUIZZES[<topic id>] = quiz   (lazy)
 *   content/quizzes/<track>/<scenario id>.json → data/quizzes-<track>.js (spec 14: "track" = the track id, "level" = the scenario level)
 *
 * The trail itself (data/trail.js) is generated from the syllabus by tools/build/trail.js (spec 06 E9).
 */
"use strict";

const C = require("./common");

function build(ctx) {
  const dir = C.path.join(C.CONTENT, "quizzes");
  let total = 0;
  const done = [];
  ctx.quizzes = {};
  C.listDirs(dir).forEach(function (lvl) {
    const L = lvl.toUpperCase();
    const track = (ctx.tracks || []).find(function (t) { return t.id === lvl; });
    if (C.LEVELS.indexOf(L) === -1 && !track) { ctx.warn("quizzes/" + lvl + ": not a level or track folder (skipped)"); return; }
    const lines = [];
    C.listFiles(C.path.join(dir, lvl), /\.json$/).forEach(function (f) {
      const q = C.readJson(C.path.join(dir, lvl, f));
      const id = f.replace(/\.json$/, "");
      if (q.id !== id) ctx.error("quizzes/" + lvl + "/" + f + ": id " + q.id + " ≠ file name");
      const t = (ctx.allTopics || ctx.topics)[q.topic];
      if (!t) ctx.error("quizzes/" + lvl + "/" + f + ": unknown topic " + q.topic);
      else if (track && t.track !== track.id) ctx.error("quizzes/" + lvl + "/" + f + ": not a scenario of track " + track.id);
      else if (track && (q.track !== track.id || q.level !== t.level)) ctx.error("quizzes/" + lvl + "/" + f + ": needs \"track\": \"" + track.id + "\" and \"level\": \"" + t.level + "\"");
      else if (!track && t.level !== L) ctx.error("quizzes/" + lvl + "/" + f + ": topic of level " + t.level);
      else if (!track && t.track) ctx.error("quizzes/" + lvl + "/" + f + ": a scenario quiz belongs in quizzes/" + t.track);
      lines.push(C.assignKey("QUIZZES", q.id, q));
      ctx.quizzes[q.id] = true;
      total++;
    });
    if (lines.length) { C.writeData("quizzes-" + lvl + ".js", "content/quizzes/" + lvl + "/*.json", lines.join("\n")); done.push(track ? lvl : L); }
  });
  ctx.log("Quizzes: " + total + (done.length ? " (" + done.join(", ") + ")" : ""));
}

module.exports = { build: build };
