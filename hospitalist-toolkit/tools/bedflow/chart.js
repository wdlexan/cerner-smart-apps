/* Live chart reading (SMART on FHIR R4), READ-ONLY. A SMART launch gives one patient, so each call adds the open chart's patient to the ward list. */
(function () {
  async function gather(say) {
    if (!window.FHIR || !FHIR.oauth2) throw new Error("The FHIR client library did not load.");
    const client = await FHIR.oauth2.ready();
    const pid = client.patient.id;
    if (!pid) throw new Error("No patient in this sign-in. Open the toolkit from a patient chart.");
    const errors = [];
    const get = async (type, query) => {
      let timer;
      try {
        const r = await Promise.race([
          client.request(type + "?patient=" + encodeURIComponent(pid) + (query || ""), { pageLimit: 3, flat: true }),
          new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("timed out")), 30000); }),
        ]);
        if (say) say("Loaded " + type + "…");
        return r.filter((x) => x.resourceType === type);
      } catch (e) { errors.push(type + ": " + (e.message || e)); return []; }
      finally { clearTimeout(timer); }
    };
    const patient = await client.patient.read();
    const since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    const lists = await Promise.all([
      get("Encounter"), get("MedicationRequest", "&status=active"), get("MedicationStatement"), get("ServiceRequest"),
      get("DiagnosticReport"), get("Condition"), get("Observation", "&category=vital-signs&date=ge" + since),
    ]);
    // every resource asked for this one patient, so point them all at the same id (servers differ in how they write the reference)
    const resources = [patient].concat(...lists).map((r) => (r.resourceType === "Patient" ? r : Object.assign({}, r, { subject: { reference: "Patient/" + patient.id } })));
    return { resources, errors };
  }
  window.BedFlowChart = { gather };
})();
