/* Patient Visual Explainers (window.PV + module.exports). Classic script.
   DRAFT CLINICAL CONTENT: every explanation / red flag below is an unreviewed draft written for clinician review. Set PV.REVIEWED=true only after sign-off.
   Contains NO patient data: entries are generic, the matcher only reads text it is handed and returns entry ids, and pills / drawer / handout never receive names, MRN, PHN, DOB or FHIR values.
   API: PV.ENTRIES, PV.get(id), PV.findMatchingVisuals(textOrList) -> [{id,title,category,matched[]}], PV.pill(id), PV.pills(textOrList), PV.open(id), PV.close(), PV.handoutHtml(id,{bedside}), PV.print(id,{bedside}). Nothing opens by itself. */
(function (root) {
  'use strict';
  var PV = { REVIEWED: false };
  var C = { prob: '#b7791f', eff: '#c0392b', help: '#2f855a', neu: '#4a6fa5' };
  /* three-box flow diagram: [problem, effect, what helps]; each step = array of text lines */
  function flow(steps, cap) {
    var cols = [C.prob, C.eff, C.help], o = '<svg viewBox="0 0 520 112" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + steps.map(function (s) { return s.join(' '); }).join(', then ') + '">';
    steps.forEach(function (s, i) {
      var x = i * 185;
      o += '<rect x="' + x + '" y="6" width="150" height="66" rx="10" fill="#fff" stroke="' + cols[i] + '" stroke-width="3"/>';
      s.forEach(function (ln, j) { o += '<text x="' + (x + 75) + '" y="' + (32 + j * 17 - (s.length - 2) * 8) + '" text-anchor="middle" font-size="13" font-family="Arial,sans-serif" fill="#222">' + ln + '</text>'; });
      if (i < 2) o += '<path d="M' + (x + 154) + ' 39 H' + (x + 178) + ' m-7 -6 l7 6 l-7 6" fill="none" stroke="#666" stroke-width="2.5"/>';
    });
    return o + '<text x="260" y="100" text-anchor="middle" font-size="12" font-family="Arial,sans-serif" fill="#555">' + cap + '</text></svg>';
  }
  var E = [
    { id: 'chf', title: 'Heart Failure & Diuretics', category: 'Heart & lung',
      keywords: ['chf', 'congestive heart failure', 'heart failure', 'hfref', 'hfpef', 'hf', 'cardiomyopathy', 'diuretic', 'diuretics', 'furosemide', 'lasix'],
      steps: [['Heart pump is', 'weaker or stiffer'], ['Fluid backs up:', 'lungs, legs, belly'], ['Water pill (diuretic)', 'removes extra fluid']], cap: 'Less fluid means easier breathing and less swelling',
      plain: ['Heart failure does not mean the heart has stopped. It means the heart does not pump as well as it should, so fluid can build up in the lungs, legs and belly.', 'A water pill (diuretic) helps your kidneys remove the extra fluid. Weighing yourself every morning shows early fluid build-up before you feel it.'],
      treat: ['Water pills to remove extra fluid', 'Heart-protecting medicines your team will review with you', 'Less salt and following any fluid limit you are given', 'A daily morning weight after you pee and before you eat'],
      red: ['Trouble breathing at rest or when lying flat', 'Weight up more than 1 kg (2 lb) in a day or 2 kg (5 lb) in a week', 'New or worse swelling in the legs or belly', 'Chest pain, fainting, or a very fast heartbeat'],
      bedside: ['Extra fluid is making your heart work hard', 'The water pill helps you pee it out', 'Tell us if breathing gets harder'] },
    { id: 'copd', title: 'COPD & Inhalers', category: 'Heart & lung',
      keywords: ['copd', 'emphysema', 'chronic bronchitis', 'chronic obstructive pulmonary disease', 'inhaler', 'inhalers', 'copd exacerbation', 'aecopd'],
      steps: [['Airways are', 'narrowed and swollen'], ['Air gets trapped:', 'cough, short of breath'], ['Inhalers open the', 'airways']], cap: 'Using inhalers the right way gets more medicine to the lungs',
      plain: ['COPD is long-term lung damage that narrows the airways and makes it hard to breathe out. Flare-ups happen when a cold or infection makes the airways more swollen.', 'Inhalers relax and open the airways. A spacer and a slow, deep breath help the medicine reach your lungs.'],
      treat: ['Reliever inhaler for quick relief', 'Daily controller inhaler to prevent flare-ups', 'Short course of steroid tablets or antibiotics during a flare-up if needed', 'Stopping smoking, vaccines, and a breathing rehab program'],
      red: ['Breathing much harder than usual or cannot speak full sentences', 'Lips or fingertips look blue or grey', 'Reliever inhaler is not helping or is needed more often than every 4 hours', 'New confusion or unusual sleepiness'],
      bedside: ['Your airways are narrow and swollen', 'Inhalers open them up', 'Ask for help if breathing gets worse'] },
    { id: 'asthma', title: 'Asthma', category: 'Heart & lung',
      keywords: ['asthma', 'asthmatic', 'wheezing', 'reactive airway', 'status asthmaticus'],
      steps: [['Triggers: cold, smoke,', 'allergy, exercise'], ['Airway muscles tighten', 'and swell: wheeze'], ['Reliever + controller', 'inhalers']], cap: 'Reliever inhalers work in minutes; controllers prevent attacks',
      plain: ['Asthma makes the breathing tubes tighten and swell when they meet a trigger. This causes wheeze, cough and chest tightness.', 'A reliever inhaler opens the tubes quickly. A daily controller inhaler lowers the swelling so attacks happen less often.'],
      treat: ['Reliever inhaler (usually blue) when symptoms start', 'Daily controller inhaler, even when you feel well', 'Steroid medicine for a short time during an attack', 'Avoiding your known triggers'],
      red: ['Cannot speak in full sentences or breathing is very fast', 'Reliever inhaler lasts less than 4 hours', 'Lips look blue or grey', 'Chest or neck sucks in with each breath'],
      bedside: ['Your breathing tubes are tight and swollen', 'The inhaler opens them', 'Call us if breathing gets harder'] },
    { id: 'pneumonia', title: 'Pneumonia', category: 'Infection',
      keywords: ['pneumonia', 'cap', 'hap', 'lung infection', 'chest infection', 'aspiration pneumonia', 'lobar pneumonia'],
      steps: [['Germs get into', 'the air sacs'], ['Air sacs fill with', 'fluid: cough, fever'], ['Antibiotics, rest,', 'fluids, oxygen if needed']], cap: 'Most people feel better in days; cough can last weeks',
      plain: ['Pneumonia is an infection of the lungs. The tiny air sacs fill with fluid and pus, which makes breathing harder and causes fever and cough.', 'Antibiotics treat the infection. Rest, fluids, deep breaths and getting out of bed help the lungs clear.'],
      treat: ['Antibiotics, by vein first and then by mouth when ready', 'Oxygen if your level is low', 'Deep breathing, coughing and sitting up or walking', 'Pneumonia and flu vaccines when you recover'],
      red: ['Breathing getting harder or faster', 'Fever returns after it had settled', 'Chest pain with breathing', 'New confusion, or lips and fingertips look blue'],
      bedside: ['Infection in your lungs', 'Antibiotics fight it', 'Sit up and take deep breaths'] },
    { id: 'afib', title: 'Atrial Fibrillation', category: 'Heart & lung',
      keywords: ['afib', 'a fib', 'atrial fibrillation', 'af', 'atrial flutter', 'rapid af', 'fast af', 'af with rvr', 'rvr'],
      steps: [['Top chambers of', 'the heart quiver'], ['Irregular, often fast', 'beat; clot risk'], ['Rate or rhythm control', '+ blood thinner']], cap: 'Slowing the heart and lowering stroke risk are the main goals',
      plain: ['In atrial fibrillation the upper chambers of the heart beat in a fast, uneven way. You may feel a fluttering, tiredness or breathlessness, or feel nothing at all.', 'Blood can pool and form clots that can travel to the brain and cause a stroke. Medicines slow the heart rate, and blood thinners lower the stroke risk.'],
      treat: ['Medicines to slow the heartbeat or restore a normal rhythm', 'A blood thinner if your stroke risk is high enough', 'Treating triggers such as infection, alcohol or thyroid problems', 'A follow-up plan with your doctor'],
      red: ['Face drooping, arm weakness, or trouble speaking (call 911)', 'Chest pain or fainting', 'Very fast heartbeat with dizziness or breathlessness', 'Black stools or any bleeding that will not stop if on a blood thinner'],
      bedside: ['Your heartbeat is uneven', 'Medicine slows it down', 'A blood thinner lowers stroke risk'] },
    { id: 'dvt', title: 'Blood Clot in the Leg (DVT)', category: 'Clots',
      keywords: ['dvt', 'deep vein thrombosis', 'deep venous thrombosis', 'leg clot', 'blood clot in leg', 'vte', 'venous thromboembolism'],
      steps: [['Clot forms in a', 'deep leg vein'], ['Leg is swollen,', 'warm, painful'], ['Blood thinner stops', 'the clot growing']], cap: 'Thinners prevent the clot from growing or travelling to the lungs',
      plain: ['A deep vein thrombosis (DVT) is a blood clot in a vein deep in the leg. It can cause pain, swelling and redness.', 'The main danger is that a piece can break off and travel to the lungs. A blood thinner stops the clot from growing while your body slowly dissolves it.'],
      treat: ['A blood thinner, usually for at least 3 months', 'Walking and moving as comfortable', 'Raising the leg when sitting', 'Follow-up to decide how long to continue treatment'],
      red: ['New shortness of breath or chest pain (call 911)', 'Coughing up blood', 'Leg swelling or pain that gets worse', 'Serious bleeding, black stools, or a bad fall or head injury'],
      bedside: ['A clot in a leg vein', 'The blood thinner keeps it from growing', 'Tell us about chest pain or breathlessness'] },
    { id: 'pe', title: 'Blood Clot in the Lung (PE)', category: 'Clots',
      keywords: ['pe', 'pulmonary embolism', 'pulmonary embolus', 'lung clot', 'blood clot in lung', 'saddle embolus'],
      steps: [['Clot travels to', 'the lung'], ['Blocks blood flow:', 'short of breath'], ['Blood thinner; oxygen', 'if needed']], cap: 'Starting a blood thinner quickly is the key treatment',
      plain: ['A pulmonary embolism (PE) is a blood clot that blocks a blood vessel in the lung. It can cause sudden shortness of breath, chest pain with breathing, or a fast heartbeat.', 'A blood thinner stops more clots forming while your body breaks down the clot. Some people need oxygen, and a few need stronger clot treatment.'],
      treat: ['A blood thinner, usually for at least 3 months', 'Oxygen if your level is low', 'Monitoring your heart rate, breathing and blood pressure', 'Tests to look for the cause of the clot'],
      red: ['Sudden worse breathlessness or chest pain (call 911)', 'Fainting or feeling about to faint', 'Coughing up blood', 'Serious bleeding while on a blood thinner'],
      bedside: ['A clot is in the lung', 'Blood thinner treats it', 'Tell us right away about chest pain or breathlessness'] },
    { id: 'aki', title: 'Acute Kidney Injury', category: 'Kidney',
      keywords: ['aki', 'acute kidney injury', 'acute renal failure', 'arf', 'kidney injury', 'prerenal azotemia', 'atn', 'acute tubular necrosis'],
      steps: [['Low fluid, infection,', 'or a medicine strains kidneys'], ['Kidneys filter less:', 'waste builds up'], ['Fluids, stop harmful', 'medicines, recheck']], cap: 'Many kidneys recover when the cause is fixed',
      plain: ['Acute kidney injury means the kidneys have suddenly slowed down in cleaning the blood. Common causes are low fluid or blood pressure, infection, a blocked bladder, or certain medicines and dyes.', 'We find and treat the cause, and may pause medicines that strain the kidneys. Blood tests are repeated to see how the kidneys are recovering.'],
      treat: ['Fluids, or removing extra fluid, depending on the cause', 'Pausing or changing medicines that can harm the kidneys', 'Repeat blood tests and tracking how much you pee', 'Follow-up blood test after you leave hospital'],
      red: ['Passing very little or no urine', 'Swelling, or sudden weight gain', 'Shortness of breath', 'Nausea, vomiting, or new confusion'],
      bedside: ['Your kidneys are under strain', 'We are treating the cause', 'Tell us if you pee much less'] },
    { id: 'sepsis', title: 'Sepsis (Serious Infection)', category: 'Infection',
      keywords: ['sepsis', 'septic', 'septic shock', 'urosepsis', 'bacteremia', 'bacteraemia', 'bloodstream infection'],
      steps: [['Infection spreads', 'through the body'], ['Body overreacts:', 'low blood pressure'], ['Antibiotics + fluids,', 'close monitoring']], cap: 'Early antibiotics and fluids save lives',
      plain: ['Sepsis is the body reacting very strongly to an infection. It can make blood pressure drop and organs such as the kidneys work less well.', 'It needs urgent treatment: antibiotics, fluids and close watching of your heart rate, blood pressure and oxygen. Finding and removing the source of infection is also important.'],
      treat: ['Antibiotics, usually by vein', 'Fluids to support blood pressure', 'Frequent checks of vital signs and blood tests', 'Drainage or removal of the infection source if needed'],
      red: ['New confusion or very drowsy', 'Fast breathing or fast heartbeat', 'Feeling faint, cold, clammy or mottled skin', 'Passing very little urine'],
      bedside: ['A serious infection', 'Antibiotics and fluids are the treatment', 'Tell us at once if you feel worse'] },
    { id: 'gibleed', title: 'Stomach Bleeding & Ulcers', category: 'Digestive',
      keywords: ['gi bleed', 'gib', 'gi bleeding', 'gastrointestinal bleed', 'gastrointestinal bleeding', 'ulcer', 'peptic ulcer', 'gastric ulcer', 'duodenal ulcer', 'melena', 'hematemesis', 'upper gi bleed', 'lower gi bleed', 'variceal bleed'],
      steps: [['Ulcer or irritated', 'lining bleeds'], ['Blood loss: black', 'stool, low blood count'], ['Acid-reducing medicine,', 'scope, transfusion if needed']], cap: 'A camera test (endoscopy) finds and treats the bleeding spot',
      plain: ['A bleed in the stomach or bowel often comes from an ulcer, which is a sore in the lining. It can show up as black, sticky stool, vomiting blood, or just tiredness from low blood count.', 'Acid-reducing medicine helps ulcers heal. A camera test can find the bleeding spot and treat it. Some people need a blood transfusion.'],
      treat: ['Acid-reducing medicine', 'Endoscopy (camera test) to find and treat the bleed', 'Blood tests, and transfusion if the count is low', 'Avoiding anti-inflammatory pain pills and alcohol, and treating H. pylori if found'],
      red: ['Vomiting blood or material like coffee grounds', 'Black, tarry or bloody stools', 'Dizziness, fainting, or racing heartbeat', 'New severe belly pain'],
      bedside: ['There is bleeding in your stomach or bowel', 'Medicine and a camera test treat it', 'Tell us about black stool or dizziness'] },
    { id: 'delirium', title: 'Delirium (Sudden Confusion)', category: 'Brain',
      keywords: ['delirium', 'delirious', 'acute confusion', 'confusion', 'sundowning', 'encephalopathy', 'agitation'],
      steps: [['Illness, pain, new', 'medicines, poor sleep'], ['Brain is stressed:', 'confusion that comes and goes'], ['Treat the cause, glasses,', 'sleep, family, daylight']], cap: 'Delirium is usually temporary and improves as the illness does',
      plain: ['Delirium is a sudden change in thinking and awareness, often during illness or in hospital. A person may be confused, sleepy, restless or see things that are not there. It is common and not the same as dementia.', 'It is usually caused by illness, infection, pain, certain medicines, dehydration or poor sleep. Treating the cause and keeping a calm, familiar routine helps most.'],
      treat: ['Treat infection, pain, dehydration and other causes', 'Glasses, hearing aids, clocks and daylight', 'A quiet room at night, and getting up and moving in the day', 'Family visits and calm reminders of where they are'],
      red: ['New or worse confusion, or hard to wake', 'Trying to pull out tubes or leave while unsafe', 'Seeing or hearing things that are not there', 'Not eating or drinking, or a fall'],
      bedside: ['Illness can cause temporary confusion', 'This should improve', 'Family help by staying calm and familiar'] },
    { id: 'falls', title: 'Preventing Falls', category: 'Safety',
      keywords: ['fall', 'falls', 'fell', 'fall risk', 'falling', 'high fall risk', 'mechanical fall', 'recurrent falls'],
      steps: [['Weakness, dizziness,', 'medicines, clutter'], ['Slip or trip:', 'injury, fear of falling'], ['Call for help, non-slip', 'shoes, clear path']], cap: 'Most hospital falls happen when getting up alone',
      plain: ['Illness, weakness, dizziness, some medicines and an unfamiliar room can all make a fall more likely. A fall can cause a broken bone or head injury.', 'Press the call bell and wait for help before getting up, even for the toilet. Wear non-slip footwear and use your walker or cane as advised.'],
      treat: ['Call bell within reach; ask for help to stand', 'Non-slip footwear, glasses on, walker or cane close', 'Review of medicines that cause dizziness', 'Physiotherapy for strength and balance'],
      red: ['Any fall, even if you feel fine', 'Head strike, especially on a blood thinner', 'New pain in the hip, wrist or back', 'Dizziness when standing up'],
      bedside: ['Press the bell before you get up', 'Wear non-slip footwear', 'We will help you stand'] },
    { id: 'spirometry', title: 'Spirometry (Breathing Test)', category: 'Heart & lung',
      keywords: ['spirometry', 'pft', 'pfts', 'pulmonary function test', 'pulmonary function testing', 'lung function test', 'fev1', 'breathing test'],
      steps: [['Deep breath in', 'then blow out hard'], ['Machine measures how', 'much and how fast'], ['Results show how well', 'your lungs work']], cap: 'Used to diagnose and track asthma and COPD',
      plain: ['Spirometry is a breathing test. You take a big breath in, then blow out as hard and as fast as you can into a tube.', 'The machine measures how much air you blow out and how quickly. This helps tell asthma, COPD and other lung problems apart, and shows if treatment is working.'],
      treat: ['Tell the technician about any inhalers you took today', 'Sit upright, seal your lips around the mouthpiece', 'You may repeat the blow 3 times for the best result', 'You may get a reliever inhaler and repeat the test'],
      red: ['Chest pain or severe breathlessness during the test: stop and tell the technician', 'Dizziness or lightheadedness', 'Coughing that will not settle', 'Recent heart attack, eye surgery or lung collapse: tell your team before testing'],
      bedside: ['Breathe in deeply', 'Blow out hard and fast', 'Tell us if you feel dizzy'] },
    { id: 'anticoag', title: 'Blood Thinners (Anticoagulation)', category: 'Clots',
      keywords: ['anticoagulation', 'anticoagulant', 'anticoagulants', 'lmwh', 'enoxaparin', 'apixaban', 'rivaroxaban', 'dabigatran', 'warfarin', 'blood thinner', 'blood thinners', 'heparin', 'dalteparin', 'eliquis', 'xarelto'],
      steps: [['Blood forms clots', 'too easily'], ['Clots can block veins', 'or cause stroke'], ['Blood thinner: fewer', 'clots, more bleeding risk']], cap: 'Take exactly as prescribed; do not stop without asking',
      plain: ['Blood thinners (anticoagulants) do not thin the blood. They slow the clotting process so new clots do not form or grow. They can be tablets or injections such as low-molecular-weight heparin (LMWH).', 'The trade-off is that you may bleed or bruise more easily. Missing doses raises the clot risk, and extra doses raise the bleeding risk.'],
      treat: ['Take at the same time each day, and never double up', 'Tell every doctor, dentist and pharmacist you take one', 'Avoid anti-inflammatory pain pills unless your doctor approves', 'Keep follow-up appointments and blood tests if needed'],
      red: ['Bleeding that will not stop after 10 minutes of pressure', 'Black or bloody stools, or vomiting blood', 'Head injury or a bad fall', 'Sudden severe headache or weakness (call 911)'],
      bedside: ['This medicine prevents clots', 'It can make you bleed more easily', 'Tell us about any bleeding'] },
    { id: 'diabetes', title: 'Diabetes & Blood Sugar', category: 'Endocrine',
      keywords: ['diabetes', 'diabetic', 'dm', 'dm2', 'dm1', 't2dm', 't1dm', 'hyperglycemia', 'hypoglycemia', 'hyperglycaemia', 'hypoglycaemia', 'insulin', 'high blood sugar', 'low blood sugar'],
      steps: [['Body cannot use', 'sugar well'], ['Blood sugar runs high', '(or low with medicine)'], ['Diet, medicines,', 'insulin, checks']], cap: 'Illness can push blood sugar up, so doses may change in hospital',
      plain: ['In diabetes the body does not make or use insulin well, so sugar builds up in the blood. Illness and stress can raise it further, and diabetes medicines can sometimes push it too low.', 'In hospital we check your sugar often and adjust insulin or tablets. A plan for home may be different from what you take here.'],
      treat: ['Regular finger-prick or sensor sugar checks', 'Insulin or tablets adjusted to your needs', 'Regular meals and carbohydrates timed with your medicine', 'A plan for home, with follow-up'],
      red: ['Shaky, sweaty, confused or very hungry: low sugar, tell us at once', 'Very thirsty with lots of urine or vomiting', 'Drowsiness, fast breathing, or fruity breath', 'Sugar readings out of the range your team gave you'],
      bedside: ['We check your sugar often', 'Insulin or tablets are adjusted', 'Tell us if you feel shaky or sweaty'] }
  ];
  E.forEach(function (e) { e.diagram = flow(e.steps, e.cap); e.draft = true; });
  PV.ENTRIES = E;
  PV.get = function (id) { for (var i = 0; i < E.length; i++) if (E[i].id === id) return E[i]; return null; };

  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var NEG = /(?:^| )(?:no|not|without|denies|denied|negative for|neg for|r o|rule out|ruled out|nil|never)(?: [a-z0-9]+){0,2} $/;
  function titleTerms(t) { var a = [norm(t.replace(/\(.*?\)/g, ''))]; var m = t.match(/\((.*?)\)/); if (m) a.push(norm(m[1])); a.push(norm(t.split('&')[0])); return a.filter(function (x) { return x && x.length > 2; }); }
  /* does the single text item hit term k (already normalized)? short terms (<=3 chars) need capitals in running text; an item that is exactly the term always counts */
  function hit(raw, n, k) {
    if (n === k) return true;
    if (k.length <= 3) { var re = new RegExp('(^|[^A-Za-z0-9])' + k.toUpperCase() + '([^A-Za-z0-9]|$)'); return re.test(raw) && !negAll(n, k); }
    return (' ' + n + ' ').indexOf(' ' + k + ' ') >= 0 && !negAll(n, k);
  }
  function negAll(n, k) { var h = ' ' + n + ' ', i = h.indexOf(' ' + k + ' '), any = false; if (i < 0) return false; while (i >= 0) { if (!NEG.test(h.slice(Math.max(0, i - 30), i + 1))) return false; any = true; i = h.indexOf(' ' + k + ' ', i + 1); } return any; }
  PV.findMatchingVisuals = function (input) {
    var items = (Array.isArray(input) ? input : [input]).filter(function (x) { return x != null && x !== ''; }).map(String);
    var out = [];
    E.forEach(function (e) {
      var terms = e.keywords.map(norm).concat(titleTerms(e.title)), got = [];
      items.forEach(function (raw) { var n = norm(raw); terms.forEach(function (k) { if (k && hit(raw, n, k) && got.indexOf(k) < 0) got.push(k); }); });
      if (got.length) out.push({ id: e.id, title: e.title, category: e.category, matched: got });
    });
    return out;
  };
  /* drop entries whose only hits are subsumed (e.g. a note saying "PE on apixaban" still shows both); keep list as found, max n */
  PV.pill = function (id, extraCls) { var e = PV.get(id); if (!e) return ''; PV.injectStyle(); return '<button type="button" class="pvpill no-print' + (extraCls ? ' ' + extraCls : '') + '" onclick="event.stopPropagation();PV.open(\'' + e.id + '\')" title="Open the patient visual explainer (draft). Nothing patient-specific is shared.">Visual: ' + esc(e.title) + '</button>'; };
  PV.pills = function (input, max) { return PV.findMatchingVisuals(input).slice(0, max || 4).map(function (m) { return PV.pill(m.id); }).join(' '); };

  /* ---------- plain handout (no markdown symbols, no patient data) ---------- */
  function ul(a) { return '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }
  function body(e, bedside) {
    if (bedside) return '<div class="pvd">' + e.diagram + '</div>' + '<h2>The short version</h2>' + ul(e.bedside) + '<h2 class="pvred">Tell your nurse right away if</h2>' + ul(e.red);
    return '<div class="pvd">' + e.diagram + '</div><h2>What is it?</h2>' + e.plain.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '<h2>How it is treated</h2>' + ul(e.treat) + '<h2 class="pvred">Get help right away if</h2>' + ul(e.red);
  }
  PV.handoutHtml = function (id, opt) {
    var e = PV.get(id); if (!e) return ''; var b = !!(opt && opt.bedside);
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(e.title) + '</title><style>body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;max-width:760px;font-size:' + (b ? '22px' : '15px') + ';line-height:1.45}h1{font-size:' + (b ? '34px' : '24px') + ';margin:0 0 10px}h2{font-size:' + (b ? '24px' : '17px') + ';margin:18px 0 6px;border-bottom:1px solid #ccc}h2.pvred{color:#a12a1f}li{margin:3px 0}.pvd svg{width:100%;height:auto;max-width:620px}.note{margin-top:22px;font-size:12px;color:#555}</style></head><body><h1>' + esc(e.title) + '</h1>' + body(e, b) +
      '<p class="note">General information only. Ask your care team how this applies to you.' + (PV.REVIEWED ? '' : ' Draft content, not yet reviewed by a clinician.') + '</p></body></html>';
  };
  PV.print = function (id, opt) {
    var html = PV.handoutHtml(id, opt); if (!html || typeof document === 'undefined') return false;
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
    var d = f.contentWindow.document; d.open(); d.write(html); d.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (x) { } setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 2000); }, 150);
    return true;
  };

  /* ---------- non-blocking drawer (opens only from a click) ---------- */
  var st = { id: null, bedside: false }, styled = false;
  PV.injectStyle = function () {
    if (styled || typeof document === 'undefined') return; styled = true;
    var s = document.createElement('style');
    s.textContent = '.pvpill{display:inline-block;margin:2px 4px 2px 0;padding:2px 9px;border:1px solid #4a6fa5;background:#eef3fa;color:#27456f;border-radius:12px;font:600 11.5px Arial,sans-serif;cursor:pointer}.pvpill:hover{background:#dde8f6}' +
      '#pvDr{position:fixed;top:0;right:0;bottom:0;width:min(460px,100%);background:#fff;color:#111;z-index:25;box-shadow:-4px 0 18px rgba(0,0,0,.25);overflow:auto;padding:12px 16px;box-sizing:border-box;font:14px/1.45 Arial,sans-serif}' +
      '#pvDr h3{margin:0 0 2px;font-size:19px}#pvDr h4{margin:14px 0 4px;font-size:14px;border-bottom:1px solid #ddd}#pvDr h4.pvred{color:#a12a1f}#pvDr svg{width:100%;height:auto}#pvDr li{margin:2px 0}#pvDr .pvdraft{background:#fff4d6;border:1px solid #e0b400;border-radius:6px;padding:4px 8px;font-size:12px;margin:6px 0}' +
      '#pvDr .pvbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0}#pvDr button,#pvDr select{font:inherit;padding:3px 9px;border:1px solid #888;border-radius:6px;background:#f6f6f6;cursor:pointer}#pvDr button[aria-pressed=true]{background:#27456f;color:#fff;border-color:#27456f}#pvDr.pvbed{font-size:19px}#pvDr.pvbed h3{font-size:26px}#pvDr.pvbed h4{font-size:20px}';
    document.head.appendChild(s);
  };
  function render() {
    var e = PV.get(st.id), dr = document.getElementById('pvDr'); if (!e || !dr) return;
    dr.className = st.bedside ? 'pvbed' : '';
    dr.innerHTML = '<div class="pvbar" style="justify-content:space-between"><select id="pvSel" aria-label="Choose explainer">' + E.map(function (x) { return '<option value="' + x.id + '"' + (x.id === e.id ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join('') + '</select><button type="button" id="pvX" aria-label="Close explainer">Close ✕</button></div>' +
      '<h3>' + esc(e.title) + '</h3>' + (PV.REVIEWED ? '' : '<div class="pvdraft">Draft clinical content for clinician review. Check wording and red flags before giving to a patient.</div>') +
      '<div class="pvbar"><button type="button" id="pvBed" aria-pressed="' + st.bedside + '">Bedside View</button><button type="button" id="pvPr">Print Handout</button></div>' +
      body(e, st.bedside).replace(/<h2/g, '<h4').replace(/<\/h2>/g, '</h4>') + '<div class="pvdraft" style="background:#f2f2f2;border-color:#ccc">General information only. It contains no patient details.</div>';
    document.getElementById('pvSel').onchange = function () { st.id = this.value; render(); };
    document.getElementById('pvX').onclick = PV.close;
    document.getElementById('pvBed').onclick = function () { st.bedside = !st.bedside; render(); };
    document.getElementById('pvPr').onclick = function () { PV.print(st.id, { bedside: st.bedside }); };
  }
  PV.open = function (id) {
    if (typeof document === 'undefined' || !PV.get(id)) return; PV.injectStyle(); st.id = id;
    var dr = document.getElementById('pvDr');
    if (!dr) { dr = document.createElement('aside'); dr.id = 'pvDr'; dr.setAttribute('role', 'dialog'); dr.setAttribute('aria-modal', 'false'); dr.setAttribute('aria-label', 'Patient visual explainer'); dr.className = 'no-print'; document.body.appendChild(dr); }
    render();
  };
  PV.close = function () { var d = typeof document !== 'undefined' && document.getElementById('pvDr'); if (d) d.parentNode.removeChild(d); };
  if (typeof document !== 'undefined') document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') PV.close(); });
  root.PV = PV;
  if (typeof module !== 'undefined' && module.exports) module.exports = PV;
})(typeof window !== 'undefined' ? window : globalThis);
