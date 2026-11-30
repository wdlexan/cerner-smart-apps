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
