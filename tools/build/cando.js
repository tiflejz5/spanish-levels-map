/*
 * cando.js — "I can…" statements (stage 12): content/can-do.json → data/can-do.js   LM.CANDO = { groups }  (small, at start)
 *
 * Source: { version: 1, groups: [ { id: <level id> | <track id>, track?: true, title?, statements: [ { id, text, links } ] } ] }
 *   - a group is a syllabus level (A1…) or a track (track: true, with a title, e.g. the scenario track of spec 14);
 *   - 8–12 statements per group; a statement id is a storage key (slm.cando), so it is frozen once released;
 *   - text starts with "I can ", has no final full stop, at most 90 characters; ids and texts are unique;
 *   - links: 1–4 different ids of syllabus topics (= trail stops); a link of another level than its group is a warning;
 *   - every unit of a level that has a group is covered by at least one statement (spec of stage 12: A1–B2).
 * check() is pure (tools/tests.js); build() reports its errors and warnings through ctx.
 */
"use strict";

const C = require("./common");

const VERSION = 1;
const MIN = 8, MAX = 12, MAX_LINKS = 4, MAX_TEXT = 90;
const ID = /^[a-z0-9][a-z0-9-]{2,60}$/;
const OPENING = "I can ";

/**
 * Checks a can-do source against the syllabus. env = { topics: { id: { level, unit } }, syllabus: { levels: [ { id, units } ] },
 * min?, max? }. Returns { errors: [text], warnings: [text] }.
 */
function check(data, env) {
  const errors = [], warnings = [];
  const min = env.min || MIN, max = env.max || MAX;
  if (!data || data.version !== VERSION) errors.push("can-do.json needs \"version\": " + VERSION);
  if (!data || !Array.isArray(data.groups)) { errors.push("can-do.json needs a \"groups\" list"); return { errors: errors, warnings: warnings }; }
  const levels = {};
  (env.syllabus.levels || []).forEach(function (l) { levels[l.id] = l; });
  const ids = {}, texts = {}, groups = {};
  data.groups.forEach(function (g, gi) {
    const gid = g && g.id;
    const where = "can-do group " + (gid || "#" + (gi + 1));
    if (typeof gid !== "string" || (!levels[gid] && !(g.track === true && ID.test(gid)))) {
      errors.push(where + ": the id must be a syllabus level or a track (\"track\": true)");
      return;
    }
    if (groups[gid]) errors.push(where + ": duplicate group");
    groups[gid] = g;
    if (g.track === true && (typeof g.title !== "string" || !g.title.trim())) errors.push(where + ": a track needs a title");
    const list = Array.isArray(g.statements) ? g.statements : [];
    if (list.length < min || list.length > max) errors.push(where + ": " + min + "–" + max + " statements expected, found " + list.length);
    list.forEach(function (s, si) {
      const at = where + ", statement " + (s && s.id ? s.id : "#" + (si + 1));
      if (!s || typeof s !== "object") { errors.push(at + ": not an object"); return; }
      if (typeof s.id !== "string" || !ID.test(s.id)) errors.push(at + ": the id must be lower-case letters, digits and hyphens");
      else if (ids[s.id]) errors.push(at + ": duplicate id " + s.id);
      else ids[s.id] = true;
      const text = typeof s.text === "string" ? s.text : "";
      if (text.indexOf(OPENING) !== 0) errors.push(at + ": the text must start with \"" + OPENING + "\"");
      if (/\.\s*$/.test(text)) errors.push(at + ": no final full stop");
      if (text.length > MAX_TEXT) errors.push(at + ": at most " + MAX_TEXT + " characters");
      const key = text.trim().toLowerCase();
      if (key && texts[key]) errors.push(at + ": duplicate text");
      texts[key] = true;
      const links = Array.isArray(s.links) ? s.links : [];
      if (links.length < 1 || links.length > MAX_LINKS) errors.push(at + ": 1–" + MAX_LINKS + " links expected");
      const seen = {};
      links.forEach(function (id) {
        if (seen[id]) { errors.push(at + ": links " + id + " twice"); return; }
        seen[id] = true;
        const t = env.topics[id];
        if (!t) { errors.push(at + ": unknown topic or scenario id " + id); return; }
        if (levels[gid] && t.level !== gid) warnings.push(at + ": links " + id + " of level " + t.level);
      });
    });
  });
  // Coverage: every unit of a level with a group
  Object.keys(groups).forEach(function (gid) {
    const level = levels[gid];
    if (!level) return;
    const covered = {};
    (groups[gid].statements || []).forEach(function (s) {
      (s && Array.isArray(s.links) ? s.links : []).forEach(function (id) { if (env.topics[id]) covered[env.topics[id].unit] = true; });
    });
    (level.units || []).forEach(function (u) { if (!covered[u.id]) errors.push("can-do group " + gid + ": unit " + u.id + " (" + (u.title || "") + ") is not covered by any statement"); });
  });
  return { errors: errors, warnings: warnings };
}

function build(ctx) {
  const file = C.path.join(C.CONTENT, "can-do.json");
  if (!C.exists(file)) { ctx.log("Can-do: none yet (content/can-do.json)"); return; }
  const data = C.readJson(file);
  const r = check(data, { topics: ctx.allTopics || ctx.topics, syllabus: ctx.syllabus });
  r.errors.forEach(ctx.error);
  r.warnings.forEach(ctx.warn);
  if (r.errors.length) return;
  const groups = data.groups.map(function (g) {
    return {
      id: g.id, track: g.track === true, title: g.track === true ? g.title : null,
      statements: g.statements.map(function (s) { return { id: s.id, text: s.text.trim(), links: s.links.slice() }; })
    };
  });
  C.writeData("can-do.js", "content/can-do.json", C.assign("CANDO", { version: VERSION, groups: groups }));
  const n = groups.reduce(function (a, g) { return a + g.statements.length; }, 0);
  ctx.log("Can-do: " + groups.length + " groups, " + n + " statements");
}

module.exports = { build: build, check: check, MIN: MIN, MAX: MAX };
