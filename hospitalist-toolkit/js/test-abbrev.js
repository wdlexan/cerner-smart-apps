/* abbreviateTestForTodo(text): standard inpatient shorthand for a test name, used only for the Patient List To-do column and the printed / exported
   rounding list. The full names stay in Tests to review and Suggested tests & workup. Classic script (no DOM): window.abbreviateTestForTodo, window.TA + module.exports. */
(function(root){
'use strict';
var WHOLE=[ // whole-name rules (checked first, after dash / x normalising)
 [/^(?:serum\s*(?:&|and)\s*urine\s+osmolality)\s*,\s*urine\s+na\+?\s*,\s*TSH\s*,\s*(?:AM\s+)?cortisol\b.*$/i,'HypoNa panel (osms, UNa, TSH, cortisol)'],
 [/^(?:serum\s+)?beta-?hydroxybutyrate\s*\+\s*VBG\b.*$/i,'BHB + VBG'],
 [/^random\s+(?:serum\s+)?cortisol\s*\+\s*ACTH\b.*$/i,'Cortisol + ACTH']];
var TOK=[ // [regex, replacement] applied in order to what is left
 [/\btransthoracic\s+echo(?:cardiogram|cardiography)?(?:\s*\(\s*TTE\s*\))?/ig,'TTE'],
 [/\btransesophageal\s+echo(?:cardiogram|cardiography)?(?:\s*\(\s*TEE\s*\))?/ig,'TEE'],
 [/\b(?:renal|kidney)\s+ultra-?sound\b/ig,'Renal US'],
 [/\babdomin(?:al|o)\s+ultra-?sound\b/ig,'Abdo US'],
 [/\bRUQ\s+ultra-?sound\b/ig,'RUQ US'],
 [/\b(?:(?:lower\s+extremity|leg|LE)\s+)?(?:venous\s+)?doppler(?:\s+(?:of\s+)?(?:the\s+)?(?:legs?|lower\s+extremit\w+))?/ig,function(m){return /venous|leg|lower|\bLE\b/i.test(m)?'LE Doppler':m;}],
 [/\bchest\s+(?:x-?ray|radiograph)\b/ig,'CXR'],
 [/\bCT\s+pulmonary\s+angio(?:gram|graphy)\b/ig,'CTPA'],
 [/\bCT\s+abdomen\s*(?:\/|and|&)\s*pelvis\b/ig,'CT A/P'],
 [/\b12-?\s*lead\s+(?:ECG|EKG)\s+STAT\b/ig,'STAT ECG'],
 [/\b12-?\s*lead\s+(?:ECG|EKG)\b/ig,'ECG'],[/\bEKG\b/g,'ECG'],
 [/\bblood\s+cultures?\b/ig,'BCx'],[/\burine\s+cultures?\b/ig,'UCx'],
 [/\burinalysis\s*\/\s*microscopy\b/ig,'UA / micro'],[/\burinalysis\b/ig,'UA'],
 [/\bgroup\s*(?:&|and)\s*screen\s*\/\s*crossmatch\b/ig,'G&S / XM'],[/\bgroup\s*(?:&|and)\s*screen\b/ig,'G&S'],[/\bcrossmatch\b/ig,'XM'],
 [/\bserial\s+troponins?\b/ig,'Serial Trop'],[/\btroponins?\b/ig,'Trop'],
 [/\bserum\s+&\s+urine\s+osmolality\b/ig,'S/U osms'],[/\burine\s+Na\+?/ig,'UNa'],[/\bserum\s+beta-?hydroxybutyrate\b/ig,'BHB'],[/\brandom\s+serum\s+cortisol\b/ig,'Cortisol'],
 [/\s+until\s+clear\b/ig,''],
 [/\bultra-?sound\b/ig,'US'],[/\bechocardiogram\b/ig,'TTE'],[/\bcultures?\b/ig,'Cx']];
function abbreviate(text){
  var orig=String(text==null?'':text),s=orig.replace(/[–—]/g,'-').replace(/×/g,'x').replace(/\s+/g,' ').trim();if(!s)return orig;
  for(var i=0;i<WHOLE.length;i++)if(WHOLE[i][0].test(s))return WHOLE[i][1];
  TOK.forEach(function(r){s=s.replace(r[0],r[1]);});
  var noParen=s.replace(/\s*\([^)]*\)/g,'').replace(/\s+/g,' ').trim();if(noParen)s=noParen;      // "(if obstruction possible)", "(prior to abx)", "(post-shift)"
  s=s.replace(/\s+in\s+(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*(?:hours?|hrs?|h)\b/ig,function(m,n){return ' ('+n.replace(/\s+/g,'')+'h)';}); // "in 6-12 h" -> "(6-12h)"
  s=s.replace(/(\d)\s*(?:hours?|hrs?)\b/ig,'$1h').replace(/\bhours?\b/ig,'h');
  s=s.replace(/^serum\s+(?=\S)/i,'').replace(/\s*\/\s*/g,function(m){return m;}).replace(/\s+/g,' ').trim();
  return s||orig.trim();}
var TA={abbreviate:abbreviate};
if(typeof module!=='undefined'&&module.exports)module.exports=TA;
root.TA=TA;root.abbreviateTestForTodo=abbreviate;
})(typeof window!=='undefined'?window:globalThis);
