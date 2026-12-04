import {demoStore,managedStore,pictureBlob} from './v2-store.mjs';
import {mountEditor} from './v2-editor.mjs?v=9.2';
const $=id=>document.getElementById(id);
const view=window.familyTreeV2View;
const host=$('v2-editor'),entry=$('v2-open');
let epoch=0;
const say=msg=>{$('source').textContent=msg;};
const production=document.documentElement.dataset.treeMode==='shared';
const api=production?null:demoStore(view.sample());
function show(doc,api,opts={},loadToken=epoch){
 if(loadToken!==epoch)return;
 view.show(doc,{uploads:opts.uploads,fetchPortrait:async id=>pictureBlob(opts.uploads?.get(id)||await api.portrait(id,!!opts.edit))});
}
if(!production){
 entry.onclick=async()=>{
  if(!host.hidden)return;
  // Never bring the owner's locally opened export or its photos into the persistent demo.
  if($('demo').hidden===false){say('A tartós mentés kipróbálásához előbb válts vissza a mintához.');return;}
  const token=++epoch;
  try{
   await mountEditor(host,{api,local:true,apply:(doc,opts)=>show(doc,api,opts,token),
    close:()=>{epoch++;view.reset();say('Most kitalált mintaadatok láthatók.');}});
   host.scrollIntoView({block:'start'});
  }catch{say('A mintaszerkesztő nem tölthető be.');}
 };
}else{
 entry.hidden=true;
 window.activateManagedFamilyTree=async (db)=>{
  const token=++epoch;entry.hidden=true;host.hidden=true;host.replaceChildren();
  const protectedApi=managedStore(db);
  const close=()=>{host.hidden=true;void reload().catch(()=>window.clearManagedFamilyTree());};
  async function reload(){
   const out=await protectedApi.load(false);
   if(token!==epoch)return;
   if(out?.document)show(out.document,protectedApi,{},token);
   document.body.dataset.ready='true';
   say(out?.document?.people?.length?'A zárt családfa betöltve.':'Nincs még megjelenítésre jóváhagyott adatlap.');
  }
  window.clearManagedFamilyTree=()=>{++epoch;delete document.body.dataset.ready;host.hidden=true;host.replaceChildren();view.reset();};
  try{
   await reload();
   await protectedApi.load(true);
   if(token!==epoch)return;
   entry.hidden=false;entry.textContent='Családfa szerkesztése';
   entry.onclick=async()=>{
    if(!host.hidden||token!==epoch)return;
    try{await mountEditor(host,{api:protectedApi,local:false,apply:(doc,opts)=>show(doc,protectedApi,opts,token),matchPortraits:view.matchPortraits,close});if(token!==epoch){host.hidden=true;host.replaceChildren();return;}host.scrollIntoView({block:'start'});}
    catch{say('A szerkesztéshez aktív adminisztrátori jog szükséges.');}
   };
  }catch{if(token===epoch&&document.body.dataset.ready!=='true')say('A zárt családfához aktív családtagi bejelentkezés szükséges.');}
 };
}
