import {fillMissingPreviews} from './photo-preview.mjs';
const status=document.querySelector('#status'),start=document.querySelector('#start'),stop=document.querySelector('#stop');
const db=window.supabase?.createClient('https://ociheckltzizunicgako.supabase.co','sb_publishable_BciYZEB3FpwdM1645w_7IA_aAgJXP_6',{auth:{storageKey:'multunk-es-jovonk-auth'}});
let run=null,allowed=false;
stop.addEventListener('click',()=>{if(run)run.stop=true;stop.disabled=true;});
async function authorize(){
 if(!db)throw Error('A belépési szolgáltatás nem töltődött be.');
 const {data,error}=await db.auth.getSession();
 if(error||!data?.session?.user)return false;
 const member=await db.from('family_members').select('role,active').eq('user_id',data.session.user.id).maybeSingle();
 if(member.error)throw Error('A jogosultság nem ellenőrizhető.');
 return member.data?.active&&member.data.role==='admin';
}
async function phase(){
 try{
  allowed=await authorize();
  status.textContent=allowed?'Az eredeti képek változatlanok maradnak. Csak hiányzó kisképek készülnek.':'Lépj be a családi oldalra adminisztrátorként, majd nyisd meg ezt az oldalt újra.';
  start.disabled=!allowed;start.hidden=!allowed;
 }catch(e){status.textContent=e.message;}
}
start.addEventListener('click',async()=>{
 if(!allowed||run)return;
 run={stop:false};start.disabled=true;stop.hidden=false;stop.disabled=false;
 const active=()=>Boolean(run&&!run.stop&&allowed);
 try{
  if(!await authorize())throw Error('Az adminisztrátori belépés lejárt.');
  const results=await db.from('family_meetings').select('year,meeting_no').order('year',{ascending:true}).order('meeting_no',{ascending:true});
  if(results.error)throw Error('Az albumlista nem érhető el.');
  const folders=results.data.map(r=>String(r.year)+(Number(r.meeting_no)===1?'':'-'+r.meeting_no));
  const source=db.storage.from('family-meeting-photos'),previews=db.storage.from('family-meeting-thumbnails');
  let transferred=0;
  const bounded={list:(...args)=>source.list(...args),download:async(path)=>{
   if(transferred>=95000000){run.stop=true;return {error:Error('Elérte a futás az adatforgalmi plafont.')};}
   const r=await source.download(path);if(r.data)transferred+=r.data.size;return r;
  }};
  const text=r=>'Új előnézet: '+r.created+' · már megvolt: '+r.already+' · sikertelen: '+r.failed;
  status.textContent='Meglévő kisképek ellenőrzése…';
  const overall=await fillMissingPreviews({source:bounded,previews,folders,active,progress:r=>{status.textContent='Folyamatban. '+text(r);}});
  status.textContent=(run.stop?'Leállítva. ':(overall.failed?'Ellenőrzés szükséges. ':'Elkészült. '))+text(overall);
 }catch(e){status.textContent=e.message||'A művelet nem fejeződött be.';}
 finally{run=null;start.disabled=!allowed;stop.disabled=true;}
});
db?.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){allowed=false;if(run)run.stop=true;start.disabled=true;}});
void phase();
