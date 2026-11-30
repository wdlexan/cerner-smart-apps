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
