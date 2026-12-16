/*
 * syllabus.js — LM.syl: read access to the syllabus (spec 06 E1, E2).
 *
 * LM.SYLLABUS and LM.LEVEL_STATUS come from data/syllabus.js (generated from content/syllabus.json and
 * content/levels.json). They are the ONLY list of levels, units, categories and topics. A checklist item is a
 * topic: progress[<topic id>] = true. Nothing here is language-specific.
 *
 *   LM.LEVEL_IDS                   ["A1", …, "C2"] in syllabus order
 *   syl.levels() / level(id)       syllabus levels ({ id, land, goal, units, status })
 *   syl.status(id), isAvailable(id), availableLevels(), startLevelFor(id) (the level the trail really starts at)
 *   syl.categories()               [{ id, name }] in syllabus order; categoryName(id)
 *   syl.topics(levelId?)           topics in unit order: { id, level, unit, unitTitle, category, title, example, order, file, path }
 *   syl.topic(id)                  one topic or null
 *   syl.groups(levelId)            [{ id, name, topics }] by category, in order of first appearance on that level
 *   syl.routeOf(id)                "#/a1/verbs-gustar"; topicFromPath("a1/verbs-gustar") → topic or null
 *   syl.hasPage(id)                the topic page exists in LM.PAGES
 *   syl.wikiTarget(id)             target of a [[topic-id]] link: { href, level, title, soon } or null (unknown id)
 *   syl.stats(levelId, progress)   { done, total, percent } over the level's topics
 *   syl.countDone(progress)        ticked topics that exist in the syllabus
 *   syl.landName(levelId)          the place name of the level (syllabus "land")
 *
 * Tracks (spec 14, LM.TRACKS from content/tracks.json): scenarios are topics with ids of their own, so topic(id), routeOf,
 * topicFromPath, hasPage and wikiTarget find them too ({ …, track, level = the language level, goal, needs, procedural, set,
 * path "<track>/<slug>" }); topics(level), groups, stats and countDone stay CEFR-only.
 *   syl.tracks() / track(id)       tracks ({ id, title, goal, varietyNote, proceduralNote, levels, status, units })
 *   syl.trackTopics(id)            the scenarios of a track in order; trackOf(topicId) → track id or null
 *   syl.trackStats(id, progress)   { done, total, percent } over the track's scenarios ("I know this")
 *   syl.isTrackAvailable(id)       status "available" (a "soon" track is hidden from Home and the sidebar; its pages open)
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  let cache = null;

  function src() { return LM.SYLLABUS || { categories: {}, levels: [] }; }

  function build() {
    const s = src();
    const byId = {};
    const all = [];
    const byLevel = {};
    let order = 0;
    (s.levels || []).forEach(function (level) {
      byLevel[level.id] = [];
      (level.units || []).forEach(function (unit) {
        (unit.topics || []).forEach(function (t) {
          const m = /^([a-z][0-9])-(.+)$/.exec(t.id);
          const path = m ? m[1] + "/" + m[2] : t.id;
          const topic = {
            id: t.id, level: level.id, unit: unit.id, unitTitle: unit.title, category: t.category,
            title: t.title, example: t.example || "", order: order++, path: path, file: path + ".md"
          };
          byId[t.id] = topic;
          all.push(topic);
          byLevel[level.id].push(topic);
        });
      });
    });
    const byTrack = {};
    (LM.TRACKS || []).forEach(function (track) {
      byTrack[track.id] = [];
      (track.units || []).forEach(function (unit) {
        (unit.topics || []).forEach(function (t) {
          if (byId[t.id]) return;
          const slug = t.id.indexOf(track.id + "-") === 0 ? t.id.slice(track.id.length + 1) : t.id;
          const topic = {
            id: t.id, track: track.id, level: t.level, unit: unit.id, unitTitle: unit.title, category: t.category, title: t.title,
            goal: t.goal || "", needs: (t.needs || []).slice(), procedural: t.procedural === true, set: t.set === true,
            example: "", order: order++, path: track.id + "/" + slug, file: track.id + "/" + slug + ".md"
          };
          byId[t.id] = topic;
          byTrack[track.id].push(topic);
        });
      });
    });
    return { byId: byId, all: all, byLevel: byLevel, byTrack: byTrack };
  }

  function c() { return cache || (cache = build()); }

  function levels() { return src().levels || []; }
  function level(id) { return levels().find(function (l) { return l.id === id; }) || null; }
  function status(id) {
    const st = LM.LEVEL_STATUS && LM.LEVEL_STATUS[id];
    return st === "available" ? "available" : "soon";
  }
  function isAvailable(id) { return status(id) === "available"; }
  function availableLevels() { return LM.LEVEL_IDS.filter(isAvailable); }
  /** Where the trail really starts for a wanted start level: that level when available, else the highest available
   *  level below it, else the first available level (spec 06 E1: a placement result may be a "soon" level). */
  function startLevelFor(id) {
    const avail = availableLevels();
    if (isAvailable(id)) return id;
    const below = avail.filter(function (l) { return LM.LEVEL_IDS.indexOf(l) < LM.LEVEL_IDS.indexOf(id); });
    return below.length ? below[below.length - 1] : (avail[0] || LM.LEVEL_IDS[0]);
  }

  function categories() {
    const cats = src().categories || {};
    return Object.keys(cats).map(function (id) { return { id: id, name: cats[id] }; });
  }
  function categoryName(id) { return (src().categories || {})[id] || id; }

  function topics(levelId) { return levelId ? (c().byLevel[levelId] || []) : c().all; }
  function topic(id) { return c().byId[id] || null; }

  function groups(levelId) {
    const out = [];
    const at = {};
    topics(levelId).forEach(function (t) {
      if (!(t.category in at)) { at[t.category] = out.length; out.push({ id: t.category, name: categoryName(t.category), topics: [] }); }
      out[at[t.category]].topics.push(t);
    });
    return out;
  }

  function routeOf(id) { const t = topic(id); return t ? "#/" + t.path : null; }
  function topicFromPath(path) {
    const p = String(path || "").toLowerCase().replace(/^\/+|\/+$/g, "");
    const id = Object.keys(c().byId).find(function (k) { return c().byId[k].path === p; });
    return id ? c().byId[id] : null;
  }

  function hasPage(id) {
    const t = topic(id);
    return !!(t && LM.PAGES && LM.PAGES.pages && LM.PAGES.pages[t.file]);
  }

  /**
   * Target of a [[topic-id]] link in Markdown. A topic whose page exists → { href: "#/a1/verbs-gustar",
   * level, title, soon: false }, also in a "soon" level (its pages open while the level is being written).
   * A syllabus topic with no page yet → { href: null, level, title, soon: true } (shown as a non-link chip).
   * Unknown id → null.
   * title is the syllabus title; the caller may swap in the page title.
   */
  function wikiTarget(id) {
    const t = topic(id);
    if (!t) return null;
    const live = hasPage(id);
    const out = { href: live ? "#/" + t.path : null, level: t.level, title: t.title, soon: !live };
    if (t.track) out.track = t.track;
    return out;
  }

  function stats(levelId, progress) {
    const list = topics(levelId);
    const done = list.filter(function (t) { return progress && progress[t.id] === true; }).length;
    return { done: done, total: list.length, percent: list.length ? Math.round((done / list.length) * 100) : 0 };
  }

  function countDone(progress) {
    if (!progress) return 0;
    return c().all.filter(function (t) { return progress[t.id] === true; }).length;
  }

  function tracks() { return LM.TRACKS || []; }
  function track(id) { return tracks().find(function (t) { return t.id === id; }) || null; }
  function trackTopics(id) { return c().byTrack[id] || []; }
  function trackOf(topicId) { const t = topic(topicId); return t && t.track ? t.track : null; }
  function trackStats(id, progress) {
    const list = trackTopics(id);
    const done = list.filter(function (t) { return progress && progress[t.id] === true; }).length;
    return { done: done, total: list.length, percent: list.length ? Math.round((done / list.length) * 100) : 0 };
  }
  function isTrackAvailable(id) { const t = track(id); return !!(t && t.status === "available"); }

  function landName(levelId) { const l = level(levelId); return l && l.land ? l.land : ""; }

  /** Tests only: forget the derived lists (after swapping LM.SYLLABUS). */
  function reset() { cache = null; LM.LEVEL_IDS = levels().map(function (l) { return l.id; }); }

  LM.LEVEL_IDS = levels().map(function (l) { return l.id; });

  LM.syl = {
    levels: levels, level: level, status: status, isAvailable: isAvailable, availableLevels: availableLevels, startLevelFor: startLevelFor,
    categories: categories, categoryName: categoryName, topics: topics, topic: topic, groups: groups,
    routeOf: routeOf, topicFromPath: topicFromPath, hasPage: hasPage, wikiTarget: wikiTarget, stats: stats, countDone: countDone,
    landName: landName, reset: reset,
    tracks: tracks, track: track, trackTopics: trackTopics, trackOf: trackOf, trackStats: trackStats, isTrackAvailable: isTrackAvailable
  };
})(window.LM);
