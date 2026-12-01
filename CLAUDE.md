# Project: Hospitalist Toolkit (Cerner PowerChart SMART on FHIR)
- **GitHub Repo:** https://github.com/wdlexan/cerner-smart-apps
- **Live URL:** https://wdlexan.github.io/cerner-smart-apps/hospitalist-toolkit/index.html
- **Target Folder:** ./hospitalist-toolkit/ (navigate directly here; do NOT scan parent folders)
- **Key Files:**
  - `hospitalist-toolkit/index.html` — Main UI tabs (Admission, Meds, Labs, Imaging, Consults, Basics, Daily notes, Watch for, To-do, Tests to review) and admission note parsing logic.
  - `hospitalist-toolkit/` — Additional modular JS files (e.g., transfusion-alert.js).

## Workflow Rules
1. Always go straight to `hospitalist-toolkit/` without running broad directory searches.
2. When editing admission note parsing, map phrases like "have ordered:" and "will get" directly into the "Tests to review" list.
3. After making edits, summarize the exact lines changed and push to GitHub when requested.

## Verified file locations (updated Nov 30 2026)
- **Rounding Notebook (Admission, Meds, Labs, Imaging, Consults, Basics, Daily notes, Watch for, To-do, Tests to review):** `hospitalist-toolkit/tools/round/index.html` is the single source of truth. Edit only this file.
- `rounding/index.html` is just a redirect to `../hospitalist-toolkit/tools/round/index.html` (keeps the query string and #hash) so old bookmarks still work. Do not put app code back in it.
- Admission note → Tests to review parsing lives in `hospitalist-toolkit/tools/round/index.html` (`admTestsFound` / `syncAdmTests`). Auto-added tests carry `src:'adm'`; tests removed by hand are remembered in `p.admTestKeys` and not re-added.
- `transfusion-alert.js` does not exist in the repo yet.

## Prompt Shortcuts
When I start a message with one of these shortcut commands, expand and execute the matching template immediately without scanning unrelated code:

- **`/lab-alert [LAB] [CONDITION] | [TITLE] | [MANAGEMENT]`**
  In `hospitalist-toolkit/tools/round/index.html`, inside `mergeLabs` (do not rewrite unrelated tabs), when `[LAB]` matches `[CONDITION]`, open a dismissible modal titled `[TITLE]` showing `[MANAGEMENT]` and a "Copy to Daily Note" button. Keep edits minimal and push to main.

- **`/admission-parse [PHRASE] -> [TARGET_TAB]`**
  In `hospitalist-toolkit/tools/round/index.html`, find the `Summarize admission` parser (do not rewrite unrelated tabs). Detect phrases matching `[PHRASE]` and auto-add them to the `[TARGET_TAB]` tab, skipping duplicates. Keep edits minimal and push to main.

- **`/summary-format [SUMMARY_TYPE] | [NEW_FIELD] from [SOURCE_TAB]`**
  In `hospitalist-toolkit/tools/round/index.html`, locate the `[SUMMARY_TYPE]` generator function. Update the output format to include `[NEW_FIELD]` pulled from the `[SOURCE_TAB]` tab. Keep edits minimal and push to main.

- **`/tool-edit [FILE_PATH] #[HASH_ROUTE] | [CHANGE]`**
  In `[FILE_PATH]`, find the `#[HASH_ROUTE]` section. Add `[CHANGE]` matching existing styling. Keep edits minimal and push to main.

- **`/bundle [FILE_PATH] | 1. [C1] 2. [C2] 3. [C3]`**
  In `[FILE_PATH]`, make those surgical edits without refactoring surrounding code, and push to main.

- **`/inspect [FILE_PATH] | [FUNCTION_NAME] | [QUESTION]`**
  In `[FILE_PATH]`, inspect only `[FUNCTION_NAME]` and answer `[QUESTION]` in 3 bullet points. Do not edit or push yet.

## UI → file/function map (all in `hospitalist-toolkit/tools/round/index.html`)
**Rounding notebook → Admission tab → "Paste contact info"**

| UI element | Location (approx. line) | Code |
|---|---|---|
| Admission tab renderer | ~1348 | `VIEWS.admission(p)` |
| "Paste contact info" section + textarea (`data-b="contactRaw"`) | ~1351 | `sec('Paste contact info', …)` |
| Drag-drop screenshot onto box | ~1351 | `ondrop` → `contactShotFiles(files)` |
| "Add contacts" button | ~1352 | `addContactsFromBox()` (~1746) |
| "📷 Read a screenshot" button / `#conInfoShot` file input | ~1352 | `contactShotFiles()` (~1754) |
| Ctrl+V screenshot paste (Admission tab only) | ~1751 | global `document` `paste` listener |
| Screenshot OCR | ~758 / ~1835 | `loadTess()` / `ocrRows(f)` (Tesseract) |
| Text parsing → one line per person | ~1725–1745 | `cardClean()`, `parseContacts()`, `ROLE_RE`, `REL_RE`, `PH_ALL` |
| "Saved contacts" textarea (`data-b="basics.contacts"`) | ~1353 | stored in `p.basics.contacts` (dupes skipped by last-10-digit phone match) |
| Raw pasted text storage | ~217 | `p.contactRaw` (cleared after Add) |
| Patient-list contact column | ~1710–1720, ~1779 | `contactItems(p)`, `contactCell(p)` (falls back to NOK/SDM lines in admission note) |
| Basics tab "People" field | ~1420 | `basics.contacts` (same data) |
| Consult/summary output | ~1888, ~2030 | `Contacts:` line; list `contact:` field |

Line numbers drift; grep the function names.

## Infection menu → file map (`hospitalist-toolkit/shell.js:162` group `Infection`; keys in `shell.js` ~26–33)
`index.html` is only a shell; every tab is an iframe of `tools/<dir>/index.html`. Go straight to these files. Each tool = `index.html` + the JS files below (all under `hospitalist-toolkit/tools/`). Card titles are rendered by the JS (`<h2>/<h3>` strings), not in the HTML, so grep the JS for them. Most tools share `rules.js` (logic/data), `app.js` (UI render), `chart.js` (chart-note/FHIR reading), `samples.js` (demo patients).

| Tab label (key) | Dir | Main JS (edit here) | Other files | Card titles (rendered by JS) |
|---|---|---|---|---|
| Antibiotics (`abx`) | `abx/` | `abx.js` (UI), `abx-rules.js` | `abx.css`, `abx-echo.js`, `abx-echoreport.js`, `abx-history.js`, `abx-icons.js`, `abx-ai-config.js`, `abx-mock.js`, `abx-classes.js`, `abx-classes-pages.js`, `abx-classes.html/.pdf` | Antimicrobials by day · Duration · IV → PO · Renal dosing · Echo needed? (`abx-echo.js`) · Antibiotic history (`abx-history.js`). HTML ids: `#patient #abxref #banner #ab-tab` |
| Antibiotic chooser, body map (`abxmap`) | `abxmap/` | `app.js`, `rules.js` | `chart.js`, `extra-sites.js`, `samples.js`, `body.jpg`; **reuses** `../infections/infections-data.js` and `../abx/abx-classes-pages.js` | Matches this patient's resistance risk · site panel in `#panel`, site buttons `#siteBtns`, susceptibility `#suscCard/#suscOut` |
| HaH antibiotics, home IV (`hahabx`) | `hahabx/` | `app.js`, `rules.js` | — | (static h2 in HTML) This patient's IV antibiotics · Options by organism (fewest nurse visits first) · 24-hour elastomeric – compatible · Cannot go in a 24-hour elastomeric – and workarounds. IDs `#secPt #secOpt #secElasto #secNo` |
| Infections by site (`inf`) | `infections/` | `app.js` | `infections-data.js` (the site/organism/antibiotic data), `demo-patients.js` | Think TB? · Site of infection · Blood · Imaging · Cultures / other · Penicillin / beta-lactam allergy · Call the surgeon · All sites. HTML id `#banner` only |
| COVID-19, hospitalized (`covid`) | `covid/` | `app.js`, `rules.js` | `chart.js`, `samples.js`, `BC-CTC-COVID-algorithm-hospitalized-2025-04.pdf` | Risk factors for severe disease · Timing · Doses for eGFR · Steroid · Immunomodulator · Inflammatory markers · Baricitinib check · High bleeding risk features · All follow-up rules. IDs `#tiles #alerts #sev #plan #av #ddi #im #ac #doses #fu #alg #why #guides #note` |
| Fever of unknown origin (`fuo`) | `fuo/` | `app.js`, `rules.js` | `chart.js`, `samples.js` | Who to involve · patient handout (`#handout`): Fever that has not been explained yet · Keep a fever diary · Tests still pending · Because of your situation · Call 911… · Call your doctor or clinic · Your follow-up. IDs `#ticks #tiles #alerts #plan #curve #clues #drugs #ddx #allddx #w1–#w3 #hs #yam #gcain #gcaout #tx #fu` |
| Asplenia (`asplenia`) | `asplenia/` | `app.js`, `rules.js` | `chart.js`, `samples.js` | Sepsis / possible OPSI · Antibiotics · Vaccines due · Before discharge · What OPSI looks like · How this differs from usual CAP · Step-down and duration · Daily prophylaxis · Standby antibiotic · Why · patient handout (`#handout`): Your spleen and infections · Fever is an emergency for you · Your daily antibiotic · Your vaccines · Animal bites, ticks and travel. IDs `#tiles #alerts #plan #sp #opsi #curb #abx #otherinf #recnote #rec #vx #vxref #pr #prc #causes #dc #note` |

Shared by all Infection tools: `../../pdf-overlay.js`, `../../subtabs.js`, `../../notedraft.js` (covid, asplenia). Script `?v=` cache-bust query strings in each `index.html` need bumping when a JS file changes. Card-title lists come from a grep of `<h2>/<h3>` strings, so cards using other markup may be missing.
