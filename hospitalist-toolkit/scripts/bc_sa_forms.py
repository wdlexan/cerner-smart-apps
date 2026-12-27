#!/usr/bin/env python3
"""Rebuild the BC PharmaCare Special Authority form index and raw AcroForm schema.

    python3 -I scripts/bc_sa_forms.py TMP_DIR      (needs pypdf; run from hospitalist-toolkit/)

Writes data/bc_sa_forms_index.json and data/bc_sa_form_fields.json. Blank PDFs go to TMP_DIR (not committed; delete afterwards).
"""
import datetime, html, json, os, re, sys, urllib.request
from pypdf import PdfReader

PAGE = ("https://www2.gov.bc.ca/gov/content/health/practitioner-professional-resources/pharmacare/programs/"
        "special-authority/special-authority-request-forms-drugs-medical-devices-and-supplies")


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "sa-forms-indexer"}), timeout=90) as r:
        return r.read()


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s)).replace("\u200b", "")).strip()


def parse(page):
    forms, other = {}, []
    # each category is an accordion panel: a panel-title followed by its table(s)
    for panel in re.split(r'<div class="panel-title">', page)[1:]:
        cat = clean(panel.split("</div>")[0])
        for row in re.findall(r"<tr.*?</tr>", panel, re.S | re.I):
            cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S | re.I)
            link = re.search(r'href="([^"]+?\.pdf)"', row, re.I)
            if len(cells) < 2 or not link:
                continue
            url = urllib.request.urljoin(PAGE, html.unescape(link.group(1))).replace("http://", "https://")
            title = re.sub(r"\s*\(PDF[^)]*\)\s*$", "", clean(cells[1]))
            num = re.fullmatch(r"(\d{4})", clean(cells[0]))
            if not num:  # unnumbered documents and the repeated row with an empty number cell
                other.append({"title": title, "condition": cat, "form_url": url})
                continue
            code = "HLTH " + num.group(1)
            f = forms.setdefault(code, {"title": title, "condition": cat, "conditions": [], "form_url": url})
            if cat not in f["conditions"]:
                f["conditions"].append(cat)
    known = {f["form_url"] for f in forms.values()}
    return forms, [o for o in other if o["form_url"] not in known]


def schema(path):
    reader = PdfReader(path)
    fields = reader.get_fields() or {}
    out = []
    for name, f in fields.items():
        ft, ff = f.get("/FT"), int(f.get("/Ff", 0) or 0)
        if ft is None:
            continue  # parent node only
        kind = {"/Tx": "text", "/Ch": "choice", "/Sig": "signature"}.get(ft)
        if ft == "/Btn":
            kind = "pushbutton" if ff & (1 << 16) else "radio" if ff & (1 << 15) else "checkbox"
        row = {"name": name, "type": kind or str(ft)}
        if f.get("/TU"):
            row["label"] = str(f["/TU"])
        if f.get("/_States_"):
            row["states"] = [str(s) for s in f["/_States_"] if str(s) != "/Off"]
        out.append(row)
    root = reader.trailer["/Root"]
    xfa = "/AcroForm" in root and "/XFA" in root["/AcroForm"].get_object()
    return {"pages": len(reader.pages), "xfa": xfa, "fields": out}


def main():
    tmp = sys.argv[1]
    os.makedirs(tmp, exist_ok=True)
    forms, other = parse(get(PAGE).decode("utf-8", "replace"))
    raw = {}
    for code, f in sorted(forms.items()):
        path = os.path.join(tmp, code.replace(" ", "_") + ".pdf")
        try:
            if not os.path.exists(path):
                with open(path, "wb") as fh:
                    fh.write(get(f["form_url"]))
            raw[code] = schema(path)
        except Exception as e:  # keep going; the report lists it
            raw[code] = {"error": "%s: %s" % (type(e).__name__, e), "fields": []}
    meta = {"source": PAGE, "retrieved": datetime.date.today().isoformat()}
    with open("data/bc_sa_forms_index.json", "w") as fh:
        json.dump(dict(meta, forms=dict(sorted(forms.items())), unnumbered=other), fh, indent=1, ensure_ascii=False)
    with open("data/bc_sa_form_fields.json", "w") as fh:
        json.dump(dict(meta, forms=raw), fh, separators=(",", ":"), ensure_ascii=False)
    print(len(forms), "forms,", len(other), "unnumbered documents")
    for code, s in raw.items():
        n = {}
        for x in s["fields"]:
            n[x["type"]] = n.get(x["type"], 0) + 1
        print(code, s.get("pages"), "XFA" if s.get("xfa") else "", s.get("error", ""), n)


if __name__ == "__main__":
    main()
