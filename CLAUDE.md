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

## Verified file locations (checked Nov 30 2026)
- The Admission / Tests to review rounding UI ("Rounding Notebook") is in `rounding/index.html`, with an identical copy at `hospitalist-toolkit/tools/round/index.html`. Keep the two in sync when editing the admission note parsing.
- `transfusion-alert.js` does not exist in the repo yet.
