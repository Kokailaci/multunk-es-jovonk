const status=document.getElementById('source');
try{
await new Promise((ok,fail)=>{const tag=document.createElement('script');tag.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2";tag.onload=ok;tag.onerror=fail;document.head.append(tag);});
const db=window.supabase.createClient("https://ociheckltzizunicgako.supabase.co","sb_publishable_BciYZEB3FpwdM1645w_7IA_aAgJXP_6",{auth:{storageKey:"multunk-es-jovonk-auth"}});

let user=null,seq=0;
async function sessionChanged(session){
 const n=++seq,id=session?.user?.id||null;
 if(!id){user=null;window.clearManagedFamilyTree?.();status.textContent='Előbb jelentkezz be a családi oldalon.';return;}
 if(user===id&&document.body.dataset.ready==='true')return;
 user=id;
 if(n===seq)await window.activateManagedFamilyTree(db);
}
db.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>{void sessionChanged(session);},0);});
window.addEventListener('pagehide',()=>{user=null;window.clearManagedFamilyTree?.();});
window.addEventListener('pageshow',event=>{if(event.persisted)void db.auth.getSession().then(r=>sessionChanged(r.data.session));});

}catch{status.textContent='A családi belépés nem tölthető be. A régi családfa a családi oldalon elérhető.';}
