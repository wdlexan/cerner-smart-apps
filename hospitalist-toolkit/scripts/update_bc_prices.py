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
"""
import argparse, collections, csv, json, os, re, sys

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
    ap.add_argument("source", help="LCA master spreadsheet (.csv or .xlsx)")
    ap.add_argument("--data", default=os.path.join(HERE, "..", "data", "bc_med_prices.json"))
    ap.add_argument("--effective", help="effective date of the spreadsheet, YYYY-MM-DD")
    a = ap.parse_args()
    with open(a.data, encoding="utf-8") as f:
        data = json.load(f)
    updated, missing = refresh(data, parse(read_rows(a.source)))
    if not updated:
        sys.exit("Nothing matched; %s was not changed." % a.data)
    if a.effective:
        data["effective"] = a.effective
    with open(a.data, "w", encoding="utf-8") as f:
        f.write("{\n" + "".join(" %s: %s,\n" % (json.dumps(k), json.dumps(v)) for k, v in data.items() if k != "prices"))
        f.write(' "prices": {\n' + ",\n".join("  %s: %s" % (json.dumps(k), json.dumps(v)) for k, v in data["prices"].items()) + "\n }\n}\n")
    print("updated %d entries" % len(updated))
    if missing:
        print("not found in this file (kept as before): " + ", ".join(missing))


if __name__ == "__main__":
    main()
