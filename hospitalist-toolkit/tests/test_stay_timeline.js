const assert = require("assert"), S = require("../js/stay-timeline.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// dates: full, partial, ambiguous, garbage
ok(S.parseDate("2026-12-03") === "2026-12-03" && S.parseDate("Dec 3", "2026-12-01") === "2026-12-03" && S.parseDate("3 Dec", "2026-12-01") === "2026-12-03", "iso / month-name dates");
ok(S.parseDate("12/03", "2026-12-01") === "2026-12-03" && S.parseDate("25/12", "2026-12-01") === "2026-12-25", "numeric partial dates");
ok(S.parseDate("Jan 2", "2026-12-28") === "2027-01-02", "year rolls over after a December admission");
["", null, undefined, "yesterday", "2026-13-45", "Dec", "2026-12", "Feb 31"].forEach((x) => ok(S.parseDate(x, "2026-12-01") === "", "unparseable: " + x));
// meds line parsing: plans, negation and routine drugs are ignored
const lm = (t) => S.lineMeds(t).map((e) => e.kind + ":" + e.items.join("+"));
ok(lm("Start IV furosemide 40 mg BID").join() === "start:IV furosemide 40 mg BID", "start diuretic");
ok(lm("Held amlodipine and ramipril due to low BP").join() === "hold:amlodipine+ramipril", "hold two antihypertensives");
ok(lm("Increased furosemide to 80 mg").join() === "change:furosemide to 80 mg", "dose change");
ok(lm("will start apixaban tomorrow").length === 0 && lm("not started on antibiotics").length === 0 && lm("started acetaminophen").length === 0, "plans / negation / routine drugs skipped");
// full record: grouping into the two lanes by day
const p = { admitDate: "2026-12-01", discharge: { edd: "2026-12-07" },
  notes: [
    { date: "2026-12-02", text: "# Problem: CHF\n- **Start** IV furosemide 40 mg BID\n- Hold amlodipine\n- Weight 84.0 kg\nOrthostatics positive" },
    { date: "Dec 3", text: "Net -1.8 L overnight. Weight 82.6 kg. Start hip protectors and physio\nPT seen by physio today" },
    { date: "", text: "Dec 4: switched ceftriaxone IV to PO\nrestarted amlodipine\nstarted something unclear" }],
  labs: [{ name: "Creatinine", value: 96, unit: "umol/L", date: "2026-12-01" }, { name: "Creatinine", value: 142, unit: "umol/L", date: "2026-12-03" }, { name: "Lactate", value: 3.1, date: "2026-12-01" }, { name: "Lactate", value: 1.4, date: "2026-12-02" }, { name: "Hemoglobin", value: 11.2, unit: "g/dL", date: "2026-12-02" }, { name: "Hemoglobin", value: 9.9, unit: "g/dL", date: "2026-12-04" }, { name: "Platelets", value: 200, date: "2026-12-02" }],
  abx: [{ drug: "Ceftriaxone", route: "IV", start: "2026-12-01", days: 5 }],
  imaging: [{ date: "2026-12-02", type: "CT head" }], consults: [{ service: "GI", date: "2026-12-03", status: "Requested" }] };
const m = S.build(p), at = (d, lane) => m.events.filter((e) => e.date === d && e.lane === lane).map((e) => e.text);
ok(!m.empty && m.days.join() === "2026-12-01,2026-12-02,2026-12-03,2026-12-04,2026-12-07", "days sorted, only days with events: " + m.days);
ok(at("2026-12-01", "meds").join() === "Started Ceftriaxone IV" && at("2026-12-02", "meds").some((t) => /^Started IV furosemide/.test(t)) && at("2026-12-02", "meds").includes("Held amlodipine"), "meds lane by day");
ok(at("2026-12-04", "meds").some((t) => /^Changed ceftriaxone/.test(t)) && m.undated.some((u) => u.text === "Started amlodipine"), "a line's own date places it; undated lines of an undated note go to Date unknown ('restarted' = start)");
ok(at("2026-12-03", "meds").some((t) => /hip protectors/.test(t)), "hip protection / physio treatment");
ok(at("2026-12-03", "traj").includes("Net fluid −1.8 L") && at("2026-12-03", "traj").some((t) => /^Weight 82.6 kg \(down 1.4\)/.test(t)), "net fluid + weight shift");
ok(at("2026-12-02", "traj").includes("Orthostatic positive") && at("2026-12-02", "traj").includes("CT Head") && at("2026-12-03", "traj").includes("Consult: GI (Requested)"), "orthostatic, imaging, consult milestones");
ok(at("2026-12-03", "traj").some((t) => /^Cr 142/.test(t)) && at("2026-12-02", "traj").includes("Lactate cleared: 1.4 (was 3.1)") && at("2026-12-04", "traj").some((t) => /^Hb 99/.test(t)), "lab inflections (Cr rise, lactate cleared, Hb drop)");
ok(at("2026-12-01", "traj").includes("Admitted") && at("2026-12-07", "traj").includes("Target discharge") && !m.events.some((e) => /Planned end/.test(e.text)), "admission / target discharge; no standalone planned-end rows");
ok(!m.events.some((e) => /platelet/i.test(e.text)), "routine normal labs are not listed");
// rendering: both lane headings, plain text, no Markdown symbols, escaped
const h = S.html(m); ok(/Meds &amp; Interventions/.test(h) && /Trajectory &amp; Milestones/.test(h) && !/[*#`_]/.test(h.replace(/<[^>]*>/g, "")), "html lanes, no Markdown symbols");
ok(!/\*\*|^#/m.test(S.text(m)) && /- Dec 2 \(D2\): .*Orthostatic positive/.test(S.text(m)), "text copy is plain");
ok(!/<script/.test(S.html(S.build({ admitDate: "2026-12-01", notes: [{ date: "2026-12-02", text: "start furosemide <script>x</script>" }, { date: "2026-12-03", text: "start insulin" }] }))), "html escaped");
// sparse / broken data: never throws, clear fallback
[undefined, null, {}, { notes: "x", labs: {}, abx: [null, 3], snaps: 5 }, { admitDate: "garbage", notes: [null, { text: 5 }, { date: "??", text: "started furosemide" }] }, { notes: [{ date: "2026-12-02", text: "start furosemide" }] }].forEach((r, i) => {
  let mm; assert.doesNotThrow(() => { mm = S.build(r); S.html(mm); S.text(mm); }, "sparse " + i); n++;
  ok(Array.isArray(mm.days) && Array.isArray(mm.undated) && typeof mm.empty === "boolean", "model shape " + i);
});
const e0 = S.build({}); ok(e0.empty && /Not enough dated events/.test(S.html(e0)) && !/stlHead/.test(S.html(e0)), "empty fallback message, no grid");
const e1 = S.build({ notes: [{ date: "??", text: "started furosemide; held ramipril" }, { text: "Hold ramipril" }] }); ok(e1.empty && e1.days.length === 0 && e1.undated.length >= 1 && /Date unknown/.test(S.html(e1)), "undated items listed separately");
const e2 = S.build({ admitDate: "2026-12-01", notes: [{ date: "2026-12-02", text: "start furosemide" }] }); ok(e2.empty && /Not enough dated events/.test(S.html(e2)) && /Started furosemide/.test(S.html(e2)), "one dated event = fallback message, the event still shown");
// per-day cap keeps it compact
const many = S.build({ admitDate: "2026-12-01", notes: [{ date: "2026-12-02", text: ["furosemide", "amlodipine", "heparin", "insulin", "prednisone", "warfarin"].map((x) => "Start " + x).join("\n") }, { date: "2026-12-03", text: "stop warfarin" }] });
ok(/\+2 more/.test(S.html(many)), "max 4 per lane per day with +n more");
// Inputs tab: every extracted event with its source, source counts, undated rows, no cap, escaped
const ih = S.inputsHtml(m), it = ih.replace(/<[^>]*>/g, " ");
ok(/Labs 7/.test(it) && /Daily notes 3/.test(it) && /Antibiotics 1/.test(it) && m.inputs.length === 7, "input source counts");
ok(m.events.every((e) => e.src) && /Started Ceftriaxone IV\s+Antibiotics/.test(it) && /Cr 142[^|]*Lab entry Dec 3/.test(it) && /Daily note Dec 2/.test(it), "each event shows its source");
ok(/No date\s+Meds\s+Started amlodipine/.test(it), "undated inputs listed");
ok(/\+2 more/.test(S.html(many)) && (S.inputsHtml(many).match(/stlIn/g) || []).length >= 8, "inputs tab is not capped");
ok(/No timeline inputs found/.test(S.inputsHtml(S.build({}))) && S.inputsHtml(S.build(null)).length > 0 && !/<script/.test(S.inputsHtml(S.build({ notes: [{ date: "2026-12-02", text: "start furosemide <script>" }] }))), "inputs fallback + escaping");
// imaging labels: modality + finding, never "Imaging: Imaging"
ok(S.imgLabel({ mod: "X-ray", exam: "XR Chest 2 Views", impression: "1. RLL infiltrate. No effusion." }) === "CXR: RLL infiltrate", "CXR label");
ok(S.imgLabel({ type: "CT head", status: "pending" }) === "CT Head: pending" && S.imgLabel({}) === "Imaging (unspecified)" && S.imgLabel({ type: "Imaging", mod: "Other" }) === "Imaging (unspecified)", "pending / unspecified");
// therapy spans, stop flags, holds, today divider, filters, handover text
const q = { admitDate: "2026-12-24", abx: [{ drug: "Azithromycin", route: "IV", start: "2026-12-24", days: 3 }, { drug: "Ceftriaxone", route: "IV", start: "2026-12-25", days: 7 }, { drug: "Vancomycin", route: "IV", start: "2026-12-24", days: 2 }, { drug: "Doxycycline", route: "PO", start: "2026-12-24", days: 2 }],
  notes: [{ date: "2026-12-26", text: "Held dapagliflozin for AKI\nHold metformin today\nstopped doxycycline" }, { date: "2026-12-28", text: "Continue vancomycin\nrestarted metformin" }], consults: [{ service: "ID consult", date: "2026-12-27" }], discharge: { edd: "2027-01-02" } };
const r = S.build(q, { today: "2026-12-30" }), st = (n) => r.therapies.find((c) => c.drug === n);
ok(st("Azithromycin").status === "due" && st("Azithromycin").end === "2026-12-26" && st("Vancomycin").status === "extended" && st("Ceftriaxone").status === "active" && st("Ceftriaxone").day === 6 && st("Doxycycline").status === "done", "course status");
ok(r.holds.find((h) => h.drug === "dapagliflozin").why === "AKI" && r.holds.find((h) => h.drug === "metformin").resumed === "2026-12-28", "hold reason and resume");
const rh = S.html(r), rx = S.text(r);
ok(/Active &amp; Planned Therapies/.test(rh) && /D2–D8/.test(rh) && /Day 6 of 7/.test(rh) && /STOP DUE/.test(rh) && /EXTENDED/.test(rh) && /Today · D7/.test(rh), "strip, badges, today divider");
ok(rh.indexOf("Today · D7") < rh.indexOf("Target discharge") && /stlF-cons/.test(rh) && /Daily note Dec 26: Held dapagliflozin for AKI/.test(rh) && /Consult: ID</.test(rh), "future below divider, filters, provenance, no doubled Consult");
ok(!/2026|\d:\d\d/.test(rx) && rx.indexOf("Antibiotics") < rx.indexOf("Holds / changes") && rx.indexOf("Holds / changes") < rx.indexOf("Milestones") && /Azithromycin IV: Day 7 of 3 .* - STOP DUE/.test(rx) && /Held dapagliflozin \(AKI\)/.test(rx) && !/Doxycycline PO: /.test(rx), "handover text: " + rx);
ok(!/2026/.test(S.text(S.build({ notes: [{ date: "2026-12-02", text: "Transfer to ICU\nStart furosemide 2026-12-02 14:30" }, { date: "2026-12-03", text: "stop furosemide on Dec 3, 2026 08:00" }] }))), "years and times scrubbed");
console.log("test_stay_timeline.js: " + n + " checks passed");
