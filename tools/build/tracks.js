/*
 * tracks.js — tracks next to the CEFR syllabus (spec 14 §1.3): content/tracks.json → LM.TRACKS in data/syllabus.js.
 *
 * A track (e.g. a "life abroad" track) is a list of practical scenarios grouped in units; it is not a level. Its scenarios
 * are topics with ids of their own (`<track>-<slug>`): pages, quizzes, sets, "I know this" and trail stops key by them,
 * so no new storage key is needed. CEFR levels, lands, placement and final tests do not change.
 *
 * Source: { version: 1, tracks: [ { id, title, goal, variety?, varietyNote?, proceduralNote?, levels: ["A1", …],
 *           status: "available" | "soon", units: [ { id: "<track>-u<n>", title, topics: [
 *             { id: "<track>-<slug>", category, level, title, goal: "You can …", needs: [<syllabus topic id>…],
 *               procedural: bool, set: bool } ] } ] } ] }
 *
 *   check(raw, env)     pure (tools/tests.js): env = { levels: [ids], categories: { id: name }, topics: { <syllabus id>: … } }
 *                       → { errors, warnings, tracks, topics: { <scenario id>: { id, track, level, unit, unitTitle, category,
 *                       title, goal, needs, procedural, set, order, path, file } } }
 *   load(ctx)           reads content/tracks.json (optional) → ctx.tracks, ctx.trackTopics, ctx.allTopics (syllabus + tracks)
 *   page(track, slug)   "spain/flat-viewing" style path of a scenario page (pages/<track>/<slug>.md)
 *   checkPage(...)      the track rules of a scenario page (spec 14 §5.3), used by tools/validate-content.js
 */
"use strict";

const C = require("./common");

const VERSION = 1;
const STATUSES = ["available", "soon"];
// Routes of the app a track id may not take (spec 14 §1.3)
const RESERVED = ["today", "trail", "review", "practice", "lab", "writing", "stats", "notes", "exams", "placement", "search", "home"];
const TRACK_ID = /^[a-z]{3,12}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GOAL_START = "You can ";
const GOAL_MAX = 140, SLUG_MAX = 40, NEEDS_MAX = 3;

function str(x) { return typeof x === "string" ? x.trim() : ""; }

function check(raw, env) {
  const errors = [], warnings = [];
  const out = { errors: errors, warnings: warnings, tracks: [], topics: {} };
  if (!raw || raw.version !== VERSION) errors.push("tracks.json needs \"version\": " + VERSION);
  if (!raw || !Array.isArray(raw.tracks)) { errors.push("tracks.json needs a \"tracks\" list"); return out; }
  const levelIds = env.levels || [];
  const lower = levelIds.map(function (l) { return l.toLowerCase(); });
  const seenTrack = {};
  let order = 0;
  raw.tracks.forEach(function (t, ti) {
    const tid = t && t.id;
    const at = "tracks.json track " + (tid || "#" + (ti + 1));
    if (typeof tid !== "string" || !TRACK_ID.test(tid)) { errors.push(at + ": the id must be 3–12 lower-case letters"); return; }
    if (lower.indexOf(tid) !== -1 || RESERVED.indexOf(tid) !== -1) { errors.push(at + ": the id is a level id or a reserved route"); return; }
    if (seenTrack[tid]) errors.push(at + ": duplicate track");
    seenTrack[tid] = true;
    if (!str(t.title)) errors.push(at + ": no title");
    if (!str(t.goal)) errors.push(at + ": no goal");
    const status = STATUSES.indexOf(t.status) !== -1 ? t.status : null;
    if (!status) errors.push(at + ": status must be available or soon");
    const levels = Array.isArray(t.levels) ? t.levels : [];
    if (!levels.length || levels.some(function (l) { return levelIds.indexOf(l) === -1; })) errors.push(at + ": levels must list syllabus levels");
    const units = Array.isArray(t.units) ? t.units : [];
    if (!units.length) errors.push(at + ": no units");
    let anyProcedural = false;
    const track = {
      id: tid, title: str(t.title), goal: str(t.goal), variety: str(t.variety), varietyNote: str(t.varietyNote),
      proceduralNote: str(t.proceduralNote), levels: levels.slice(), status: status || "soon", units: []
    };
    units.forEach(function (u, ui) {
      const uat = at + ", unit " + (u && u.id ? u.id : "#" + (ui + 1));
      const want = tid + "-u" + (ui + 1);
      if (!u || u.id !== want) errors.push(uat + ": the id must be " + want);
      if (!u || !str(u.title)) errors.push(uat + ": no title");
      const unit = { id: want, title: u ? str(u.title) : "", topics: [] };
      ((u && u.topics) || []).forEach(function (s, si) {
        const sid = s && s.id;
        const sat = uat + ", scenario " + (sid || "#" + (si + 1));
        const slug = typeof sid === "string" && sid.indexOf(tid + "-") === 0 ? sid.slice(tid.length + 1) : "";
        if (!slug || !SLUG.test(slug) || slug.length > SLUG_MAX) { errors.push(sat + ": the id must be " + tid + "-<slug> (kebab case, slug at most " + SLUG_MAX + " characters)"); return; }
        if (env.topics[sid] || out.topics[sid]) { errors.push(sat + ": duplicate id (syllabus and tracks share one id space)"); return; }
        if (!env.categories || !env.categories[s.category]) errors.push(sat + ": unknown category " + s.category);
        if (levels.indexOf(s.level) === -1) errors.push(sat + ": level must be one of " + levels.join(", "));
        if (!str(s.title)) errors.push(sat + ": no title");
        const goal = str(s.goal);
        if (goal.indexOf(GOAL_START) !== 0 || goal.length > GOAL_MAX) errors.push(sat + ": goal must start with \"" + GOAL_START + "\" and be at most " + GOAL_MAX + " characters");
        const needs = Array.isArray(s.needs) ? s.needs : [];
        if (needs.length > NEEDS_MAX) errors.push(sat + ": at most " + NEEDS_MAX + " needs");
        needs.forEach(function (n) { if (!env.topics[n]) errors.push(sat + ": needs " + n + ", which is not a syllabus topic"); });
        if (typeof s.procedural !== "boolean" || typeof s.set !== "boolean") errors.push(sat + ": procedural and set must be true or false");
        if (s.procedural === true) anyProcedural = true;
        const topic = {
          id: sid, track: tid, level: s.level, unit: want, unitTitle: unit.title, category: s.category, title: str(s.title), goal: goal,
          needs: needs.slice(0, NEEDS_MAX), procedural: s.procedural === true, set: s.set === true, order: order++,
          path: tid + "/" + slug, file: tid + "/" + slug + ".md"
        };
        out.topics[sid] = topic;
        unit.topics.push({ id: sid, category: s.category, level: s.level, title: topic.title, goal: goal, needs: topic.needs, procedural: topic.procedural, set: topic.set });
      });
      if (!unit.topics.length) errors.push(uat + ": no scenarios");
      track.units.push(unit);
    });
    if (anyProcedural && !track.proceduralNote) errors.push(at + ": procedural scenarios need a proceduralNote");
    out.tracks.push(track);
  });
  return out;
}

function load(ctx) {
  const file = C.path.join(C.CONTENT, "tracks.json");
  ctx.tracks = [];
  ctx.trackTopics = {};
  if (C.exists(file)) {
    const r = check(C.readJson(file), { levels: C.LEVELS, categories: ctx.syllabus.categories, topics: ctx.topics });
    r.errors.forEach(ctx.error);
    r.warnings.forEach(ctx.warn);
    ctx.tracks = r.tracks;
    ctx.trackTopics = r.topics;
  }
  ctx.allTopics = Object.assign({}, ctx.topics, ctx.trackTopics);
}

/**
 * Track rules of a scenario page (spec 14 §3.1, §4, §5.3). body = the Markdown after the front matter.
 * Returns { errors, warnings } (texts without the file name).
 */
function checkPage(body, topic, track, opts) {
  const errors = [], warnings = [];
  opts = opts || {};
  const heads = [];
  body.replace(/^## (.+?)\s*$/gm, function (x, h) { heads.push(h); return x; });
  if (heads.indexOf("Culture note") === -1) errors.push("a track page needs a \"## Culture note\" section");
  // The introduction: the text between the # title and the first ## section
  const intro = (/(?:^|\n)# [^\n]+\n([\s\S]*?)(?=\n## |(?![\s\S]))/.exec(body) || [, ""])[1];
  if (track.varietyNote && intro.indexOf(track.varietyNote) === -1) warnings.push("the introduction should say \"" + track.varietyNote + "\"");
  const note = track.proceduralNote ? "> " + track.proceduralNote : "";
  const lines = note ? body.split("\n").filter(function (l) { return l.trim() === note; }).length : 0;
  if (topic.procedural) {
    if (lines !== 1) errors.push("a procedural page needs exactly one line \"" + note + "\" (found " + lines + ")");
    else if (intro.split("\n").map(function (l) { return l.trim(); }).filter(Boolean).slice(-1)[0] !== note) errors.push("the line \"" + note + "\" must close the introduction");
    // numbers that look like facts (money, durations, clock times) outside the dialogue: the reviewer decides
    const noDialogue = body.replace(/\n## Dialogue\n[\s\S]*?(?=\n## |(?![\s\S]))/, "\n");
    const facts = noDialogue.match(opts.factPattern || /\d+(?:[.,]\d+)?\s*(?:€|euros?\b|days?\b|weeks?\b|months?\b|hours?\b)|\b\d{1,2}[:.]\d{2}\b/gi) || [];
    if (facts.length) warnings.push("numbers outside the dialogue (" + facts.slice(0, 3).join(", ") + "): prices, deadlines and times are not stated as facts");
  } else if (lines) errors.push("the line \"" + note + "\" belongs only on procedural pages");
  return { errors: errors, warnings: warnings };
}

module.exports = { VERSION: VERSION, RESERVED: RESERVED, check: check, load: load, checkPage: checkPage };
