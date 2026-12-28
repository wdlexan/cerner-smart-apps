#!/usr/bin/env python3
"""Refresh data/bc_med_prices.json from the BC PharmaCare LCA Master Spreadsheet.

Get the file from the PharmaCare "LCA and RDP data files" page, then either save it as CSV or pass the .xlsx
directly (.xlsx needs openpyxl):

    python3 scripts/update_bc_prices.py lca_current.csv [--effective 2026-12-03] [--data data/bc_med_prices.json]

For every entry in the JSON that has "lca_chemical" (the spreadsheet's "Chemical Name" values) the script sets:
  unit_price  the most common reimbursable price among the matching products (lower of Max Price and LCA Price),
              times "lca_units" (e.g. 2 for a 2 mL nebule, because liquids are priced per mL); ties -> the lowest
  coverage    "SA" if any matching product is flagged SA (limited coverage), otherwise "Reg"
Entries without "lca_chemical", or with no matching row, are left as they are (and reported).
To add a drug: add {"lca_chemical": [...], "unit_label": "tab"} under its "generic|strength" key and re-run.

Drugs that are not in the LCA spreadsheet (single-source brands, non-benefits) come from the PharmaCare Downloadable
Data File (pddf.zip from the "Downloadable drug data files" page). Pass the .zip or the .csv inside it the same way;
it updates the entries that have "pddf_generic" (the file's "Generic Nm" values): highest price among current
benefit records (brand products), coverage "Reg", "SA" (only a Special Authority plan) or "Non-Benefit" (no plan, or Plan W only). "lca_units" multiplies
here too (PEG 3350 powder is priced per gram, so 17).
"""
import argparse, collections, csv, io, json, os, re, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))


def norm(s):
    return re.sub(r"\s+", " ", str(s or "")).strip().upper()


def read_rows(path):
    if path.lower().endswith((".xlsx", ".xlsm")):
        import openpyxl
        return [["" if c is None else c for c in r]
                for r in openpyxl.load_workbook(path, read_only=True, data_only=True).active.iter_rows(values_only=True)]
    for enc in ("utf-8-sig", "cp1252"):
        try:
            with open(path, newline="", encoding=enc) as f:
                return list(csv.reader(f))
        except UnicodeDecodeError:
            continue
    sys.exit("Could not read " + path)


def price(v):
    try:
        x = float(str(v).replace("$", "").replace(",", "").strip())
    except ValueError:
        return None
    return x if x > 0 else None


def parse(rows):
    """-> {chemical name: [(unit price, is_sa, is_partial_rdp), ...]}"""
    head = None
    for i, r in enumerate(rows[:20]):
        names = [norm(c) for c in r]
        if "CHEMICAL NAME" in names and "MAX PRICE" in names:
            head, start = names, i + 1
            break
    if head is None:
        sys.exit('No header row with "Chemical Name" and "Max Price": is this the LCA master spreadsheet?')
    col = {n: head.index(n) for n in ("CHEMICAL NAME", "MAX PRICE", "LCA PRICE", "SA", "RDP") if n in head}
    out = collections.defaultdict(list)
    for r in rows[start:]:
        get = lambda n: r[col[n]] if n in col and col[n] < len(r) else ""
        prices = [p for p in (price(get("MAX PRICE")), price(get("LCA PRICE"))) if p]
        if norm(get("CHEMICAL NAME")) and prices:
            out[norm(get("CHEMICAL NAME"))].append((min(prices), norm(get("SA")) == "Y", norm(get("RDP")) == "RDP"))
    return out


def pddf_rows(path, wanted):
    """-> (as-of date, {generic name: current records}) from the PharmaCare Downloadable Data File"""
    if path.lower().endswith(".zip"):
        z = zipfile.ZipFile(path)
        stream = io.TextIOWrapper(z.open(z.namelist()[0]), encoding="latin-1", newline="")
    else:
        stream = open(path, newline="", encoding="latin-1")
    with stream:
        rd = csv.reader(stream)
        head = [norm(c) for c in next(rd)]
        col = {n: head.index(n) for n in ("DIN/PIN", "PLAN", "REC EFF DATE", "REC END DATE", "GENERIC NM", "MAX PRICE", "LCA PRICE")}
        latest, asof = {}, ""
        for r in rd:
            d = {n: r[i].strip() for n, i in col.items()}
            asof = max(asof, d["REC EFF DATE"])
            if norm(d["GENERIC NM"]) in wanted:
                k = (d["DIN/PIN"], d["PLAN"])
                if k not in latest or d["REC EFF DATE"] > latest[k]["REC EFF DATE"]:
                    latest[k] = d
    out = collections.defaultdict(list)
    for d in latest.values():
        if d["REC END DATE"] >= asof:
            out[norm(d["GENERIC NM"])].append(d)
    return asof, out


def is_pddf(path):
    if path.lower().endswith(".zip"):
        return True
    if not path.lower().endswith(".csv"):
        return False
    with open(path, encoding="latin-1") as f:
        return "GENERIC NM" in norm(f.readline())


def refresh_pddf(data, path):
    entries = {k: e for k, e in data["prices"].items() if e.get("pddf_generic")}
    asof, table = pddf_rows(path, {norm(g) for e in entries.values() for g in e["pddf_generic"]})
    updated, missing = [], []
    for key, e in entries.items():
        rows = [x for g in e["pddf_generic"] for x in table.get(norm(g), [])]
        if not rows:
            missing.append(key)
            continue
        benefit = [x for x in rows if x["PLAN"] not in ("NB", "SA")]
        covered = benefit or [x for x in rows if x["PLAN"] == "SA"]
        prices = [p for p in (price(x["MAX PRICE"]) for x in covered) if p]
        plans = sorted({x["PLAN"] for x in benefit})
        e["coverage"] = "Non-Benefit" if plans == ["W"] or not covered else "Reg" if benefit else "SA"
        e["unit_price"] = round(max(prices) * e.get("lca_units", 1), 4) if prices else None
        e["as_of"] = "%s-%s-%s" % (asof[:4], asof[4:6], asof[6:8])
        notes = [e.get("remark", "")]
        if plans == ["W"]:
            notes.append("covered for Plan W (First Nations Health Benefits) only")
        elif benefit and "I" not in plans:
            notes.append("benefit under Plans %s; not listed for Fair PharmaCare" % ", ".join(plans))
        e["notes"] = "; ".join(n for n in notes if n)
        updated.append(key)
    return updated, missing


def refresh(data, table):
    updated, missing = [], []
    for key, e in data["prices"].items():
        if not e.get("lca_chemical"):
            continue
        rows = [x for c in e["lca_chemical"] for x in table.get(norm(c), [])]
        if not rows:
            missing.append(key)
            continue
        counts = collections.Counter(round(x[0], 4) for x in rows)
        common = min(p for p, n in counts.items() if n == max(counts.values()))
        e["unit_price"] = round(common * e.get("lca_units", 1), 4)
        e["coverage"] = "SA" if any(x[1] for x in rows) else "Reg"
        notes = [e.get("remark", "")]
        if e["coverage"] == "SA":
            notes.append("Special Authority")
        elif any(x[2] for x in rows):
            notes.append("Reference Drug Program: coverage may be partial")
        e["notes"] = "; ".join(n for n in notes if n)
        updated.append(key)
    return updated, missing


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", help="LCA master spreadsheet (.csv or .xlsx), or the PharmaCare data file (.zip or .csv)")
    ap.add_argument("--data", default=os.path.join(HERE, "..", "data", "bc_med_prices.json"))
    ap.add_argument("--effective", help="effective date of the spreadsheet, YYYY-MM-DD")
    a = ap.parse_args()
    with open(a.data, encoding="utf-8") as f:
        data = json.load(f)
    pddf = is_pddf(a.source)
    updated, missing = refresh_pddf(data, a.source) if pddf else refresh(data, parse(read_rows(a.source)))
    if not updated:
        sys.exit("Nothing matched; %s was not changed." % a.data)
    if a.effective and not pddf:
        data["effective"] = a.effective
    with open(a.data, "w", encoding="utf-8") as f:
        f.write("{\n" + "".join(" %s: %s,\n" % (json.dumps(k), json.dumps(v)) for k, v in data.items() if k != "prices"))
        f.write(' "prices": {\n' + ",\n".join("  %s: %s" % (json.dumps(k), json.dumps(v)) for k, v in data["prices"].items()) + "\n }\n}\n")
    print("updated %d entries" % len(updated))
    if missing:
        print("not found in this file (kept as before): " + ", ".join(missing))


if __name__ == "__main__":
    main()
