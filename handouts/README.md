# Patient handouts: local PDF drop folder

The **Patient handouts** tab in the Hospitalist Toolkit lists what is in `data/patient_handouts.json`.

## Add a PDF
1. Copy the PDF into this folder. Use a simple name with no spaces, e.g. `gout-diet.pdf`.
2. Add an entry to the array in `data/patient_handouts.json` (copy this, mind the commas):

```json
{
  "id": "gout-diet",
  "title": "Gout and diet",
  "category": "Sick-Day / Discharge",
  "tags": ["gout", "uric acid", "allopurinol", "Zyloprim"],
  "source": "Island Health",
  "url": "handouts/gout-diet.pdf",
  "summary_blurb": "- First point\n- Second point",
  "last_verified": "2026-12-24"
}
```

3. Run `node hospitalist-toolkit/tests/test_handouts.js` (catches typos, duplicate ids and missing files).
4. Commit and push. The tab picks up the new entry on the next reload.

## Fields
- `tags`: brand, generic and condition names, so search finds it.
- `url`: a full `https://` link, or `handouts/<file>.pdf` for a file in this folder.
- `summary_blurb`: optional. Plain text, one `- ` bullet per line (`\n` between lines).
- `last_verified`: the date **you** opened the link and checked the blurb against it. Leave `""` until then; the tab shows "Not yet verified".

## Before adding a PDF
This repository and its GitHub Pages site are public. Never put patient information in this folder,
and only add files you are allowed to redistribute (otherwise link to the publisher's URL instead).
