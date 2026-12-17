# Spanish Levels Map

**Your map of Spanish, A1–C2, explained in English.**

A static web app for learning Spanish from A1 to C2 with every explanation in English. For each level it lists what you need to know (the syllabus), explains each topic with examples, and lets you practice. Every topic page starts with something to do: "Start here" gives 5–7 of the page's sentences to listen to and repeat aloud (with an optional recording to compare), dialogues play in two voices with the current line highlighted, "Listen & repeat" reads a topic, a deck or today's cards hands-free, and one button adds a table's phrases to your flashcards. Then: four-question quizzes on a trail, exercise sets, flashcards with spaced repetition, a mistake log that brings errors back, a placement test, final tests per level and a Tense & Mood Lab. You tick off what you know and see your way to the top.

No accounts, no tracking, no server: progress is stored only in your browser (export / import as a JSON file).

The engine is a port of `english-levels-map` (the owner's Polish app for learning English). Everything that is about Spanish lives in `js/lang.js`, `js/config.js` and `content/`, so the engine can be copied for another language from the tag `engine-v1`.

## Status

| Level | Place | Status |
|---|---|---|
| A1 | Madrid | available: all 26 topics, summary, cheat sheet, final test |
| A2 | Toledo | available: all 26 topics, summary, cheat sheet, final test |
| B1 | Valencia | available: all 25 topics, summary, cheat sheet, final test |
| B2 | Sevilla | available: all 23 topics, summary, cheat sheet, final test |
| C1 | Granada | being written: all 18 topics written (pages, quizzes, exercise sets); the summary, cheat sheet and final test are still to come |
| C2 | Picos de Europa | coming soon (the topics are visible) |
| Life in Spain | track (spec 14) | available: all 22 scenarios in 5 units (Spain Spanish, A1–A2) |

Content: 130 topics in `content/syllabus.json`.

- A1: 26 topic pages, 26 trail quizzes (104 items), 19 exercise sets (190 items), 5 unit reviews, a level summary, a cheat sheet, a final-test pool of 30 items.
- A2: 26 topic pages, 26 trail quizzes (104 items), 16 exercise sets (160 items), 5 unit reviews and 2 thematic mixes, a level summary, a cheat sheet, a final-test pool of 30 items.
- B1: 25 topic pages, 25 trail quizzes (100 items), 15 exercise sets (150 items), 5 unit reviews and 2 thematic mixes, a level summary, a cheat sheet, a final-test pool of 30 items.
- B2: 23 topic pages, 23 trail quizzes (92 items), 18 exercise sets (170 items), 5 unit reviews and 2 thematic mixes, a level summary, a cheat sheet, a final-test pool of 30 items.
- C1: 18 topic pages, 18 trail quizzes (72 items), 18 exercise sets (162 items), 4 unit reviews; no summary, cheat sheet or final test yet.
- Life in Spain: 22 scenario pages, 22 quizzes (88 items), 14 exercise sets (140 items), 5 unit reviews.
- Flashcards: 25 decks, 809 cards: 4 A1, 4 A2, 3 B1 and 3 B2 vocabulary decks (30 cards each) and the form decks verbs-core-100 (100), verbs-preterite-irregular (40), ser-estar (40), verbs-stem-changing (30), por-para (30), verbs-like-gustar (24), subjunctive-triggers (40), false-friends (30), connectors (20 of 30, B1–B2 part), verbs-with-prepositions (20 of 30, B1–B2 part) and idioms (15 of 30, B2 part).
- Placement test: 60 questions (10 per level). Lab: 16 cards, 6 contrast cards, 4 decision trees.
- Writing: a phrase bank of 157 phrases in 15 groups (B1–C1).
- "I can…" statements: 60 (12 per level A1–B2 and 12 for Life in Spain), each linked to the topics or scenarios that teach it.

## Run it

Nothing to install and no build step to *run* the app:

- **From disk:** double-click `index.html` (works from `file://`).
- **Local server** (recommended while editing): `python -m http.server 8765`, then open `http://localhost:8765/`.
- **GitHub Pages:** serve `main` from the repository root; the app works under a path such as `/spanish-levels-map/`.

Node (18+) is only needed to regenerate `data/` from `content/` and to run the checks.

## Commands

```
npm run build          # validate, then generate data/*.js and the search index
npm run build -- --bump   # also raise the version stamp (?v=) in index.html, js/config.js, package.json
npm run validate       # every validator (content, exercises, build checks)
npm test               # unit tests of the pure logic (no DOM)
npm run check:lang     # fails on Polish text, or on Spanish facts outside js/lang.js, js/config.js and content/
npm run contrast       # WCAG contrast of every token pair, both themes
npm run e2e            # browser tests (skipped when playwright-core or a Chromium browser is missing)
npm run assets         # copy fonts, Lucide icons and GSAP from node_modules into assets/ (after npm install)
```

`npm run e2e` needs `playwright-core` (for example `npm i --no-save playwright-core`, or `NODE_PATH` pointing at a copy) and Chrome, Edge or a Playwright Chromium (`CHROME_PATH` may name it). Helpers: `node tools/strip-keys.js <files>` prints items without the answer key (for the solver review of spec 10), `python docs/plan/scripts/validate_plan.py content` is the reference validator.

## Architecture

- Plain `<script defer src>` files, one global `window.LM`, no modules, no `fetch()`, no framework, no CDN. Big data files load on demand with `LM.loadModule()` (a `<script>` tag, so `file://` works).
- `content/` holds the **sources** (JSON and Markdown); `tools/build.js` turns them into `data/*.js` (committed, never edited by hand).
- DOM is built with `LM.utils.el`; user text goes in through `textContent` / `value`, never `innerHTML`.
- Language layer: `LM.APP` (`js/config.js`: names, storage prefix, voices with the "Test voice" sentence and the steps to add a voice per system, characters, report links) and `LM.lang` (`js/lang.js`: answer normalisation, accents, near-miss hints, folding for search). Every other file reads language facts from them.
- Design system: [`DESIGN.md`](DESIGN.md) (tokens, components, light and dark themes, accessibility).
- Plan and specs: [`docs/plan/00-READ-ME.md`](docs/plan/00-READ-ME.md).

```
index.html            app shell
css/                  style.css (tokens at the top), print.css
js/                   one file per feature; *-logic.js files are pure and unit-tested
assets/               fonts, icons, place symbols (assets/lands.js), GSAP (copied by npm run assets)
content/              SOURCES (see below)
data/                 GENERATED by npm run build
tools/                build/ (one module per data kind), validators, tests, e2e, contrast, check-lang, strip-keys
tools/fixtures/       test data; tools/fixtures/lang/ holds the language-dependent fixtures (spec 09)
docs/plan/            specs, syllabus, gold-standard examples, prompts
```

## Routes

| Route | View |
|---|---|
| `#/` | home |
| `#/today` | Today |
| `#/today/session` | the daily session: reviews, the next stop's key sentences, its quiz (or a weak-spots set) |
| `#/trail` | the trail across the six places |
| `#/a1` … `#/c2` | level page |
| `#/a1/<category>-<slug>` | topic page (the topic id without the level prefix) |
| `#/a1/test`, `#/a1/cheatsheet` | final test and cheat sheet of a level |
| `#/placement` | placement test |
| `#/review`, `#/review/decks[/…]`, `#/review/mistakes`, `#/review/words`, `#/review/session` | flashcards, mistake log, My words, review session |
| `#/review/listen[?topic=<id>\|deck=<id>\|due=1]` | Listen & repeat: a hands-free queue of sentences |
| `#/practice`, `#/practice/set/<id>`, `#/practice/mix/<id>`, `#/practice/session`, `#/practice/weak[/<topic>]` | practice |
| `#/lab`, `#/lab/<card>`, `#/lab/contrasts`, `#/lab/contrast/<id>`, `#/lab/pick[/<tree>]`, `#/lab/compare[/<a>/<b>]` | Tense & Mood Lab |
| `#/writing`, `#/writing/models/<exam>/<id>`, `#/writing/phrases[/<group>]` | writing |
| `#/stats`, `#/notes` | stats, my notes |
| `#/stats/can-do` | "What you can do": every "I can…" statement by level, reached ones first, ticks by hand |
| `#/stats/badges` | badges: earned ones with their date, the others with how to earn them (stage 25) |
| `#/exams/<exam id>[/…]` | exams from the registry (empty until the exams stage) |
| `#/<track id>`, `#/<track id>/<slug>` | a track next to the levels (spec 14, e.g. Life in Spain): its page with units and progress, a scenario page; ids come from `content/tracks.json` |

## Storage

Every key starts with `slm.` (`LM.APP.storagePrefix`); every access is wrapped in `try/catch`. All the owner's apps share one origin on GitHub Pages, so other prefixes (`elm_*`, `elm.`) are never read or written. The registry in `js/profile-data.js` (`LM.storage.REGISTRY`) lists every key; export, import, reset and profile deletion walk it, and a unit test checks that each key is covered.

| Key | Scope | Content |
|---|---|---|
| `slm.theme` | device | `auto` / `light` / `dark` |
| `slm.sidebar` | device | `{ version, pinned }` |
| `slm.ui` | device | the selected level (reset clears it) |
| `slm.search-recent` | device | recent searches |
| `slm.profiles` | app | profiles, active profile, "I know this" progress per topic id |
| `slm.journal`, `slm.activity`, `slm.placement`, `slm.celebrated`, `slm.exercises`, `slm.attempts`, `slm.autojournal`, `slm.prefs`, `slm.notes`, `slm.exams`, `slm.speaking`, `slm.finals`, `slm.phrases`, `slm.cando`, `slm.studytime`, `slm.motivation` | all profiles | `{ version, profiles: { <id>: … } }`: mistake log, study days, placement result, milestones, set scores, answer log, automatic log entries, learning settings (also `slowSpeech`, the "Slower" choice, `dailySource` — the daily session's stop from the course, a track or both in turn —, the goal name and date, the weekly target, focus mode and the day of the last full Today intro), notes, exam dates and pins, speaking attempts, final tests, favorite phrases, "I can…" statements ticked or unticked by hand and the day each was first reached, active study time in seconds per day and kind (topic, quiz, practice, review, scenario, lab; stage 22), XP events, awarded stops, the daily-goal days, earned badges with their dates and the last closed week summary (stages 23, 25 and 27; minute and flashcard XP are derived, not stored); the learning settings also hold `motivation` (the XP / streak / badges switch), `dailyMinutes`, and (stage 24) `planScope` (levels and tracks to finish before the date; null = the default) and `studyDays` |
| `slm.cards.<profile id>`, `slm.trail.<profile id>` | one profile | flashcard state and decks; trail stops (`at` = when a stop was first passed, used by the weekly target) |

The first visit creates a profile named "Me" silently (no profile wall); more profiles can be added from the profile menu. New preference fields are read with defaults at runtime (focus mode on, 5 stops a week), so the schemas stay at version 1. The backup file is `spanish-levels-map-YYYY-MM-DD.json`; a file from another app is refused with a message. Schemas start at version 1 (no migrations). Without storage (private mode) a banner warns and the app works until the tab closes.

## Content and data formats

The full model is in [`docs/plan/spec/07-content-model.md`](docs/plan/spec/07-content-model.md); gold-standard samples in `docs/plan/examples/`. Content is original: nothing is copied from textbooks, exam papers or other sites.

| Source | Format | Generated |
|---|---|---|
| `syllabus.json` | levels → units → topics (`id`, `title`, `category`, `examples`); **ids are frozen** | `data/syllabus.js`, `data/trail.js` |
| `levels.json` | `{ "levels": { "A1": "available" \| "soon", … } }` | level status everywhere (spec 06 E1) |
| `home.md` | Markdown with front matter; the "Levels at a glance" table links levels and its Status column follows `levels.json` | `data/pages.js` |
| `pages/<level>/<category>-<slug>.md` | front matter (`id`, `level`, `category`, `title`, `summary`) and fixed `##` sections per category | `data/pages.js` |
| `summaries/<level>.md`, `cheatsheets/<level>.md` | fixed sections; the cheat sheet fits one A4 / Letter page | `data/pages.js` |
| `quizzes/<level>/<topic id>.json` | 4 multiple-choice items (one may be a gap-fill), `passScore` 3 | `data/quizzes-<level>.js` |
| `exercises/<set id>.json`, `topics.json`, `mixes.json` | 10 items of at least four types (multiple-choice, reorder, find-error, short-answer, gap-fill, match, transformation, translate, dictation, paradigm) | `data/sets/*.js`, `data/sets-index.js` |
| `tests/placement.json`, `tests/final-<level>.json` | placement: 10 questions per level; final test: 30 items, draw 20, pass 80 % | `data/placement.js`, `data/final-<level>.js` |
| `decks/index.json`, `decks/<deck id>.json` | `typed` and `cloze` cards | `data/decks-index.js`, `data/decks/*.js` |
| `lab/cards.json`, `lab/contrasts.json`, `lab/trees.json` | grid axes and cards (formation rows, uses, timeline scenes, traps, contrasts); contrast cards (two sides of rules, 4-item quiz); decision trees (nodes, options, results) | `data/lab.js` |
| `writing/phrases.json`, `exams/registry.json` | phrase bank; exam registry | `data/…` |
| `tracks.json` | tracks next to the syllabus (spec 14): `id`, `title`, `goal`, `varietyNote`, `proceduralNote`, `levels`, `status` (`available` / `soon`), units `<track>-u<n>` of scenarios `<track>-<slug>` (`category`, `level`, `title`, `goal` "You can …", `needs` ≤ 3 syllabus ids, `procedural`, `set`); **ids are frozen**. Scenario pages in `pages/<track>/<slug>.md`, quizzes in `quizzes/<track>/`, sets `<scenario id>-1` | `LM.TRACKS` in `data/syllabus.js`, `LM.TRAIL.tracks`, `data/quizzes-<track>.js` |
| `can-do.json` | "I can…" statements: groups per level (and tracks with `track: true`), 8–12 statements each, `id` (frozen: a storage key), `text` (starts with "I can "), `links` (1–4 topic or scenario ids); every unit of a level with a group must be covered | `data/can-do.js` |

All validators run in `npm run build`; `npm run validate` adds the content rules of spec 06 E11 (answers, accents, gender and region notes, one correct option, charset).

### Add a topic page

1. Find the topic in `content/syllabus.json` (the id is fixed, e.g. `a1-verbs-ser`).
2. Write `content/pages/a1/verbs-ser.md` with the front matter and the sections of its category (spec 07 §1).
3. Write the trail quiz `content/quizzes/a1/a1-verbs-ser.json` (spec 07 §4).
4. `npm run build`, open `#/a1/verbs-ser`. The trail stop picks the quiz up by itself.

### Add an exercise set

1. Write `content/exercises/<topic id>-<n>.json` (10 items, ids `<set id>-NN`).
2. Add the set id under the topic in `content/exercises/topics.json`; for a unit review, an entry in `mixes.json`.
3. `npm run build`; the set appears on the topic page, in Practice and on the trail.

### Add a deck

1. Write `content/decks/<deck id>.json` (cards `<deck id>-NNN`, `level`, `tags`).
2. Add the deck to `content/decks/index.json` (`id`, `title`, `description`, `level`, `file`, `count`, `enabled`).
3. `npm run build`.

### Make a level available

1. Every topic of the level has a page and a quiz; `summaries/<level>.md`, `cheatsheets/<level>.md` and `tests/final-<level>.json` exist (spec 10 §7).
2. Set the level to `"available"` in `content/levels.json`.
3. `npm run build` (the build checks completeness), then `npm run validate`, `npm test`, `npm run e2e`.

Content follows the pipeline of spec 10: write → validate → a solver review on items without the key (`tools/strip-keys.js`) → a native proofreader review → fix → build.

## Reporting mistakes

Every topic page, quiz and set result and built-in flashcard has a "Report a mistake" link (an issue form with the topic id in the title; e-mail when `LM.APP.reportMail` is set).

## Licenses

Fonts: Fraunces and Inter (SIL OFL 1.1). Icons: Lucide (ISC). Animation: GSAP (GreenSock standard license). The license of the code and content is decided by the owner before launch (spec 13 §3).
