/* Google Drive sign-in and API helpers, shared by the Rounding notebook (tools/round/index.html) and the consult drawer's specialist list (consult-widget.js).
   Classic script: the names below are globals. OAuth Web client ID in localStorage tk_gdrive_client_id; access token in memory only (~1 h). */
const GD_FOLDER='1bzeFDmIMtNV9EsUMprliFqBcuWTpAvBv',GD_FOLDER_NAME='hospitalist toolkit rounding',GD_NAME='rounding-notebook.json',GD_SCOPE='https://www.googleapis.com/auth/drive',GD_CID='tk_gdrive_client_id',GD_FID='tk_gdrive_file_id',GD_FNAME='tk_gdrive_file_name';
let gdTok=null,gdExp=0;
/* Client ID: the one saved in this browser wins; DEFAULT_GOOGLE_CLIENT_ID is used only when none is saved. gdMemCid holds an ID the browser refused to store (blocked / full) until reload. */
const DEFAULT_GOOGLE_CLIENT_ID='';
let gdMemCid='';
function gdCid(){if(gdMemCid)return gdMemCid;let v='';try{v=(localStorage.getItem(GD_CID)||'').trim();}catch(e){}return v||DEFAULT_GOOGLE_CLIENT_ID;}
/* returns false when the ID could not be written, so the caller can say so */
function gdCidStore(v){v=String(v||'').trim();if(!v)return false;try{localStorage.setItem(GD_CID,v);if(localStorage.getItem(GD_CID)===v){gdMemCid='';return true;}}catch(e){}gdMemCid=v;return false;}
/* Reset Drive auth: revoke and drop the sign-in token; the saved Client ID is kept */
function gdForget(){const t=gdTok;gdTok=null;gdExp=0;
  try{if(t&&window.google&&google.accounts&&google.accounts.oauth2)google.accounts.oauth2.revoke(t,()=>{});}catch(e){}
  try{['tk_gdrive_token','tk_gdrive_token_exp'].forEach(k=>localStorage.removeItem(k));}catch(e){}}
function gdLoad(){return new Promise((ok,bad)=>{if(window.google&&google.accounts&&google.accounts.oauth2)return ok();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=()=>ok();s.onerror=()=>bad(new Error('Could not load Google sign-in (offline?)'));document.head.appendChild(s);});}
/* The token request must start in the same tick as the tap (iOS Safari blocks a popup opened after an await / .then), so when Google's script is
   already loaded everything below runs synchronously; if it is not loaded yet we start loading and ask for a second tap. */
function gdErr(msg,code){const e=new Error(msg);e.gdCode=code||'';return e;}
function gdToken(interactive){
  if(gdTok&&Date.now()<gdExp-60000)return Promise.resolve(gdTok);
  if(!interactive)return Promise.reject(gdErr('not signed in','expired'));
  if(!navigator.onLine)return Promise.reject(new Error('offline'));
  const id=gdCid();
  if(!id){const er=new Error('Google client ID needed');er.needCid=true;return Promise.reject(er);}
  if(!(window.google&&google.accounts&&google.accounts.oauth2)){gdLoad().catch(()=>{});return Promise.reject(gdErr('Google sign-in is still loading — tap the button again in a moment.','loading'));}
  return new Promise((ok,bad)=>{try{
    const tc=google.accounts.oauth2.initTokenClient({client_id:id,scope:GD_SCOPE,
      callback:r=>{if(r.error)return bad(gdErr(r.error_description||r.error,r.error));gdTok=r.access_token;gdExp=Date.now()+(r.expires_in||3600)*1000;ok(gdTok);},
      error_callback:e=>bad(gdErr((e&&(e.message||e.type))||'sign-in failed',(e&&e.type)||'failed'))});
    tc.requestAccessToken();}catch(x){bad(gdErr(String(x&&x.message||x),'failed'));}});}
/* plain-language reason + origin / client-ID hint for auth failures */
function gdOriginHint(){const id=gdCid(),o=location.origin;
  return ' Check: this page\'s origin ('+(o==='null'?'file:// — Google sign-in does not work from a local file; open the https:// address':o)+') must be listed under “Authorized JavaScript origins” for the Client ID '+(id?'…'+id.slice(-26):'(none saved)')+' in Google Cloud Console, and the Client ID must be type “Web application”. If the Client ID is wrong, change it with 🔑 Client ID (shown after ⟲ Reset Drive auth).';}
function gdAuthExplain(e){const c=String((e&&e.gdCode)||'');
  if(c==='popup_failed_to_open')return 'Safari blocked the Google sign-in window. Tap the cloud button once more (right after tapping, not later) and allow pop-ups for this site (Settings → Safari → Block Pop-ups off; private browsing and some content blockers also block it).'+gdOriginHint();
  if(c==='popup_closed')return 'The Google sign-in window was closed before it finished. Tap the cloud button to try again.';
  if(c==='loading')return e.message;
  if(c==='expired')return 'Google sign-in expired — tap the cloud button to sign in again. If it keeps failing use ⟲ Reset Drive auth.';
  if(c==='access_denied')return 'Google sign-in was declined or this Google account is not allowed to use the Client ID (OAuth consent screen in “Testing” mode needs your account listed as a test user).'+gdOriginHint();
  if(c)return 'Google rejected the sign-in ('+c+').'+(e.message&&e.message!==c?' '+e.message:'')+gdOriginHint();
  return '';}
async function gdApi(url,opt){const r=await fetch(url,Object.assign({},opt,{headers:Object.assign({Authorization:'Bearer '+gdTok},(opt&&opt.headers)||{})}));
  if(r.status===401){gdTok=null;gdExp=0;}
  if(!r.ok){let m='';try{m=(await r.json()).error.message;}catch(e){}const er=new Error('Drive '+r.status+(m?': '+m:''));er.status=r.status;throw er;}
  return r.json();}
/* plain-language reason for the status bar */
function gdExplain(e){const st=e&&e.status,m=String((e&&e.message)||e||'');const ax=gdAuthExplain(e);if(ax)return ax;
  if(st===401)return 'Google sign-in expired — click the cloud button to sign in again.';
  if(st===403)return 'Google Drive refused access to the folder “'+GD_FOLDER_NAME+'” ('+GD_FOLDER+'). Sign in with the Google account that owns or can edit it, and allow Drive access.';
  if(st===404)return 'The folder “'+GD_FOLDER_NAME+'” ('+GD_FOLDER+') or the linked file was not found or is not accessible with this Google account.';
  return m;}
