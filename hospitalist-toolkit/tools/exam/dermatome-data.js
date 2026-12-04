/* Dermatome map data (classic script: window.DERM + module.exports). No images: the drawer (dermatome-ui.js) draws inline SVG from this.
   GEOM holds, per view and per level, shapes for ONE half of the body (x from 100 = midline outward to 200). A shape is [x,y,w,h]
   or an SVG path string. The other side is drawn by mirroring, so editing a shape moves both sides. The map is a schematic
   teaching aid (dermatomes overlap and vary between people), not an anatomical atlas. */
(function (root) {
  const L = (lvl, region, landmark, myotome, reflex) => ({ lvl, region, landmark, myotome, reflex });
  const LEVELS = [
    L("C2", "Cervical", "Occiput; angle of jaw", "Neck flexion (upper cervical)", ""),
    L("C3", "Cervical", "Neck / supraclavicular fossa", "Neck lateral flexion", "Diaphragm C3–5"),
    L("C4", "Cervical", "Clavicle / top of shoulder (AC joint)", "Shoulder shrug (trapezius)", "Diaphragm C3–5"),
    L("C5", "Cervical", "Lateral upper arm (deltoid patch)", "Shoulder abduction (deltoid)", "Biceps (C5–6)"),
    L("C6", "Cervical", "Thumb; lateral forearm", "Elbow flexion (biceps), wrist extension", "Brachioradialis, biceps (C5–6)"),
    L("C7", "Cervical", "Middle finger", "Elbow extension (triceps), wrist flexion", "Triceps (C7)"),
    L("C8", "Cervical", "Little finger; medial hand", "Finger flexion / grip", ""),
    L("T1", "Thoracic", "Medial forearm and elbow", "Finger abduction (interossei)", ""),
    L("T2", "Thoracic", "Apex of axilla; medial upper arm", "Intercostals", ""),
    L("T3", "Thoracic", "Third intercostal space", "Intercostals", ""),
    L("T4", "Thoracic", "Nipple line", "Intercostals", ""),
    L("T5", "Thoracic", "Fifth intercostal space", "Intercostals", ""),
    L("T6", "Thoracic", "Xiphoid process", "Intercostals", ""),
    L("T7", "Thoracic", "Lower costal margin", "Intercostals", ""),
    L("T8", "Thoracic", "Mid costal margin", "Upper abdominals", "Upper abdominal (T8–10)"),
    L("T9", "Thoracic", "Between xiphoid and umbilicus", "Abdominals", "Upper abdominal (T8–10)"),
    L("T10", "Thoracic", "Umbilicus", "Abdominals (Beevor sign)", "Abdominal (T8–12)"),
    L("T11", "Thoracic", "Between umbilicus and pubis", "Lower abdominals", "Lower abdominal (T10–12)"),
    L("T12", "Thoracic", "Suprapubic region", "Lower abdominals", "Lower abdominal (T10–12)"),
    L("L1", "Lumbar", "Inguinal ligament", "Hip flexion (L1–2)", "Cremasteric (L1–2)"),
    L("L2", "Lumbar", "Anterior upper thigh", "Hip flexion (iliopsoas), hip adduction", "Cremasteric (L1–2), adductor"),
    L("L3", "Lumbar", "Anterior lower thigh; knee", "Knee extension (quadriceps)", "Patellar (L3–4)"),
    L("L4", "Lumbar", "Medial malleolus; medial leg", "Ankle dorsiflexion (tibialis anterior)", "Patellar (L3–4)"),
    L("L5", "Lumbar", "Dorsum of foot; great toe", "Great toe extension (EHL), hip abduction", "Medial hamstring"),
    L("S1", "Sacral", "Lateral foot; sole; heel", "Ankle plantarflexion (gastrocnemius)", "Achilles (S1–2)"),
    L("S2", "Sacral", "Posterior thigh; popliteal fossa", "Knee flexion (hamstrings), toe flexion", "Achilles (S1–2), bulbocavernosus (S2–4)"),
    L("S3", "Sacral", "Medial buttock; perianal saddle", "Anal sphincter tone (S2–4)", "Bulbocavernosus / anal wink (S2–4)"),
    L("S4", "Sacral", "Perianal saddle", "Anal sphincter tone (S2–4)", "Anal wink (S2–4)"),
    L("S5", "Sacral", "Perianal skin; coccyx", "Pelvic floor", "Anal wink (S2–4)"),
  ];
  const rect = (x, y, w, h) => [x, y, w, h];
  const band = (y0, y1) => rect(100, y0, 40, y1 - y0);
  const TH = { T2: [78, 88], T3: [88, 98], T4: [98, 108], T5: [108, 118], T6: [118, 128], T7: [128, 138], T8: [138, 148], T9: [148, 158], T10: [158, 168], T11: [168, 178], T12: [178, 190] };
  const trunk = {}; Object.keys(TH).forEach(k => { trunk[k] = [band(TH[k][0], TH[k][1])]; });
  const HALF_HEAD = "M100,8 A20,20 0 0 1 100,48 Z";
  const GEOM = {
    anterior: Object.assign({}, trunk, {
      C2: [rect(113, 34, 8, 12)],
      C3: [rect(100, 48, 12, 18)],
      C4: [rect(100, 66, 50, 12)],
      C5: [rect(151, 78, 10, 82)],
      C6: [rect(155, 160, 9, 80), rect(160, 240, 9, 40)],
      C7: [rect(154, 240, 6, 42)],
      C8: [rect(148, 240, 6, 38)],
      T1: [rect(142, 118, 9, 42), rect(146, 160, 9, 80)],
      L1: [rect(100, 190, 40, 15)],
      L2: [rect(108, 205, 28, 40)],
      L3: [rect(108, 245, 28, 67)],
      L4: [rect(110, 312, 10, 96)],
      L5: [rect(120, 312, 12, 96), rect(108, 408, 20, 22)],
      S1: [rect(128, 408, 10, 22)],
      S3: [rect(100, 205, 9, 12)],
      S4: [rect(100, 217, 9, 10)],
    }),
    posterior: Object.assign({}, trunk, {
      C2: [HALF_HEAD],
      C3: [rect(100, 48, 12, 12)],
      C4: [rect(100, 60, 50, 18)],
      C5: [rect(151, 78, 10, 82)],
      C6: [rect(155, 160, 9, 80), rect(160, 240, 9, 40)],
      C7: [rect(150, 160, 5, 80), rect(154, 240, 6, 42)],
      C8: [rect(146, 160, 4, 80), rect(148, 240, 6, 38)],
      T1: [rect(142, 118, 9, 42)],
      L1: [rect(100, 190, 40, 15)],
      L2: [rect(130, 205, 10, 27)],
      L3: [rect(122, 205, 8, 27), rect(128, 254, 8, 58)],
      L4: [rect(114, 205, 8, 27), rect(110, 312, 6, 96)],
      L5: [rect(106, 205, 8, 27), rect(126, 312, 6, 96)],
      S1: [rect(100, 205, 6, 27), rect(116, 312, 10, 96), rect(108, 408, 30, 22)],
      S2: [rect(116, 232, 24, 22), rect(112, 254, 16, 58)],
      S3: [rect(100, 232, 16, 12)],
      S4: [rect(100, 244, 12, 10)],
      S5: [rect(100, 254, 8, 8)],
    }),
  };
  /* extra, non-clickable context shapes (face is trigeminal, not cervical) */
  const CONTEXT = { anterior: [{ d: HALF_HEAD, label: "V1–V3", x: 106, y: 26 }], posterior: [] };
  const KEY = [
    ["C4", "Clavicle"], ["C6", "Thumb"], ["C7", "Middle finger"], ["C8", "Little finger"], ["T4", "Nipple line"], ["T10", "Umbilicus"],
    ["L1", "Inguinal ligament"], ["L4", "Medial malleolus"], ["L5", "Dorsum of foot / great toe"], ["S1", "Lateral foot / sole"], ["S2–S4", "Perianal saddle"],
  ];
  const REGION_HUE = { Cervical: 212, Thoracic: 140, Lumbar: 28, Sacral: 285 };
  const api = { LEVELS, GEOM, CONTEXT, KEY, REGION_HUE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DERM = api;
})(typeof window !== "undefined" ? window : globalThis);
