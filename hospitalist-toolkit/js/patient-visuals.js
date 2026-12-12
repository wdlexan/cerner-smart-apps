/* Patient Visuals (window.PV + module.exports). Classic script.
   DRAFT CLINICAL CONTENT: every explanation and red-flag bullet below is a draft written for clinician review.
   Nothing here has been verified against local protocols or patient-education standards. Edit before use with patients.
   Privacy: this file never reads a chart, FHIR resource or patient field. Matching takes plain text handed in by the caller;
   the drawer and handout only ever show the entry's own generic text. No patient identifiers are added anywhere. */
(function (root) {
  'use strict';
  var DRAFT_NOTE = 'DRAFT - written for clinician review. Not yet approved patient education.';

  /* ---- tiny inline SVG helpers (all diagrams are generic body-part drawings) ---- */
  function svg(title, inner) {
    return '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + title + '"><title>' + title + '</title>' +
      '<rect width="200" height="120" rx="8" fill="#f4f7fb"/>' + inner + '</svg>';
  }
  var HEART = '<path d="M100 98 C58 70 52 40 76 32 C90 28 98 36 100 44 C102 36 110 28 124 32 C148 40 142 70 100 98Z" fill="#e57373" stroke="#b71c1c" stroke-width="2"/>';
  var LUNGS = '<path d="M92 24 V54 M108 24 V54" stroke="#555" stroke-width="3"/>' +
    '<path d="M90 40 C70 36 46 56 44 90 C44 100 58 102 70 96 C84 90 90 76 90 60Z" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>' +
    '<path d="M110 40 C130 36 154 56 156 90 C156 100 142 102 130 96 C116 90 110 76 110 60Z" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>';
  var KIDNEY = '<path d="M72 30 C46 34 40 70 62 88 C72 96 84 90 80 78 C76 68 90 66 90 52 C90 38 82 28 72 30Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/>' +
    '<path d="M128 30 C154 34 160 70 138 88 C128 96 116 90 120 78 C124 68 110 66 110 52 C110 38 118 28 128 30Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/>';
  function lbl(x, y, t) { return '<text x="' + x + '" y="' + y + '" font-size="10" text-anchor="middle" fill="#1d2433" font-family="Arial,sans-serif">' + t + '</text>'; }
  function arrow(x1, y1, x2, y2) { return '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" stroke="#c62828" stroke-width="2.5" marker-end="url(#a)"/>'; }
  var DEFS = '<defs><marker id="a" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#c62828"/></marker></defs>';

  var VISUALS = [
    { id: 'chf', title: 'Heart failure', keywords: ['heart failure', 'CHF', 'HFrEF', 'HFpEF', 'cardiomyopathy', 'fluid overload'],
      svg: svg('Heart with fluid backing up into the lungs', DEFS + HEART + '<path d="M30 40 C20 60 24 84 40 90" fill="none" stroke="#1565c0" stroke-width="3"/><path d="M170 40 C180 60 176 84 160 90" fill="none" stroke="#1565c0" stroke-width="3"/><circle cx="38" cy="96" r="3" fill="#1565c0"/><circle cx="162" cy="96" r="3" fill="#1565c0"/>' + lbl(100, 112, 'Weak pump, fluid backs up')),
      explain: ['Your heart is a pump. When it is weak or stiff, it cannot push blood forward as well as it should.', 'Fluid then backs up into the lungs and legs, which causes shortness of breath and swelling.', 'Water pills help the body get rid of the extra fluid. Weighing yourself each morning shows if fluid is coming back.', 'Limiting salt and fluids, and taking heart medicines every day, keeps you out of hospital.'],
      redFlags: ['Weight up more than 1 kg in a day or 2 kg in a week', 'More short of breath, or needing more pillows to sleep', 'New or worse leg or belly swelling', 'Chest pain, fainting, or a very fast heartbeat'] },
    { id: 'copd', title: 'COPD (lung disease)', keywords: ['COPD', 'emphysema', 'chronic bronchitis', 'chronic obstructive'],
      svg: svg('Lungs with narrowed airways', LUNGS + '<path d="M62 56 L80 66 M62 70 L82 76 M138 56 L120 66 M138 70 L118 76" stroke="#ef6c00" stroke-width="3"/>' + lbl(100, 112, 'Narrowed, inflamed airways')),
      explain: ['COPD means the breathing tubes in the lungs are narrowed and damaged, so air moves out slowly.', 'Colds and infections can cause a flare, with more cough, mucus and breathlessness.', 'Inhalers open the airways. A short course of steroids and sometimes antibiotics treats a flare.', 'Not smoking, using your inhalers properly and staying active protect your lungs.'],
      redFlags: ['Breathing getting harder even at rest', 'Lips or fingertips turning blue or grey', 'Confusion or unusual sleepiness', 'Rescue inhaler not helping, or needed more than every 4 hours'] },
    { id: 'pneumonia', title: 'Pneumonia', keywords: ['pneumonia', 'CAP', 'community acquired pneumonia', 'aspiration pneumonia', 'HAP'],
      svg: svg('Lungs with an infected patch', LUNGS + '<circle cx="124" cy="72" r="13" fill="#ffb74d" stroke="#e65100" stroke-width="2"/>' + lbl(100, 112, 'Infection in part of the lung')),
      explain: ['Pneumonia is an infection in part of the lung. The tiny air sacs fill with fluid and pus.', 'This causes cough, fever and trouble getting enough oxygen.', 'Antibiotics treat it. Oxygen helps while you recover. Deep breaths, sitting up and walking help clear the lungs.', 'You may still feel tired and cough for a few weeks after you go home.'],
      redFlags: ['Fever returning or getting higher', 'Breathing faster or harder', 'Coughing up blood', 'Confusion, or feeling very weak or faint'] },
    { id: 'uti', title: 'Urinary tract infection', keywords: ['UTI', 'urinary tract infection', 'cystitis', 'pyelonephritis', 'urosepsis'],
      svg: svg('Kidneys, bladder and tubes with infection', KIDNEY + '<path d="M80 80 C84 92 92 96 100 96 M120 80 C116 92 108 96 100 96" stroke="#795548" stroke-width="3" fill="none"/><circle cx="100" cy="102" r="9" fill="#fff59d" stroke="#f9a825" stroke-width="2"/>' + lbl(100, 117, 'Bacteria travel up the urinary tract')),
      explain: ['A urinary tract infection happens when germs get into the bladder, and sometimes up to the kidneys.', 'It can cause burning, needing to pee often, or lower belly or back pain.', 'Antibiotics clear it. Drinking fluids helps unless you were told to limit them.', 'Finish all of your antibiotics even if you feel better.'],
      redFlags: ['Fever or shaking chills', 'Back or side pain that is getting worse', 'Vomiting so you cannot keep pills down', 'Blood in the urine, or little or no urine'] },
    { id: 'aki', title: 'Acute kidney injury', keywords: ['AKI', 'acute kidney injury', 'acute renal failure', 'kidney injury', 'prerenal'],
      svg: svg('Kidneys with reduced filtering', KIDNEY + '<path d="M100 20 V50" stroke="#c62828" stroke-width="3" stroke-dasharray="4 4"/>' + lbl(100, 112, 'Kidneys filtering less for now')),
      explain: ['Your kidneys clean the blood and make urine. Sometimes they stop working as well for a short time. This is called acute kidney injury.', 'Common causes are dehydration, low blood pressure, infection, some medicines, and blocked urine flow.', 'Treatment is to fix the cause, give fluids if needed, and pause medicines that strain the kidneys.', 'Blood tests are repeated to see the kidneys recover. Some medicines may need new doses.'],
      redFlags: ['Passing very little urine', 'New swelling in the legs or face', 'Nausea or vomiting that will not stop', 'Confusion, or short of breath lying flat'] },
    { id: 'afib', title: 'Atrial fibrillation', keywords: ['atrial fibrillation', 'AFib', 'A-fib', 'AF with RVR', 'atrial flutter'],
      svg: svg('Heart with an irregular rhythm line', HEART + '<path d="M20 108 L50 108 L56 96 L62 114 L68 100 L74 108 L90 108 L96 90 L104 118 L110 104 L130 108 L180 108" stroke="#1565c0" stroke-width="2" fill="none"/>'),
      explain: ['In atrial fibrillation the top chambers of the heart quiver instead of beating in a steady pattern.', 'The heartbeat becomes irregular and sometimes fast. You may feel fluttering, tiredness or breathlessness.', 'Medicines slow the heart rate or restore a normal rhythm.', 'Because blood can clot in the heart, many people take a blood thinner to lower stroke risk.'],
      redFlags: ['Face drooping, arm weakness, or trouble speaking', 'Chest pain or fainting', 'Heart racing and you feel very unwell', 'Black stools or bleeding that will not stop while on a blood thinner'] },
    { id: 'vte', title: 'Blood clot (DVT / PE)', keywords: ['DVT', 'PE', 'pulmonary embolism', 'deep vein thrombosis', 'VTE', 'blood clot'],
      svg: svg('Clot in a leg vein that can travel to the lungs', DEFS + '<path d="M70 14 V100" stroke="#c62828" stroke-width="10" stroke-linecap="round"/><ellipse cx="70" cy="62" rx="9" ry="14" fill="#6a1b1b"/>' + arrow(82, 40, 130, 28) + '<ellipse cx="150" cy="34" rx="22" ry="18" fill="#90caf9" stroke="#1565c0" stroke-width="2"/>' + lbl(100, 112, 'Clot can travel from the leg to the lungs')),
      explain: ['A blood clot can form in a deep vein, most often in the leg. This is a deep vein thrombosis.', 'If part of the clot breaks off it can travel to the lungs. This is a pulmonary embolism.', 'Blood thinners stop the clot from growing and let your body break it down.', 'Walking, drinking fluids and not sitting still for long periods lower the chance of new clots.'],
      redFlags: ['Sudden shortness of breath or sharp chest pain', 'Coughing up blood', 'Leg getting more swollen, red or painful', 'Serious bleeding, or a hard fall or head injury while on a blood thinner'] },
    { id: 'stroke', title: 'Stroke', keywords: ['stroke', 'CVA', 'TIA', 'transient ischemic attack', 'cerebral infarct'],
      svg: svg('Brain with a blocked blood vessel', '<ellipse cx="100" cy="58" rx="56" ry="40" fill="#f8bbd0" stroke="#ad1457" stroke-width="2"/><path d="M60 58 C80 40 100 76 120 52 C130 44 140 52 146 58" stroke="#ad1457" stroke-width="2" fill="none"/><circle cx="112" cy="62" r="8" fill="#6a1b1b"/>' + lbl(100, 112, 'Blocked vessel, brain short of blood')),
      explain: ['A stroke happens when blood flow to part of the brain is blocked or a vessel bleeds.', 'Brain cells need steady blood, so the effects can include weakness, speech trouble or vision change.', 'Medicines to prevent clots, blood pressure and cholesterol control, and rehab lower the chance of another stroke.', 'Physio, speech and occupational therapy help recovery.'],
      redFlags: ['Face drooping, arm or leg weakness, or slurred speech: call 911 at once', 'Sudden severe headache', 'Sudden loss of vision or balance', 'New confusion or a seizure'] },
    { id: 'dm', title: 'Diabetes and high blood sugar', keywords: ['diabetes', 'DKA', 'diabetic ketoacidosis', 'hyperglycemia', 'T2DM', 'T1DM', 'hyperosmolar'],
      svg: svg('Sugar in the blood and insulin helping it into cells', '<circle cx="50" cy="60" r="26" fill="#ffe082" stroke="#f9a825" stroke-width="2"/>' + lbl(50, 64, 'Sugar') + '<path d="M80 60 H120" stroke="#555" stroke-width="2" stroke-dasharray="4 4"/><rect x="124" y="36" width="52" height="48" rx="10" fill="#c5e1a5" stroke="#558b2f" stroke-width="2"/>' + lbl(150, 64, 'Cell') + lbl(100, 108, 'Insulin lets sugar into cells')),
      explain: ['Insulin is the key that lets sugar from the blood into the body cells for energy.', 'In diabetes there is too little insulin, or the body does not respond to it well, so sugar stays high in the blood.', 'High sugar can make you thirsty, tired and make you pass a lot of urine. Illness can push sugar higher.', 'Your team adjusts insulin or tablets. Checking sugar, eating regularly and not skipping insulin keep you safe.'],
      redFlags: ['Vomiting, belly pain and fast deep breathing', 'Very thirsty with a lot of urine and growing drowsiness', 'Blood sugar below 4, shaky, sweaty or confused: treat with fast sugar and get help', 'Not able to eat or drink while on insulin'] },
    { id: 'cellulitis', title: 'Skin infection (cellulitis)', keywords: ['cellulitis', 'skin infection', 'abscess', 'erysipelas'],
      svg: svg('Skin layers with infection spreading', '<rect x="20" y="30" width="160" height="14" fill="#ffccbc"/><rect x="20" y="44" width="160" height="26" fill="#ffab91"/><rect x="20" y="70" width="160" height="26" fill="#fff3e0"/><ellipse cx="100" cy="56" rx="38" ry="12" fill="#ef5350" opacity="0.7"/>' + lbl(100, 112, 'Infection in the deeper skin layers')),
      explain: ['Cellulitis is a bacterial infection of the skin and the tissue just under it.', 'The area becomes red, warm, swollen and sore. It often starts at a cut, crack or sore.', 'Antibiotics treat it. Raising the limb and keeping the skin moisturized help healing.', 'A pen line drawn around the redness helps show if it is spreading.'],
      redFlags: ['Redness spreading past the marked line', 'Fever, chills or feeling much sicker', 'Pain much worse than the skin looks, or blisters and dark skin', 'Pus or a hard lump that needs draining'] },
    { id: 'gib', title: 'Bleeding in the gut', keywords: ['GI bleed', 'GIB', 'gastrointestinal bleed', 'melena', 'hematochezia', 'hematemesis', 'upper GI bleed', 'peptic ulcer'],
      svg: svg('Stomach and bowel with a bleeding spot', '<path d="M70 20 C70 50 60 64 76 78 C94 92 140 84 146 62 C150 44 130 40 110 44 C96 46 98 20 70 20Z" fill="#ffcc80" stroke="#e65100" stroke-width="2"/><circle cx="92" cy="62" r="6" fill="#c62828"/>' + lbl(100, 112, 'A spot in the gut is bleeding')),
      explain: ['Bleeding can come from the stomach, bowel or food pipe. Ulcers, irritated lining and swollen veins are common causes.', 'Signs are black or bloody stools, or vomit that looks like blood or coffee grounds.', 'Your team may check blood counts, give fluids or blood, and do a camera test called an endoscopy.', 'Some medicines, such as blood thinners and anti-inflammatory pills, may be paused.'],
      redFlags: ['Vomiting blood or black coffee-ground material', 'Black, tarry or bloody stools', 'Dizziness, fainting or a racing heart', 'Looking very pale or feeling very weak'] },
    { id: 'cirrhosis', title: 'Cirrhosis (scarred liver)', keywords: ['cirrhosis', 'hepatic encephalopathy', 'ascites', 'varices', 'decompensated liver', 'ESLD'],
      svg: svg('Liver with scarring', '<path d="M30 52 C40 28 110 22 160 44 C170 50 168 70 150 80 C120 96 60 96 38 78 C30 70 28 60 30 52Z" fill="#a1887f" stroke="#4e342e" stroke-width="2"/><path d="M60 50 L74 66 M88 44 L100 62 M118 50 L130 68" stroke="#3e2723" stroke-width="2"/>' + lbl(100, 112, 'Scar tissue slows liver work')),
      explain: ['Cirrhosis means long-term injury has left scar tissue in the liver, so it cannot work as well.', 'It can cause belly fluid, leg swelling, easy bruising and sometimes confusion.', 'Treatments include water pills, a low-salt diet, medicine that keeps the bowels moving, and avoiding alcohol.', 'Do not take pain or herbal products without checking, because the liver processes many of them.'],
      redFlags: ['Vomiting blood or black stools', 'New confusion, sleepiness or day and night mixed up', 'Fever or new belly pain', 'Belly swelling fast, or very little urine'] },
    { id: 'pancreatitis', title: 'Pancreatitis', keywords: ['pancreatitis', 'gallstone pancreatitis'],
      svg: svg('Pancreas inflamed behind the stomach', '<path d="M30 70 C50 52 90 56 120 60 C150 64 170 54 176 46 C178 66 160 84 126 80 C90 76 56 92 30 70Z" fill="#fff176" stroke="#f57f17" stroke-width="2"/><circle cx="120" cy="66" r="10" fill="#ef5350" opacity="0.6"/>' + lbl(100, 108, 'Inflamed pancreas')),
      explain: ['The pancreas makes digestive juices. In pancreatitis it becomes inflamed and painful.', 'Gallstones and alcohol are common causes. Pain is in the upper belly and often goes to the back.', 'Treatment is fluids through a vein, pain control, and slowly restarting food as you tolerate it.', 'Avoiding alcohol and treating the cause helps prevent it from coming back.'],
      redFlags: ['Pain getting worse or constant vomiting', 'Fever or yellow skin or eyes', 'Trouble breathing', 'Very little urine or feeling faint'] },
    { id: 'sepsis', title: 'Sepsis (severe infection)', keywords: ['sepsis', 'septic shock', 'bacteremia', 'bloodstream infection'],
      svg: svg('Infection spreading through the whole body', HEART + '<circle cx="40" cy="36" r="5" fill="#ffb300"/><circle cx="164" cy="44" r="5" fill="#ffb300"/><circle cx="52" cy="92" r="5" fill="#ffb300"/><circle cx="152" cy="96" r="5" fill="#ffb300"/>'),
      explain: ['Sepsis is the body reacting very strongly to an infection. It can make blood pressure drop and organs work poorly.', 'It needs fast treatment: antibiotics, fluids, finding the source and sometimes drainage.', 'Your team checks blood pressure, urine and blood tests often.', 'Recovery can take time. Tiredness and weakness for weeks are common.'],
      redFlags: ['Fever with shaking chills, or a very low temperature', 'Fast heartbeat, fast breathing or feeling faint', 'Confusion or hard to wake', 'Cool, blotchy skin or very little urine'] },
    { id: 'hip', title: 'Hip fracture', keywords: ['hip fracture', 'femoral neck fracture', 'intertrochanteric', 'hip fx', 'fractured hip'],
      svg: svg('Hip joint with a break at the top of the thigh bone', '<path d="M76 20 C96 20 108 34 108 50 L136 66 C150 74 154 84 146 92 C138 98 126 94 118 86 L92 62 C84 66 74 62 70 52 C66 40 64 26 76 20Z" fill="#fff8e1" stroke="#6d4c41" stroke-width="2"/><path d="M104 54 L120 70" stroke="#c62828" stroke-width="3" stroke-dasharray="3 3"/>' + lbl(100, 112, 'Break near the top of the thigh bone')),
      explain: ['A hip fracture is a break in the top of the thigh bone. It usually needs surgery to repair or replace the joint.', 'Surgery within a day or two, good pain control and getting out of bed early help recovery.', 'Physiotherapy starts soon after surgery. Walking aids and home supports help you get back to your routine.', 'Blood thinners and bone-strengthening medicine lower the risk of clots and another fall.'],
      redFlags: ['Calf pain or swelling, or sudden shortness of breath', 'Wound redness, drainage or fever', 'A fall or sudden new hip pain', 'Not passing urine or stool, or growing confusion'] }
  ];

  /* ---- matching ---- */
  var NEG = /(?:\bno\b|\bnot\b|\bdenies\b|\bdenied\b|\bwithout\b|\bnegative for\b|\bneg for\b|\bnever\b|\bno history of\b|\bno hx of\b|\br\/o\b|\brule out\b|\bruled out\b|\bno evidence of\b|\bresolved\b)[^.;,\n]{0,25}$/i;
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function kwRe(k) {
    var ex = k.replace(/[^A-Za-z]/g, '').length <= 3 && k === k.toUpperCase() && /[A-Z]/.test(k); /* 3 letters or fewer, capitals: exact case */
    return new RegExp('(^|[^A-Za-z0-9])(' + esc(k) + ')(?![A-Za-z0-9])', ex ? 'g' : 'gi');
  }
  function mentioned(text, kws) {
    for (var i = 0; i < kws.length; i++) {
      var re = kwRe(kws[i]), m;
      while ((m = re.exec(text))) {
        var before = text.slice(Math.max(0, m.index - 40), m.index + m[1].length);
        if (!NEG.test(before)) return true;
      }
    }
    return false;
  }
  /* findMatchingVisuals(text) -> [entry,...] in the order of VISUALS. text is any plain string (problem names, reason, note). */
  function findMatchingVisuals(text) {
    var t = String(text == null ? '' : text);
    if (!t.trim()) return [];
    return VISUALS.filter(function (v) { return mentioned(t, v.keywords); });
  }
  function get(id) { for (var i = 0; i < VISUALS.length; i++) if (VISUALS[i].id === id) return VISUALS[i]; return null; }

  /* ---- plain text / HTML (no markdown symbols) ---- */
  function h(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function stripMarkdown(s) {
    return String(s).replace(/^\s*[#>]+\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/(\*\*|__|`|~~)/g, '').replace(/[*_]/g, '');
  }
  function body(v, o) {
    o = o || {};
    return '<div class="pv-fig">' + v.svg + '</div>' +
      '<h3 class="pv-h">What is happening</h3><ul class="pv-ul">' + v.explain.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<h3 class="pv-h pv-red">Get help right away if</h3><ul class="pv-ul pv-redul">' + v.redFlags.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      (o.bedside ? '' : '<div class="pv-draft">' + h(DRAFT_NOTE) + '</div>');
  }
  /* printHandout: self-contained HTML document; identical for every patient (no identifiers, no chart data) */
  function handoutHtml(v) {
    var css = 'body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;max-width:720px}h1{font-size:24px;margin:0 0 10px}h3{font-size:16px;margin:16px 0 4px}ul{margin:4px 0 0 20px;padding:0;font-size:15px;line-height:1.5}svg{width:320px;max-width:100%;height:auto}.red{color:#b71c1c}.draft{margin-top:18px;border:1px solid #999;padding:6px 8px;font-size:12px;color:#444}';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + h(v.title) + '</title><style>' + css + '</style></head><body><h1>' + h(v.title) + '</h1>' + v.svg +
      '<h3>What is happening</h3><ul>' + v.explain.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<h3 class="red">Get help right away if</h3><ul>' + v.redFlags.map(function (x) { return '<li>' + h(stripMarkdown(x)) + '</li>'; }).join('') + '</ul>' +
      '<div class="draft">' + h(DRAFT_NOTE) + ' Ask your care team if you have questions.</div></body></html>';
  }

  /* ---- drawer UI (DOM only when called; never opens by itself) ---- */
  var CSS = '#pvDr{position:fixed;top:0;right:0;height:100%;width:min(420px,100%);background:#fff;color:#1d2433;box-shadow:-4px 0 18px rgba(0,0,0,.25);z-index:9999;display:none;flex-direction:column;font-family:inherit}' +
    '#pvDr.on{display:flex}#pvDr .pvh{display:flex;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid #ddd;flex-wrap:wrap}#pvDr .pvh b{flex:1;min-width:120px}#pvDr .pvb{padding:10px 14px;overflow:auto;flex:1;font-size:14px;line-height:1.45}' +
    '#pvDr .pv-fig svg{width:100%;height:auto;max-height:200px}#pvDr .pv-h{font-size:14px;margin:12px 0 2px}#pvDr .pv-red{color:#b71c1c}#pvDr .pv-ul{margin:2px 0 0 18px;padding:0}' +
    '#pvDr .pv-draft{margin-top:14px;border:1px dashed #999;border-radius:6px;padding:5px 8px;font-size:11.5px;color:#555}' +
    '#pvDr.bed .pvb{font-size:22px;line-height:1.5}#pvDr.bed .pv-h{font-size:24px}#pvDr.bed .pv-fig svg{max-height:260px}' +
    '#pvDr button{cursor:pointer}@media print{#pvDr{display:none!important}}';
  var state = { id: null, bedside: false };
  function ensure() {
    var d = document;
    if (!d.getElementById('pvCss')) { var st = d.createElement('style'); st.id = 'pvCss'; st.textContent = CSS; d.head.appendChild(st); }
    var el = d.getElementById('pvDr');
    if (!el) {
      el = d.createElement('aside'); el.id = 'pvDr'; el.setAttribute('role', 'complementary'); el.setAttribute('aria-label', 'Patient visual');
      el.innerHTML = '<div class="pvh"><b id="pvT"></b><button type="button" id="pvBed" aria-pressed="false">Bedside View</button><button type="button" id="pvPr">Print Handout</button><button type="button" id="pvX" aria-label="Close">Close</button></div><div class="pvb" id="pvB"></div>';
      d.body.appendChild(el);
      el.querySelector('#pvX').onclick = close;
      el.querySelector('#pvBed').onclick = function () { state.bedside = !state.bedside; paint(); };
      el.querySelector('#pvPr').onclick = function () { printHandout(state.id); };
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }
    return el;
  }
  function paint() {
    var v = get(state.id), el = document.getElementById('pvDr'); if (!v || !el) return;
    el.classList.toggle('bed', state.bedside);
    el.querySelector('#pvT').textContent = v.title;
    el.querySelector('#pvBed').setAttribute('aria-pressed', state.bedside ? 'true' : 'false');
    el.querySelector('#pvBed').textContent = state.bedside ? 'Normal View' : 'Bedside View';
    el.querySelector('#pvB').innerHTML = body(v, { bedside: state.bedside });
  }
  function open(id) { if (!get(id) || typeof document === 'undefined') return false; var el = ensure(); state.id = id; el.classList.add('on'); paint(); return true; }
  function close() { var el = typeof document !== 'undefined' && document.getElementById('pvDr'); if (el) el.classList.remove('on'); }
  function printHandout(id) {
    var v = get(id); if (!v || typeof document === 'undefined') return false;
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(handoutHtml(v)); f.contentDocument.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(function () { f.remove(); }, 2000); }, 150);
    return true;
  }
  /* pillBar(text): row of "Visual: <title>" buttons; titles are generic, nothing about the patient is printed */
  function pillBar(text) {
    var m = findMatchingVisuals(text); if (!m.length) return '';
    return '<div class="no-print dcfull pvbar" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0">' + m.map(function (v) {
      return '<button type="button" class="chip" onclick="PV.open(\'' + v.id + '\')" title="Open the patient visual (draft)">Visual: ' + h(v.title) + '</button>';
    }).join('') + '</div>';
  }

  var PV = { VISUALS: VISUALS, DRAFT_NOTE: DRAFT_NOTE, findMatchingVisuals: findMatchingVisuals, get: get, stripMarkdown: stripMarkdown,
    html: body, handoutHtml: handoutHtml, open: open, close: close, printHandout: printHandout, pillBar: pillBar };
  root.PV = PV;
  if (typeof module !== 'undefined' && module.exports) module.exports = PV;
})(typeof window !== 'undefined' ? window : this);
