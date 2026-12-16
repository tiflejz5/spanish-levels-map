# Spec 14 — Life in Spain (track design)

Status: **approved by the owner on 2026-12-15**, scenario list unchanged (stage M3a). Answers of 2026-12-15 and 2026-12-16 are marked in §6 (Q3–Q7). The engine of §1.4 is built in **stage 14** (`stage/14-life-in-spain-engine`; 12 and 13 were taken). Content stages: M3b (§5).

**Why.** The owner moves to Spain for a five-month student exchange at the end of February 2027. The CEFR syllabus teaches grammar and general functions; it does not cover the situations of living there (a flat, a bank, a *secretaría*, a health centre). This track adds them as practical scenarios at about A1–A2 language level.

**Language variety.** Unlike the rest of the app (spec 08 §1: standard international Spanish), this track uses **Spain Spanish by default**: *vosotros* in tasks and dialogues, Spain vocabulary (*el móvil, el piso, coger el autobús, el zumo, la patata, vale*), Spain habits. A Latin American alternative is given only where it is very common, as in STYLE-NOTES rule 1 (*el móvil / el celular*), and tasks accept it where the page mentions it. Every page states this in one sentence of its introduction: "This page uses Spain Spanish."

**Level.** Every scenario has a language level, A1 or A2. A1 scenarios use A1 grammar; A2 scenarios use A1–A2 grammar. Anything above (the conditional *¿Podría…?*, *me gustaría*, *¿Te importa si…?*, present subjunctive in *que te mejores*) appears only as a glossed fixed phrase (STYLE-NOTES rule 4).

---

## 1. Where it lives

### 1.1 Options

| | (a) A new land on the trail | (b) A separate track with its own route and list | (c) Extra units inside A1 / A2 |
|---|---|---|---|
| What the learner sees | a seventh land after (or before) A1 on the one trail | a "Life in Spain" entry in the sidebar and on Home; `#/spain` with its own units, list and progress | more stops in the Meadow and the next land |
| Fits the trail model | badly: lands are CEFR levels in order; a land with A1 and A2 pages between levels breaks "land = level", the placement start and the final test of each land | well: the trail engine already builds units → stops → checkpoints; a track is one more such list, not a level | well technically, but the syllabus ids and unit order are frozen (00-READ-ME) and A1/A2 are already "available" and finished |
| Frozen ids | new level id, every level loop (`LM.LEVEL_IDS`, "levels must be exactly A1…C2" in the validator, finals, placement) must learn an exception | untouched: the track is a second source file next to the syllabus | violated or worked around: new topics inside finished units change unit progress, checkpoints and the "available" check |
| Level stats, final tests, placement | polluted (a land without a final test) | untouched: CEFR numbers stay CEFR | changed: A1/A2 percentages drop for everyone, finals do not cover the new topics |
| Spain-only variety | mixed into a course that is international (spec 08 §1) | one clear place where "Spain by default" holds | mixed into international pages; confusing |
| Order of use | forced into trail order | free: the learner picks the scenario they need this week; the track still has a suggested order | forced into trail order |
| Cost | high (every level-aware file) | medium (syllabus reader, trail data, router, Today, Stats, validators) | low code, but breaks the frozen-id rule |

### 1.2 Recommendation: (b) a separate track

**Life in Spain is a track, not a level.** It has its own route, its own list grouped by units, its own progress, and it reuses every engine piece that works on topic ids (pages, "I know this", quizzes, sets, mixes, search, cards, mistakes, weak spots, export). CEFR levels, lands, placement and final tests do not change.

The engine stays language-neutral (spec 09): the word "Spain", the route segment and the title come from the **content** file, not from code. A future Polish app could have a "Life in Poland" track with no code change.

### 1.3 Source and ids

New source file `content/tracks.json` (the syllabus file is not touched):

```json
{
  "version": 1,
  "tracks": [
    { "id": "spain", "title": "Life in Spain", "goal": "Handle the everyday situations of living and studying in Spain.",
      "variety": "es-ES", "varietyNote": "This page uses Spain Spanish.", "status": "soon",
      "units": [
        { "id": "spain-u1", "title": "The first days", "topics": [
          { "id": "spain-airport-arrival", "category": "functions", "level": "A1",
            "title": "Arrive at the airport and get to the city",
            "goal": "You can find the way out, buy a ticket and ask which bus or train goes to the centre.",
            "needs": ["a1-functions-asking-to-repeat", "a2-vocabulary-travel-transport"],
            "procedural": false, "set": false }
        ]}
      ]}
  ]
}
```

Ids:

| Thing | Format | Example |
|---|---|---|
| track | `[a-z]{3,12}`, not a level id, not a reserved route (`today`, `trail`, `review`, `practice`, `lab`, `writing`, `stats`, `notes`, `exams`, `placement`) | `spain` |
| unit | `<track>-u<n>` | `spain-u3` |
| scenario (= topic id, page id, stop id, checklist id) | `<track>-<slug>`, slug kebab, ≤ 40 characters | `spain-flat-viewing` |
| quiz | same as the scenario id | `spain-flat-viewing` |
| set | `<scenario id>-1` | `spain-flat-viewing-1` |
| unit checkpoint | `<unit id>-checkpoint` (as on the trail) | `spain-u2-checkpoint` |
| mix | `mix-spain-u<n>` ("Unit review: Your flat") | `mix-spain-u2` |

Once approved, these ids are **frozen** like syllabus ids (they become storage keys). Titles may change.

Fields per scenario: `category` is always `functions` in this spec (one template, §3); `level` is the language level (A1 or A2); `goal` is the one-line "You can…" shown in lists; `needs` lists 0–3 syllabus topic ids the scenario relies on (shown as "Grammar behind this" links); `procedural: true` marks pages that touch paperwork (§4); `set: true` marks scenarios with an exercise set.

Files:

```
content/tracks.json
content/pages/spain/<slug>.md            front matter id: spain-<slug>, track: spain, level: A1|A2, category: functions
content/quizzes/spain/<scenario id>.json
content/exercises/<scenario id>-1.json   + entry in content/exercises/topics.json
content/exercises/mixes.json             + one mix per unit
```

### 1.4 How the engine picks the ids up

| Piece | Today | With the track |
|---|---|---|
| Build | `tools/build/syllabus.js` reads `syllabus.json` | also reads `tracks.json`; writes `LM.TRACKS` into `data/syllabus.js`; checks ids unique across syllabus and tracks |
| `LM.syl` | topics by level; `path` from `/^([a-z][0-9])-(.+)$/` | `syl.topic(id)` also finds track topics (`{ …, track: "spain", level: "A2", path: "spain/flat-viewing" }`); `syl.topics(level)`, `syl.stats(level)`, `countDone` per level stay **CEFR-only**; new `syl.tracks()`, `syl.track(id)`, `syl.trackTopics(id)`, `syl.trackStats(id, progress)` |
| Routes | `#/a1/<slug>` | `#/spain` (track page: units, "You can…" lines, progress, the next suggested scenario), `#/spain/<slug>` (scenario page). The router maps `#/<track id>` from data, never a literal "spain" in code |
| "I know this" | `progress[<topic id>] = true` | unchanged: the scenario id is the key. The checkbox shows on scenario pages and in the track list |
| Trail | `LM.TRAIL.levels[].units[].stops`, state `slm.trail.<profile>.stops[<stop id>]` | `tools/build/trail.js` also writes `LM.TRAIL.tracks[]` with the same unit → stop → checkpoint shape. `trail-logic` gets `buildTrack(data, state, env)`: no start level, no "skipped" land, every stop open, `currentStop` = the first not passed in suggested order. Passing uses the same rules (quiz ≥ 3 of 4, "I know this", set ≥ 80%) and the same `stops` map, so no new storage key. The CEFR trail page does not show the track; the track page shows its own path |
| Quizzes | `quizzes/<level>/<topic id>.json` | `quizzes/spain/<id>.json`, `"track": "spain"`, `"level"` = the scenario's language level |
| Sets, mixes, weak spots | keyed by topic id; attempts aggregate `topic`, `level` | unchanged; attempts carry `level` = language level, so a weak spot in a scenario also shows under its level in Stats. Practice hub gets a "Life in Spain" group |
| Search | index of pages, group by level | track pages indexed with group "Life in Spain" (title from `tracks.json`) and their key phrases; `[[spain-…]]` wiki links work through `syl.wikiTarget` |
| Cards (M2) | "Add these phrases to my cards" on every target table | works as is (source = the scenario page) |
| Start here (M2) | generated from `## Key phrases` | works as is; writers put the most useful phrase **first** in each group, because Start here spreads over groups |
| Mistakes, notes, celebrate | keyed by item / page id | unchanged |
| Export / import / reset / delete profile | per-profile keys | **no new storage key**: progress, trail, exercises, attempts, autojournal, notes all key by id and are already covered. One new value in the existing `slm.prefs` (below) — covered with it. The unit test that every per-profile key is exported gets a track fixture |
| Daily session (stage 9, `daily-logic.plan`) | `stop` = the next CEFR trail stop | new pref `dailySource`: `"course"` · `"track:spain"` · `"alternate"` (one day the course stop, next day the track stop; days counted from the profile's activity days). `plan()` itself does not change: Today passes it the stop chosen by the pref. The goal countdown (stage 9) stays as it is |
| Today, Home, sidebar | levels | Home: one card "Life in Spain" with progress and "Continue: <next scenario>"; sidebar: one entry under the levels; Today: the read/quiz step names the track when the stop comes from it |
| Stats | per level | one extra row "Life in Spain: 7 / 22" (M3c "I can…" may later replace it) |
| Level status | `levels.json` | `tracks.json` track gets `"status": "available" | "soon"`; a "soon" track is hidden from Home and sidebar but its pages open (as with levels) |

Note on numbering: the daily session is **stage 09** (merged, v175); Start here, dialogue playback and add-to-cards are **stage 10** (`stage/10-phrases-first`, approved, waiting to be merged after stage 09). The track needs stage 10 in `main` before the first M3b batch, because §3 relies on Start here.

The engine work (reader, routes, trail track, Today pref, Home, Stats, validators) is **one small code stage before M3b batch 1**, with tests first, as usual. It is listed here so the owner can see its size; it gets its own prompt once this spec is approved.

---

## 2. Scenario list (22 scenarios, 5 units)

Order inside the track = the suggested order of need after arrival. `Set` = a 10-item exercise set (14 of 22). `P` = procedural page (§4). Key phrases are a preview: the pages will have 12–20 (spec 07 §1), these are the 6–10 that matter most. "(glossed)" = above the level, taught as a fixed phrase.

### Unit 1 — The first days (`spain-u1`)

**1. `spain-airport-arrival` — Arrive at the airport and get to the city** · A1 · no set
You can find the exit and your luggage, buy a ticket and check which bus or train goes to the centre.
*¿Dónde está la salida? · ¿Dónde se coge el autobús al centro? · Un billete sencillo al centro, por favor. · ¿Este autobús va al centro? · ¿Cuánto tarda? · ¿A qué hora sale el próximo? · la recogida de equipajes · Mi maleta no ha llegado. (glossed)*

**2. `spain-transport-card` — Get a transport card and use the bus and metro** · A1 · Set · P
You can ask for a transport card, top it up, and ask where to get off.
*Quería una tarjeta de transporte. · ¿Qué necesito para sacarla? · ¿Hay descuento para estudiantes? · ¿Cómo se recarga? · ¿Pasa por la universidad? · ¿Cada cuánto pasa? · ¿Dónde tengo que bajarme? · Me bajo en la próxima.*

**3. `spain-phone-shop` — Get a SIM card and a mobile plan** · A2 · Set
You can ask for a prepaid SIM, compare plans, and say what is not working.
*Quería una tarjeta SIM de prepago. · ¿Qué tarifas tenéis? · ¿Cuántos gigas tiene? · ¿Hay permanencia? · ¿Necesitáis mi pasaporte? · ¿Me la activáis aquí? · No tengo datos. · ¿Cómo recargo el saldo? · el móvil / el celular*

**4. `spain-supermarket-market` — Shop at the supermarket and the market** · A1 · Set
You can find products, order at a counter by weight, and pay.
*¿Quién es el último? · Póngame medio kilo de tomates. · ¿Me pone un cuarto de queso en lonchas? · Una docena de huevos. · ¿Dónde están los huevos? · Nada más, gracias. · ¿Me da una bolsa? · ¿Tiene tarjeta de cliente? —No.*

### Unit 2 — Your flat (`spain-u2`)

**5. `spain-flat-viewing` — Ask the right questions at a flat viewing** · A2 · Set
You can ask about the room, the rules, what is included and when it is free.
*Llamo por la habitación del anuncio. · ¿Puedo ir a verla? · ¿Está amueblada? · ¿Los gastos están incluidos? · ¿Cuánto es la fianza? · ¿Cuántas personas vivís aquí? · ¿Hay calefacción? · ¿Cuándo está libre? · Me interesa. ¿Qué tengo que hacer?*

**6. `spain-landlord-bills` — Talk to the landlord: contract, rent, keys and bills** · A2 · Set · P
You can ask about the contract and the rent, and sort out who pays which bill.
*¿Me manda el contrato antes de firmar? · ¿Cuándo le pago el alquiler? · ¿Le hago una transferencia? · ¿Me puede dar otra copia de la llave? · la factura de la luz / del agua / del gas · ¿Cómo dividimos las facturas? · ¿El internet está incluido? · ¿Me devuelve la fianza al final?*

**7. `spain-flatmates` — Live with flatmates** · A1 · no set
You can agree on cleaning and shopping, ask to borrow things, and ask for quiet.
*¿A quién le toca limpiar? · Me toca a mí. · ¿Puedo usar tu sartén? · Se ha acabado el papel higiénico. · ¿Hacemos una lista de la compra? · ¿Quién saca la basura? · ¿Podéis bajar la música, porfa? · ¿Te importa si viene una amiga? (glossed)*

**8. `spain-something-broken` — Report something broken in the flat** · A2 · Set
You can say what is broken, how urgent it is, and arrange a visit.
*No funciona la lavadora. · Se ha roto la ducha. · No hay agua caliente. · Se ha ido la luz. · Hay una fuga de agua en el baño. · Es urgente. · ¿Puede venir alguien a mirarlo? · ¿Cuándo puede venir el técnico? · Le mando una foto.*

### Unit 3 — University and offices (`spain-u3`)

**9. `spain-university-office` — The international office and the secretaría** · A2 · Set · P
You can say who you are, ask for a document or a signature, and ask about opening hours.
*Soy estudiante de intercambio. · Vengo de Polonia, de la Universidad de… · ¿Dónde está la oficina de relaciones internacionales? · Necesito un certificado de llegada. · ¿Me puede firmar este documento? · ¿Cuándo me dan el carné de estudiante? · ¿Cuál es el horario de atención? · ¿Puedo cambiar una asignatura?*

**10. `spain-professors-classmates` — Talk to professors and classmates** · A2 · Set
You can ask a professor a question, ask about office hours and deadlines, and organize group work.
*¿Puedo hacerle una pregunta? · ¿Cuándo tiene tutorías? · ¿Puedo hacer el examen en inglés? · No he entendido la última parte. · ¿Me pasas los apuntes? · ¿Hacemos el trabajo juntos? · ¿Cuándo hay que entregarlo? · ¿Me añades al grupo?*

**11. `spain-emails` — Write short emails to the university, a professor or the landlord** · A2 · Set
You can open and close an email in the right register, say why you write and attach something.
*Estimada profesora García: · Hola, Marta: · Le escribo porque… · Quería preguntarle si… · Adjunto el documento. · Muchas gracias de antemano. · Un saludo, · Atentamente, · ¿Podría…? (glossed)*

**12. `spain-bank` — Open a bank account and solve card problems** · A2 · no set · P
You can say you want an account, ask what you need and what it costs, and block a lost card.
*Quería abrir una cuenta. · Soy estudiante de Erasmus. · ¿Qué documentos necesito? · ¿Tiene comisiones? · ¿Cuándo me llega la tarjeta? · He perdido la tarjeta. Quiero bloquearla. · El cajero no me ha devuelto la tarjeta. · el número de cuenta*

**13. `spain-office-appointment` — Ask for an appointment and get through an office visit** · A2 · no set · P
You can ask for an appointment, say why you are there, and ask what to bring and where to sign. (The language of the visit only: *el NIE, el empadronamiento, la cita previa* as words, not how the procedures work.)
*Quería pedir cita previa. · Tengo cita a las diez. · Vengo a pedir el NIE. · Vengo a empadronarme. · ¿Qué documentos tengo que traer? · ¿Es esta la cola para…? · Me falta un documento. · ¿Dónde tengo que firmar? · ¿Me da un justificante?*

### Unit 4 — Health and problems (`spain-u4`)

**14. `spain-health-centre` — Get an appointment and see a doctor** · A2 · Set · P
You can ask for an appointment, explain what hurts and since when, and understand simple instructions.
*Quería pedir cita con el médico de cabecera. · Es la primera vez que vengo. · Tengo la tarjeta sanitaria europea. · Me duele la garganta desde hace tres días. · Tengo fiebre. · Soy alérgico / alérgica a… · ¿Tengo que volver? · ¿Me puede dar un justificante para la universidad?*

**15. `spain-pharmacy` — Buy medicine at the pharmacy** · A1 · Set
You can describe a small problem, ask for something without a prescription, and ask how to take it.
*¿Tiene algo para el dolor de cabeza? · Tengo tos. · ¿Necesito receta? · ¿Cada cuántas horas lo tomo? · ¿Antes o después de comer? · ¿Hay una farmacia de guardia cerca? · Es para mí. · tiritas, crema solar*

**16. `spain-problems-refunds` — Lost something, a complaint, a refund** · A2 · Set
You can report something lost, complain politely, and ask to change or return a product.
*He perdido la cartera. · Me he dejado el móvil en el autobús. · ¿Dónde está la oficina de objetos perdidos? · Esto no funciona. · Quería devolver esto. · ¿Me puede devolver el dinero? · ¿Lo puedo cambiar por otro? · Aquí tiene el tique. · Quería poner una reclamación.*

**17. `spain-emergencies` — Emergencies: call for help and explain what happened** · A2 · no set · P
You can call for help, say where you are and what happened, and ask for someone who speaks English.
*¡Socorro! · ¡Llame a una ambulancia! · Ha habido un accidente. · Me han robado el móvil. · Estoy en la calle…, número… · Mi amigo no responde. · Quiero denunciar un robo. · ¿Hay alguien que hable inglés? (glossed)*

### Unit 5 — Friends, going out and weekends (`spain-u5`)

**18. `spain-bars-tapas` — Bars and tapas with friends** · A1 · Set
You can order for a group, share *raciones*, order another round and split the bill.
*¿Qué tenéis de tapas? · Una caña y un tinto de verano. · Una ración de patatas bravas para compartir. · Otra ronda, por favor. · ¿Nos cobras? · ¿Pagamos a medias? · Invito yo. · Esta ronda la pago yo.*

**19. `spain-making-friends` — Meet people and make small talk** · A1 · no set
You can introduce yourself as an exchange student, keep a short conversation going, and swap numbers.
*Estoy de Erasmus. · Voy a estar cinco meses. · Estudio Ingeniería. · ¿Y tú, qué estudias? · ¿De dónde eres? · ¿Desde cuándo vives aquí? · ¿Me das tu número? · ¿Quedamos un día? · ¡Encantado / Encantada!*

**20. `spain-colloquial` — Everyday colloquial Spain** · A2 · Set
You can understand and use the words friends use every day, and know when not to use them.
*Vale. · ¡Venga! · ¡Qué guay! · Tío / tía · ¡Qué va! · Es en plan… · ¿Te vienes? · Mola. · Un montón. · Porfa.*

**21. `spain-phone-voice-messages` — Phone calls and voice messages** · A2 · no set
You can make and answer a call, leave a short voice message, and understand one.
*¿Sí? / ¿Dígame? · Hola, soy Kasia, la de Erasmus. · ¿Está Marta? · Te llamo por lo de mañana. · No te oigo bien. · Te llamo luego. · Mándame un audio. · Te dejo un mensaje: …*

**22. `spain-weekend-travel` — Weekend trips around Spain** · A2 · no set
You can buy a train or bus ticket, book a hostel bed, and ask what to see.
*Un billete de ida y vuelta a Toledo, por favor. · ¿Hay descuento para jóvenes? · ¿De qué andén sale? · Quería una cama en una habitación compartida. · ¿El desayuno está incluido? · ¿Qué se puede ver aquí? · ¿A qué hora cierra el museo? · Hemos perdido el tren.*

Count: 22 scenarios (7 A1, 15 A2), 14 sets, 7 procedural pages. Overlap with the course is on purpose and small: scenarios link the general topic in `needs` (*a1-functions-ordering-shopping*, *a2-functions-health*, *a2-functions-tickets-bookings-problems*, *a2-functions-directions*) and go deeper into the Spain situation instead of repeating it.

---

## 3. Format per scenario

### 3.1 Page — `pages/spain/<slug>.md`

Front matter as spec 07 §1, plus `track: spain`:

```
---
id: spain-flat-viewing
track: spain
level: A2
category: functions
title: Ask the right questions at a flat viewing
summary: One sentence, EN, max 140 characters (shown as the Start here lead).
---
```

Body = the **functions template** of spec 07 §1, with three track rules:

| Section | Rule for the track |
|---|---|
| Introduction (2–4 sentences) | the situation, what you will say, one difference from English or from home, and "This page uses Spain Spanish." Procedural pages add the line of §4 right after it |
| Start here (stage 10) | generated from `## Key phrases`, nothing to write; the first phrase of each group is the most useful one |
| `## Key phrases` | 12–20, grouped by what you do (*Asking*, *Answering the landlord*, *If there is a problem*); `tú` / `usted` marked where both are used, with the Spain habit noted (shop staff and young landlords often use `tú`) |
| `## Dialogue` | 6–10 lines, a real Spain setting, varied names (a Spanish landlord, a Polish or Italian exchange student, a Galician classmate…), every line glossed |
| `## Culture note` | **required** in the track (optional elsewhere): 2–4 bullets on how it works socially (*¿Quién es el último?*, two kisses, late dinner, *sobremesa*) — habits, never procedures as facts |
| `## Common mistakes` | 3–5 lines, typical errors of English and Polish speakers in this situation |
| `## Practice` + `## Answers` | 6–8 items, at least two kinds; at least one "What do you say?" situation item |
| `## Good to know` | optional; Latin American alternatives that are very common, register warnings |

Length 300–700 words (A1–A2 band). New optional block after the introduction: **"Grammar behind this"** — the `needs` links, rendered by the engine from `tracks.json` (not written in the page).

### 3.2 Quiz — `quizzes/spain/<id>.json`

Spec 07 §4 unchanged: 4 items, `passScore: 3`, multiple choice (one may be `gap-fill`), `kind: "function"` for "what do you say" items. Plus `"track": "spain"`. Items test the situation ("The landlord asks *¿Cuándo te viene bien?* What does he want to know?"), not footnotes.

### 3.3 Set — `exercises/<id>-1.json` (14 scenarios)

Spec 07 §5, 10 items, at least four types out of **short-answer, gap-fill, match, translate, dictation** (multiple choice allowed as an eleventh type only if a scenario needs it, at most 2 items). Suggested mix: 2 match (phrase ↔ meaning, question ↔ reply), 3 gap-fill (a dialogue with gaps), 2 translate, 2 short-answer ("What do you say?"), 1 dictation (Spain voice, 4–15 words, a sentence you will hear: a station announcement, a landlord's voice message). `tags` from a small track list: `spain-transport`, `spain-home`, `spain-money`, `spain-office`, `spain-university`, `spain-health`, `spain-shopping`, `spain-social`, `spain-colloquial`, `spain-phone`, plus the grammar tags already used (`usted`, `tu-usted`, `present-perfect`…).

Accepted answers follow STYLE-NOTES rule 6, with one track rule: **`vosotros` forms are the model, `ustedes` forms are always accepted** where "you (plural)" is asked; Latin American words are accepted where the page mentions them.

### 3.4 Unit review mixes

One mix per unit in `mixes.json`: `mix-spain-u<n>`, "Unit review: <unit title>", topics = the unit's scenarios with a quiz or set. The unit checkpoint on the track path draws from the same pool (as on the trail).

---

## 4. Accuracy rules (procedures)

Procedures (NIE / TIE, *empadronamiento*, health cards, banking, transport cards, enrolment) change often and differ by city, region and university. The track teaches **what to say**, never **how the procedure works**.

1. **Allowed:** the words (*la cita previa, el NIE, el padrón, la tarjeta sanitaria, el justificante, la fianza*), questions to ask (*¿Qué documentos tengo que traer?*), and generic statements that are true everywhere ("offices often work by appointment", "the clerk tells you which documents you need").
2. **Not allowed as facts:** prices, fees, deposits in months, discounts, deadlines, opening hours, waiting times, office names or addresses, which office does what, which documents are needed, eligibility rules, names of cards, apps, banks, operators or transport companies (spec 07 §9.4: no brand names).
3. **Dialogues are one person's story,** not a guide. A clerk may say *Necesita el pasaporte y este formulario* (the most generic items); a landlord may name a sum. Numbers in a dialogue are made up and plainly part of the story; Culture notes and Good to know never repeat them as facts.
4. **The line.** Every page with `procedural: true` has exactly this line, as its own paragraph right after the introduction:
   `> Rules change: check the official site of your city / university.`
   (A blockquote renders as a callout; the text is fixed so the validator can find it.)
5. **Health and safety.** No medical advice and no medicine names; the pharmacy page asks for "something for…". The only fixed fact allowed is the EU emergency number **112** on `spain-emergencies` (proposed, owner to confirm, §6 Q4), stated once, with the line of rule 4.
6. **Reviewers check it.** The proofreader brief (§5.2) adds: "Flag every sentence outside a dialogue that states a price, fee, deadline, opening time, document list or office name as a fact."

---

## 5. Production (M3b)

### 5.1 Batches

Spec 10 says one batch = one unit and a calibration stop after the first unit of a level. Applied to the track:

| Batch | Content | Scenarios | Sets | Stop |
|---|---|---|---|---|
| 0 (code) | engine stage of §1.4 + validators of §5.3, tests first | — | — | owner OK |
| 1 | Unit 1 — The first days | 4 | 3 | **calibration stop**: owner corrections go into STYLE-NOTES ("Life in Spain" subsection) |
| 2 | Unit 2 — Your flat + Unit 3 — University and offices | 9 | 6 | owner OK (two commits, one per unit) |
| 3 | Unit 4 — Health and problems | 4 | 3 | owner OK |
| 4 | Unit 5 — Friends, going out and weekends; track set to `available`; README counts | 5 | 2 | owner OK |

Timing: about 10 weeks to departure. Batches 1–3 before departure cover the first weeks; batch 4 can follow in March. If the owner prefers social life earlier, batches 3 and 4 swap (no dependency between them). Until the track is `available` its pages already open by link and search (as with levels).

Branches: one per batch, `stage/<nn>-life-in-spain-b<n>`, next free number (stage 11 is this plan; the code stage takes the next one).

### 5.2 Review pipeline

Spec 10 §4 **unchanged**: plan → write → validate → solver (subagent A, items without keys via `tools/strip-keys.js`) → native proofreader (subagent B) → fix → validate → build → look (two pages and one quiz, light and dark, 390 px; one set to the result screen) → commit with the batch report. A second proofreading pass when B finds > 5 errors per 1,000 words.

The briefs of spec 10 §5 are used verbatim, with the brackets filled for the track:

- Solver: `[LANGUAGE]` = "Spanish (Spain)", `[LEVEL]` = the scenario level, `[LEVEL+1]` = A2 / B1. Its rule (3) already asks for regional variants; it must list `ustedes` for every `vosotros` answer.
- Proofreader: `[LANGUAGE]` = "Spanish from Spain (peninsular)". Pasted after the checklist: "Spain variety by default: *vosotros*, Spain vocabulary; flag Latin American words without a label, and Spain colloquialisms used in a formal setting" and the accuracy check of §4 rule 6.

Every unsure sentence goes into the stage report, quoted (spec 10 §6).

### 5.3 Validator changes

| Check | Where | Level |
|---|---|---|
| `tracks.json` shape; track id format, not a level id or reserved route; unit ids `<track>-u<n>`; scenario ids `<track>-<slug>`, unique across syllabus **and** tracks | `tools/build/syllabus.js` | error |
| scenario `level` ∈ A1, A2 (track rule; generic code allows any level); `category` known; `needs` ids exist in the syllabus; `goal` starts "You can", ≤ 140 characters | same | error |
| page path `pages/<track>/<slug>.md`; front matter `track`, `level`, `category` equal `tracks.json` | `tools/validate-content.js` | error |
| track page sections = functions template **plus required `## Culture note`** | same | error |
| intro contains "This page uses Spain Spanish." (text from `tracks.json` field `varietyNote`, not hard-coded) | same | warning |
| `procedural: true` ⇒ exactly one line `> Rules change: check the official site of your city / university.` right after the introduction; `procedural: false` ⇒ none | same | error |
| procedural page: a number next to €, *euros*, *días*, *semanas*, *meses*, *horas* or a clock time **outside** `## Dialogue` | same | warning (reviewer decides) |
| word count 300–700 by the scenario's level | same (reuses `WORDS`) | warning |
| quiz path `quizzes/<track>/<id>.json`, `track` field, 4 items, `topic` = a scenario of that track | `tools/validate-content.js` | error |
| `set: true` ⇒ the set exists, 10 items, ≥ 4 types, each type in short-answer · gap-fill · match · translate · dictation · multiple-choice (≤ 2); `set: false` ⇒ no set (so the list stays the truth) | `tools/validate-exercises.js` | error |
| `vosotros` check: an item whose accepted answers contain a *vosotros* form also has the *ustedes* form | same | warning |
| `translate` source ≤ 9 words (A1–A2 rule), dictation 4–15 words in the track | same | warning |
| mix per unit present | same | warning |
| `topicLevel` lookups that assume a syllabus topic (quizzes of a level, final-test coverage) skip track topics; final tests may not use track topics | both | error |
| `npm run check:lang`: no literal track id in `js/` (it comes from data) | `tools/check-lang.js` | error |

Unit tests (`tools/tests.js`, tests first): `syl` with a track fixture (topic lookup, level stats unchanged, track stats), `buildTrack` statuses and checkpoint, `dailySource` choice (course / track / alternate, empty track falls back to course), export round-trip with a track stop and a track set result. E2E: open `#/spain`, a scenario, pass its quiz, see the stop passed and the next suggested scenario; Today with `dailySource: "track:spain"`.

---

## 6. Open questions for the owner

1. **The list.** Are the 22 scenarios the right ones? Anything to add (gym, hairdresser, laundry, post office / parcels, buying a bike) or drop? Unit 3 has five scenarios; is the office visit (13) useful enough at language level only?
2. **Which scenarios get a set.** Proposed 14 (marked Set). Swap any?
3. **Daily session.** Default `dailySource` until departure: `"alternate"` (course one day, Spain the next), `"track:spain"` (Spain first), or `"course"` (Spain only when you open it)? **Answer (2026-12-15): `"alternate"`.**
4. **112.** Allow the EU emergency number as the one fixed fact on the emergencies page? **Answer (2026-12-15): yes.**
5. **Colloquial page.** Keep it clean (no swear words), with one sentence that stronger words exist and are skipped here? Or add a short "you will hear this, don't use it yet" list? **Answer (2026-12-15): add the short "you will hear this, don't use it yet" list.**
6. **Batch order.** Health and problems (batch 3) before Friends and going out (batch 4), or the other way round? **Answer (2026-12-16): health first (batch 3 = unit 4, as planned).**
7. **Names in dialogues.** May the learner in dialogues sometimes be Polish (Kasia, Tomek), like you, or keep all names Spanish / Latin American as spec 07 §9.4 says ("names from the language's world")? **Answer (2026-12-15): the learner may sometimes be Polish (Kasia, Tomek); other characters stay Spanish (noted in spec 07 §9.4).**
