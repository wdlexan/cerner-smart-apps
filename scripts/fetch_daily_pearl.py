#!/usr/bin/env python3
"""Daily hospital-medicine pearl candidate.

Searches PubMed (NCBI E-utilities: esearch + efetch) for human clinical trials, guidelines and
meta-analyses published in the last 3 days in high-yield internal / hospital medicine journals,
picks the single most inpatient-relevant article that is not already in data/daily_pearls.json,
turns it into a structured pearl and prepends it as a DRAFT (never active) entry.

Standard library only. If ANTHROPIC_API_KEY is set and the optional `anthropic` package is
installed, Claude writes the category / headline / takeaway / population / guardrails fields;
otherwise (or if that call fails) they are extracted from the structured abstract.

Usage: python scripts/fetch_daily_pearl.py [--dry-run]
Env:   ANTHROPIC_API_KEY (optional), PEARL_MODEL (optional), NCBI_API_KEY (optional),
       PEARLS_FILE (optional path override, used by tests)
Decision support only: every entry is a draft for human review.
"""
import datetime
import json
import os
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
TOOL = "cerner-smart-apps-daily-pearl"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PEARLS_FILE = os.environ.get("PEARLS_FILE") or os.path.join(ROOT, "data", "daily_pearls.json")
MAX_ENTRIES = 365
WINDOW_DAYS = int(os.environ.get("PEARL_WINDOW_DAYS") or 3)   # workflow_dispatch input "days" can widen it for a first seed
RETMAX = 60

# PubMed journal abbreviations -> relevance weight (higher = more practice-changing for hospitalists)
JOURNALS = {
    "N Engl J Med": 6, "JAMA": 5, "Lancet": 5, "Ann Intern Med": 5, "BMJ": 4,
    "JAMA Intern Med": 5, "J Hosp Med": 5, "Chest": 3, "Crit Care Med": 3,
}
PUB_TYPES = ["Randomized Controlled Trial", "Clinical Trial", "Practice Guideline", "Guideline", "Meta-Analysis"]
PUB_TYPE_WEIGHT = {"Practice Guideline": 5, "Guideline": 5, "Meta-Analysis": 4, "Randomized Controlled Trial": 4, "Clinical Trial": 2}
INPATIENT_TERMS = [
    "hospitalized", "hospitalised", "inpatient", "in-hospital", "hospital medicine", "hospitalist", "admitted",
    "intensive care", "icu", "sepsis", "septic", "pneumonia", "heart failure", "acute kidney", "anticoagul",
    "pulmonary embol", "venous thromboembol", "gastrointestinal bleed", "delirium", "copd exacerbation",
    "diabetic ketoacidosis", "cellulitis", "urinary tract infection", "bacteremia", "transfusion", "discharge",
    "readmission", "antibiotic", "myocardial infarction", "atrial fibrillation", "stroke", "cirrhosis", "covid",
]
CATEGORIES = [  # (category, keywords) first match with the most hits wins
    ("Infectious Disease", ["infect", "sepsis", "septic", "antibiotic", "antimicrobial", "pneumonia", "bacter", "cellulitis", "covid", "virus", "urinary tract", "vaccin"]),
    ("Cardiology", ["cardi", "heart failure", "myocardial", "atrial fibrillation", "coronary", "hypertens", "anticoagul", "arrhythm", "troponin"]),
    ("Nephrology", ["kidney", "renal", "dialysis", "creatinine", "hyponatremia", "hyperkalemia", "electrolyte", "diuretic"]),
    ("Pulmonology", ["pulmonary", "copd", "asthma", "respiratory", "ventilat", "oxygen", "pleural", "pneumothorax", "lung"]),
    ("Hematology", ["anemia", "transfusion", "thrombo", "bleeding", "hemorrhage", "platelet", "coagul", "sickle", "embol"]),
]
DEFAULT_CATEGORY = "General Internal Medicine"
ALLOWED_CATEGORIES = [c for c, _ in CATEGORIES] + [DEFAULT_CATEGORY]


def http(url, data=None, headers=None, timeout=45):
    req = urllib.request.Request(url, data=data, headers=dict({"User-Agent": TOOL}, **(headers or {})))
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def eutils(endpoint, **params):
    params.update({"tool": TOOL})
    if os.environ.get("NCBI_API_KEY"):
        params["api_key"] = os.environ["NCBI_API_KEY"]
    return http(EUTILS + endpoint + "?" + urllib.parse.urlencode(params))


# ---------------------------------------------------------------- PubMed
def build_term():
    journals = " OR ".join('"%s"[ta]' % j for j in JOURNALS)
    types = " OR ".join('"%s"[pt]' % t for t in PUB_TYPES)
    # Brand-new records are not MEDLINE-indexed yet (no [pt] tags, no humans[mh]), so also accept study-design words in the title / abstract
    # and exclude only records that are explicitly animal-only.
    design = '(randomized[tiab] OR randomised[tiab] OR "meta-analysis"[tiab] OR "systematic review"[tiab] OR guideline[ti] OR guidelines[ti] OR "practice guideline"[tiab])'
    return "(%s) AND (%s OR %s) AND hasabstract NOT (animals[mh] NOT humans[mh])" % (journals, types, design)


def search_pmids():
    raw = eutils("esearch.fcgi", db="pubmed", term=build_term(), datetype="edat", reldate=WINDOW_DAYS,
                 retmax=RETMAX, sort="date", retmode="json")
    return json.loads(raw).get("esearchresult", {}).get("idlist", [])


def text_of(el):
    return re.sub(r"\s+", " ", "".join(el.itertext())).strip() if el is not None else ""


def parse_articles(xml_bytes):
    out = []
    for art in ET.fromstring(xml_bytes).findall(".//PubmedArticle"):
        pmid = text_of(art.find(".//MedlineCitation/PMID"))
        if not pmid:
            continue
        abstract = []
        for ab in art.findall(".//Abstract/AbstractText"):
            abstract.append((ab.get("Label") or "", text_of(ab)))
        year = (text_of(art.find(".//Journal/JournalIssue/PubDate/Year"))
                or text_of(art.find(".//ArticleDate/Year"))
                or (re.search(r"\d{4}", text_of(art.find(".//Journal/JournalIssue/PubDate/MedlineDate"))) or [""])[0]
                or str(datetime.date.today().year))
        doi = ""
        for aid in art.findall(".//PubmedData/ArticleIdList/ArticleId"):
            if aid.get("IdType") == "doi":
                doi = text_of(aid)
        out.append({
            "pmid": pmid, "doi": doi, "title": text_of(art.find(".//ArticleTitle")),
            "journal_abbr": text_of(art.find(".//Journal/ISOAbbreviation")) or text_of(art.find(".//MedlineJournalInfo/MedlineTA")),
            "journal": text_of(art.find(".//Journal/Title")), "year": year, "abstract": abstract,
            "pub_types": [text_of(p) for p in art.findall(".//PublicationTypeList/PublicationType")],
            "mesh": [text_of(m) for m in art.findall(".//MeshHeadingList/MeshHeading/DescriptorName")],
        })
    return out


def fetch_articles(pmids):
    if not pmids:
        return []
    return parse_articles(eutils("efetch.fcgi", db="pubmed", id=",".join(pmids), retmode="xml"))


# ---------------------------------------------------------------- selection
def journal_key(a):
    for name in (a["journal_abbr"], a["journal"]):
        for j in JOURNALS:
            if name.lower().rstrip(".") == j.lower():
                return j
    return None


def abstract_text(a):
    return " ".join(t for _, t in a["abstract"])


def score(a):
    blob = (a["title"] + " " + abstract_text(a) + " " + " ".join(a["mesh"])).lower()
    s = JOURNALS.get(journal_key(a), 0)
    s += max([PUB_TYPE_WEIGHT.get(t, 0) for t in a["pub_types"]] or [0])
    s += min(sum(1 for t in INPATIENT_TERMS if t in blob), 8) * 1.5
    if re.search(r"randomi[sz]ed", blob):
        s += 2   # not yet tagged with a publication type
    if re.search(r"\b(hospitali[sz]ed|inpatients?|in-hospital)\b", blob):
        s += 3
    if re.search(r"\b(mortality|death|readmission|length of stay)\b", blob):
        s += 1
    return s


def pick(articles, seen):
    cands = [a for a in articles if a["pmid"] not in seen and a["abstract"] and journal_key(a)]
    return max(cands, key=lambda a: (score(a), int(a["pmid"]))) if cands else None


# ---------------------------------------------------------------- text helpers
def plain(s):
    s = re.sub(r"[*_`#>~|]+", "", str(s or ""))
    s = re.sub(r"\[(.*?)\]\(.*?\)", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def sentences(s):
    return [x.strip() for x in re.split(r"(?<=[.!?])\s+(?=[A-Z(])", plain(s)) if x.strip()]


def clamp_headline(s, n=12):
    words = plain(s).rstrip(".").split()
    cut = len(words) > n
    words = words[:n]
    while cut and words and words[-1].lower().strip(",;:") in {"and", "or", "of", "with", "in", "for", "the", "a", "an", "to", "versus", "vs", "on", "among", "at", "by"}:
        words.pop()   # do not end a shortened headline on a dangling connector
    return " ".join(words).rstrip(",;:")


def clamp_takeaway(s, n=2):
    ss = sentences(s)[:n]
    out = " ".join(ss)
    return out if out.endswith((".", "!", "?")) else out + "."


def section(a, *labels):
    for lab, txt in a["abstract"]:
        if any(l in lab.lower() for l in labels):
            return txt
    return ""


def guess_category(a):
    blob = (a["title"] + " " + abstract_text(a) + " " + " ".join(a["mesh"])).lower()
    best, hits = DEFAULT_CATEGORY, 0
    for cat, kws in CATEGORIES:
        n = sum(blob.count(k) for k in kws)
        if n > hits:
            best, hits = cat, n
    return best


# ---------------------------------------------------------------- fields: fallback + Claude
def fallback_fields(a):
    concl = section(a, "conclusion", "interpretation", "implication") or (a["abstract"][-1][1] if a["abstract"] else "")
    concl = re.sub(r"\((?:Funded|Supported) by[^)]*\)\.?", "", concl or "")   # drop funding / registry boilerplate
    take = clamp_takeaway(concl or a["title"])
    pop = section(a, "participants", "patients", "population", "setting")
    if not pop:
        m = re.search(r"(?:enrolled|included|randomi[sz]ed|among|in)\s+([^.]{20,200}\b(?:patients|adults|participants|trials|studies)[^.]{0,120})", abstract_text(a), re.I)
        pop = m.group(0) if m else section(a, "method", "design") or a["title"]
    pop = sentences(pop)[0] if sentences(pop) else plain(pop)
    kind = "meta-analysis" if "Meta-Analysis" in a["pub_types"] else "guideline" if any("Guideline" in t for t in a["pub_types"]) else "trial"
    guard = [
        "Applies only to patients who match the study population above; do not extend to children, pregnancy or other excluded groups without reading the full text.",
        "Check the full text for the exclusion criteria and contraindications before acting, and do not apply it when the patient is excluded or the intervention is contraindicated.",
        "A single %s is not a protocol change by itself; confirm against local guidelines and consult the relevant service." % kind,
    ]
    return {"category": guess_category(a), "headline": clamp_headline(a["title"]), "takeaway": take, "population": plain(pop), "guardrails": guard}


PROMPT = """You write one concise clinical pearl for inpatient hospitalists from a single PubMed article.
Use ONLY facts in the article text below; do not add numbers or claims that are not stated. Plain text only: no Markdown, bullets, asterisks, hashes or backticks.
Return ONLY a JSON object with exactly these keys:
"category": one of %s
"headline": at most 12 words
"takeaway": 1-2 sentences, actionable for inpatient hospitalists
"population": who was studied / who it applies to (one sentence)
"guardrails": array of 2-4 short strings: explicit contraindications, exclusions or negation rules so the pearl is not misapplied (patients excluded from the study, settings it does not cover, when not to apply it)

Title: %s
Journal: %s (%s)
Publication types: %s
Abstract:
%s
"""


def claude_fields(a):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return None
    try:
        import anthropic
        client = anthropic.Anthropic(api_key=key)
        msg = client.messages.create(
            model=os.environ.get("PEARL_MODEL", "claude-sonnet-5-5"), max_tokens=900,
            messages=[{"role": "user", "content": PROMPT % (", ".join(ALLOWED_CATEGORIES), a["title"], a["journal"], a["year"],
                                                             ", ".join(a["pub_types"]), "\n".join("%s: %s" % (l, t) if l else t for l, t in a["abstract"]))}])
        raw = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text")
        data = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
        guard = [plain(g) for g in data.get("guardrails", []) if plain(g)]
        out = {"category": plain(data.get("category")), "headline": clamp_headline(data.get("headline")), "takeaway": clamp_takeaway(data.get("takeaway")),
               "population": plain(data.get("population")), "guardrails": guard}
        if out["category"] not in ALLOWED_CATEGORIES:
            out["category"] = guess_category(a)
        if not (out["headline"] and out["takeaway"] and out["population"] and guard):
            raise ValueError("incomplete fields")
        return out
    except Exception as e:  # SDK missing, API/network error, bad JSON: use the extraction fallback
        print("Claude synthesis skipped (%s: %s); using abstract extraction." % (type(e).__name__, e), file=sys.stderr)
        return None


def build_entry(a, today):
    f = claude_fields(a) or fallback_fields(a)
    return {
        "id": "pearl-" + today, "date": today, "pmid": a["pmid"], "doi": a["doi"], "status": "draft",
        "category": f["category"], "headline": f["headline"], "takeaway": f["takeaway"], "population": f["population"],
        "guardrails": f["guardrails"],
        "source": "%s (%s) • PMID: %s" % (a["journal_abbr"] or a["journal"], a["year"], a["pmid"]),
        "url": "https://pubmed.ncbi.nlm.nih.gov/%s/" % a["pmid"],
    }


# ---------------------------------------------------------------- store
def load_store(path=PEARLS_FILE):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError("%s must contain a JSON array" % path)
    return data


def save_store(items, path=PEARLS_FILE):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(items[:MAX_ENTRIES], f, indent=2, ensure_ascii=False)
        f.write("\n")


def main(argv=None):
    dry = "--dry-run" in (argv if argv is not None else sys.argv[1:])
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    store = load_store()
    if not os.path.exists(PEARLS_FILE) and not dry:
        save_store(store)
    if any(x.get("id") == "pearl-" + today for x in store):
        print("A pearl for %s already exists; nothing to do." % today)
        return 0
    seen = {str(x.get("pmid")) for x in store}
    try:
        ids = search_pmids()
        arts = fetch_articles(ids)
        art = pick(arts, seen)
        print("PubMed: %d hits in the last %d days, %d fetched, %d new in the listed journals with an abstract." % (len(ids), WINDOW_DAYS, len(arts), len([a for a in arts if a["pmid"] not in seen and a["abstract"] and journal_key(a)])))
    except Exception as e:  # network / NCBI error: fail the run visibly, leave the file untouched
        print("PubMed request failed: %s: %s" % (type(e).__name__, e), file=sys.stderr)
        return 1
    if not art:
        print("No new eligible article in the last %d days; file unchanged." % WINDOW_DAYS)
        return 0
    entry = build_entry(art, today)
    print(json.dumps(entry, indent=2, ensure_ascii=False))
    if not dry:
        save_store([entry] + store)
        print("Prepended draft pearl for PMID %s (%d entries)." % (entry["pmid"], min(len(store) + 1, MAX_ENTRIES)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
