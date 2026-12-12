"""python scripts/test_fetch_daily_pearl.py - offline checks for fetch_daily_pearl.py with canned PubMed XML (SYNTHETIC, no network)."""
import json, os, sys, tempfile, importlib.util
here = os.path.dirname(os.path.abspath(__file__))
tmp = tempfile.mkdtemp(); os.environ["PEARLS_FILE"] = os.path.join(tmp, "data", "daily_pearls.json"); os.environ.pop("ANTHROPIC_API_KEY", None)
spec = importlib.util.spec_from_file_location("fdp", os.path.join(here, "fetch_daily_pearl.py")); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
def art(pmid, abbr, title, ptype, body, year="2026"):
    return f"""<PubmedArticle><MedlineCitation><PMID>{pmid}</PMID><Article><Journal><JournalIssue><PubDate><Year>{year}</Year></PubDate></JournalIssue><Title>Full {abbr}</Title><ISOAbbreviation>{abbr}</ISOAbbreviation></Journal>
<ArticleTitle>{title}</ArticleTitle><Abstract><AbstractText Label="BACKGROUND">Background text.</AbstractText><AbstractText Label="PATIENTS">Adults hospitalized with community-acquired pneumonia were randomized to short versus long antibiotic courses.</AbstractText><AbstractText Label="CONCLUSIONS">{body}</AbstractText></Abstract>
<PublicationTypeList><PublicationType>{ptype}</PublicationType></PublicationTypeList></Article><MeshHeadingList><MeshHeading><DescriptorName>Pneumonia</DescriptorName></MeshHeading></MeshHeadingList></MedlineCitation>
<PubmedData><ArticleIdList><ArticleId IdType="doi">10.1000/x{pmid}</ArticleId></ArticleIdList></PubmedData></PubmedArticle>"""
xml = "<PubmedArticleSet>" + art("111", "N Engl J Med", "Five versus ten days of antibiotics for hospitalized patients with pneumonia and sepsis in the ICU today", "Randomized Controlled Trial", "Five days was noninferior to ten days. **Bold** markdown here. Third sentence. ") + art("222", "Chest", "A minor dermatology trial", "Clinical Trial", "No change.") + art("333", "Some Other J", "Off list", "Meta-Analysis", "x.") + "</PubmedArticleSet>"
arts = m.parse_articles(xml.encode()); assert len(arts) == 3 and arts[0]["doi"] == "10.1000/x111" and arts[0]["year"] == "2026"
best = m.pick(arts, set()); assert best["pmid"] == "111"
assert m.pick(arts, {"111"})["pmid"] == "222" and m.pick([arts[2]], set()) is None
e = m.build_entry(best, "2026-12-13")
assert list(e) == ["id","date","pmid","doi","status","category","headline","takeaway","population","guardrails","source","url"], list(e)
assert e["id"] == "pearl-2026-12-13" and e["status"] == "draft" and e["category"] == "Infectious Disease"
assert len(e["headline"].split()) <= 12 and not e["headline"].endswith(" and") and not any(c in e["takeaway"] + e["headline"] for c in "*#`_") and len(m.sentences(e["takeaway"])) <= 2
assert e["source"] == "N Engl J Med (2026) • PMID: 111" and e["url"] == "https://pubmed.ncbi.nlm.nih.gov/111/" and e["guardrails"] and "hospitalized" in e["population"]
# run main() with the network functions stubbed: prepend, dedupe, cap, same-day rerun
m.search_pmids = lambda: ["111", "222"]; m.fetch_articles = lambda ids: arts
assert m.main([]) == 0; s = m.load_store(); assert [x["pmid"] for x in s] == ["111"]
m.main([]); assert len(m.load_store()) == 1                      # same day: no second entry
s[0]["id"] = "pearl-2000-01-01"; m.save_store(s); m.main([]); s = m.load_store(); assert [x["pmid"] for x in s] == ["222", "111"], s   # 111 is deduped, 222 prepended
m.save_store([{"id": "pearl-%d" % i, "pmid": str(1000 + i)} for i in range(365)]); m.main([]); assert len(m.load_store()) == 365 and m.load_store()[0]["pmid"] == "111"
print("ok: fetch_daily_pearl offline checks passed")
