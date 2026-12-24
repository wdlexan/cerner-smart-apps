#!/usr/bin/env python3
"""Build hospitalist-toolkit/tools/round/data/cerner-formulary.json from the Cerner Pharmacy Product Catalog PDF.

  python3 -I scripts/build_formulary_json.py cerner_pharmacy_product_catalog_full.pdf

Needs pdfplumber. Columns are located from the header row (Label description, Brand name, RxDevice1,
Formulary Status), in whatever left-to-right order they appear. Read the printed report and spot-check
rows against the PDF before using the output.
"""
import argparse, json, re, sys
from collections import Counter
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "hospitalist-toolkit/tools/round/data/cerner-formulary.json"
HEADERS = {"label": "label", "brand": "brand", "rxdevice1": "rxDevice1", "formulary": "status"}
STATUSES = {"formulary": "Formulary", "nonformulary": "Non-Formulary", "sap": "SAP",
            "investigational": "Investigational", "stores": "Stores"}
NOISE = re.compile(r"cerner pharmacy product catalog|^\s*06-MAR-2026|^\s*page \d+(\s*of\s*\d+)?\s*$", re.I)
FORMS = {"tab": "tab", "tabs": "tab", "tablet": "tab", "cap": "cap", "capsule": "cap", "vial": "vial", "inj": "inj",
         "injection": "inj", "amp": "amp", "ampoule": "amp", "syringe": "syringe", "bag": "bag", "liquid": "liquid",
         "solution": "liquid", "susp": "liquid", "suspension": "liquid", "syrup": "liquid", "cream": "cream",
         "ointment": "ointment", "patch": "patch", "supp": "supp", "inhaler": "inhaler", "drops": "drops", "spray": "spray"}
MODS = {"er", "sr", "cr", "dr", "ec", "xl", "xr", "cd", "xc", "la"}
SALTS = {"tartrate", "succinate", "hydrochloride", "hcl", "besylate", "maleate", "mesylate", "bisulfate", "hydrobromide"}
CATIONS = {"sodium", "calcium", "potassium"}
# the ingredient name ends at the first of these words
STOP = set(FORMS) | MODS | {"half", "quarter", "powder", "soln", "syr", "cadd", "ml", "oral", "rectal", "ophthalmic", "otic", "nasal",
                            "topical", "chew", "elixir", "enema", "gel", "lotion", "sachet", "packet", "iv", "additive", "epidural",
                            "neb", "nebule", "nebules", "cartridge", "kwikpen", "pen", "lozenge", "premix", "in"}
INSULIN = re.compile(r"^insulin (aspart|lispro|glargine|detemir|degludec|regular|nph|glulisine|icodec)(-[a-z]+)?\b")
SECOND = re.compile(r"^\s*[/+\-]\s*([a-z][a-z\-]{2,})\s+\d")   # "600 mg/lamivudine 300 mg"
NUM = r"\d[\d,]*(?:\.\d+)?"
STRENGTH = re.compile(rf"({NUM}(?:\s*[-+/]\s*{NUM})*)\s*(mg|mcg|g|int ?units?|units?|mmol|meq|%)(?![a-z])(\s*/\s*(?:{NUM}\s*)?(?:ml|l|g|actuation|dose|h|hr)\b)?", re.I)


def clean(text):
    t = re.sub(r"\$([^$]*)\$", r"\1", text or "")
    t = t.replace("\\times", " x ").replace("×", " x ").replace("~", " ").replace("\\%", "%")
    t = re.sub(r"\\(?:mathrm|text)\s*\{([^}]*)\}", r"\1", t)
    t = re.sub(r"\\frac\{(\d+)\}\{(\d+)\}", r"\1/\2", t).replace("\\", "").replace("{", "").replace("}", "")
    return re.sub(r"\s+", " ", t).strip()


def generic_key(label, brand=""):
    """ingredient|strength|form|modifiers, lower case (Tall Man lettering folds away)."""
    low = clean(label).lower()
    m = STRENGTH.search(low)
    strength = ""
    if m:
        strength = f"{m.group(1).replace(',', '')} {re.sub(r'^int ?', '', m.group(2))}{(m.group(3) or '').replace(' ', '')}"
    head = low[:m.start()] if m else low
    words = re.findall(r"[a-z][a-z\-']*", head)
    ing = []
    for w in words:
        if w in STOP and ing:
            break
        if w not in STOP:
            ing.append(w.rstrip("-"))
    while len(ing) > 1 and (ing[-1] in SALTS or (ing[-1] in CATIONS and ing[0] not in CATIONS)):
        ing.pop()
    name = " ".join(ing)
    ins = INSULIN.match(name)
    if ins:
        name = ins.group(0)
    lead = next(iter(re.findall(r"[a-z]+", brand.lower())), "")   # "semaglutide Ozempic ..." -> semaglutide
    if lead and f" {lead}" in name:
        name = name.split(f" {lead}")[0]
    second = SECOND.match(low[m.end():]) if m else None
    if second and second.group(1) not in STOP:
        name, strength = f"{name}-{second.group(1)}", ""
    all_words = re.findall(r"[a-z]+", low)
    form = next((FORMS[w] for w in all_words if w in FORMS), "")
    mods = sorted({w for w in all_words if w in MODS})
    if re.search(r"half[ -]?tab|\b1/2 tab", low):
        mods.append("half")
        form = "tab"
    if re.search(r"quarter[ -]?tab|\b1/4 tab", low):
        mods.append("quarter")
        form = "tab"
    return "|".join([name, strength, form, " ".join(mods)])


def visual_lines(page):
    lines = []
    for w in sorted(page.extract_words(keep_blank_chars=False, use_text_flow=False), key=lambda w: (w["top"], w["x0"])):
        if lines and abs(w["top"] - lines[-1][0]) <= 3:
            lines[-1][1].append(w)
        else:
            lines.append((w["top"], [w]))
    return [sorted(ws, key=lambda w: w["x0"]) for _, ws in lines]


def header_columns(words):
    found = {}
    for w in words:
        key = HEADERS.get(re.sub(r"[^a-z0-9]", "", w["text"].lower()))
        if key and key not in found:
            found[key] = w["x0"]
    return sorted((x, k) for k, x in found.items()) if len(found) == 4 else None


def parse_pdf(path):
    import pdfplumber
    rows, cols, stitched, suspicious, orphans = [], None, 0, [], []
    with pdfplumber.open(path) as pdf:
        for page_no, page in enumerate(pdf.pages, 1):
            for words in visual_lines(page):
                found = header_columns(words)
                if found:
                    cols = found
                    continue
                line = " ".join(w["text"] for w in words)
                if not cols or NOISE.search(line):
                    continue
                cell = {k: [] for _, k in cols}
                for w in words:
                    key = cols[0][1]
                    for x, k in cols:
                        if w["x0"] >= x - 4:
                            key = k
                    cell[key].append(w["text"])
                cell = {k: " ".join(v) for k, v in cell.items()}
                status = re.sub(r"[^a-z]", "", cell["status"].lower())
                prev = rows[-1] if rows else None
                wrapped_status = bool(prev) and prev["status"].endswith("-")
                if status and not wrapped_status:
                    rows.append(dict(cell, page=page_no))
                elif prev:
                    stitched += 1
                    if STRENGTH.search(cell["label"]) and re.search(r"\b(tab|cap|vial|inj)\b", cell["label"], re.I):
                        suspicious.append(f"p{page_no}: {line}")
                    for k, v in cell.items():
                        if v:
                            prev[k] = v if not prev[k] else prev[k] + ("" if prev[k].endswith("-") else " ") + v
                else:
                    orphans.append(f"p{page_no}: {line}")
    if cols is None:
        sys.exit("Header row with Label / Brand / RxDevice1 / Formulary not found: check the PDF has a text layer.")
    return rows, stitched, suspicious, orphans


def build(raw):
    out, bad = [], []
    for r in raw:
        label, brand = clean(r["label"]), clean(r["brand"])
        rx = clean(r["rxDevice1"])
        status = STATUSES.get(re.sub(r"[^a-z]", "", r["status"].lower()))
        key = generic_key(label, brand)
        if not status or not label or key.startswith("|") or "$" in label or "\ufffd" in label or "(cid:" in label:
            bad.append(f"p{r['page']}: label={label!r} status={r['status']!r}")
        if status and label:
            out.append({"label": label, "brand": brand, "rxDevice1": rx, "status": status, "genericKey": key})
    return out, bad


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("-o", "--out", default=str(OUT))
    a = ap.parse_args()
    raw, stitched, suspicious, orphans = parse_pdf(a.pdf)
    rows, bad = build(raw)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps({"source": Path(a.pdf).name, "rows": rows}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    missing = [r["label"] for r in rows if not r["rxDevice1"]]
    print(f"Rows parsed: {len(rows)} (wrapped lines stitched: {stitched})")
    for s, n in Counter(r["status"] for r in rows).most_common():
        print(f"  {s}: {n}")
    for title, items in (("Missing RxDevice1", missing), ("Malformed rows", bad),
                         ("Stitched lines that look like their own product (check these)", suspicious),
                         ("Lines before the first row", orphans)):
        print(f"{title}: {len(items)}")
        for x in items[:40]:
            print("    " + x)
    print("Wrote", a.out)


if __name__ == "__main__":
    main()
