import {auditDocument,importGEDCOM,exportGEDCOM} from './ged.mjs';
import {pictureFile,photoLimit} from './v2-store.mjs';
const element=(tag,attrs,text)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{}))n.setAttribute(k,v);if(text)n.textContent=text;return n;};
const nextId=(items,key,letter)=>{const ids=new Set(items.map(x=>x[key]));let i=1;while(ids.has('@'+letter+i+'@'))i++;return '@'+letter+i+'@';};
const viewName=(p)=>p.name+' ('+p.id+')';
const caption={saved:'A mentés elkészült.',draft:'Változtatás készült. A véglegesítéshez mentsd el.'};
const dateValue=(s)=>String(s||'').trim();
const year=(s)=>s.match(/^(\d{1,4})-/)?.[1]||s.match(/(?:^|\s)(\d{1,4})(?=$|\s)(?!.*\d{4})/)?.[1]||'';
function message(host,text,error=false){host.textContent=text;host.classList.toggle('error',error);}
function options(select,options,placeholder='',selected=''){
 select.replaceChildren();
 if(placeholder)select.append(element('option',{value:''},placeholder));
 for(const [k,v] of options)select.append(element('option',{value:k},v));
 select.value=selected;
}
export async function mountEditor(host,{api,apply,close,matchPortraits,local=false}){
 const field=(id)=>host.querySelector('#v2-'+id);
 host.innerHTML=`<div class="v2-head"><div><p class="eyebrow">Adminisztrátori munkafelület</p><h2>Családfa szerkesztése</h2></div><button id="v2-close" type="button" class="secondary">Bezárás</button></div>
 <p id="v2-mode"></p><p id="v2-status" class="notice" role="status" aria-live="polite"></p>
 <div class="v2-actions"><button type="button" id="v2-save">Változtatások mentése</button><button type="button" id="v2-reload" class="secondary">Mentett változat betöltése</button><button type="button" class="secondary" id="v2-export">GEDCOM-export</button>
 <label id="v2-import-label" class="picker secondary">GEDCOM-import ellenőrzésre<input type="file" id="v2-import" accept=".ged,.gedcom,text/plain"></label><label id="v2-portraits-label" class="picker secondary">Exportált fotómappa kiválasztása<input type="file" id="v2-portraits" webkitdirectory multiple></label></div>
 <section id="v2-import-review" hidden><p id="v2-import-summary"></p><button id="v2-import-use" type="button" class="secondary">Hozzáadás a piszkozathoz</button></section>
 <details><summary>Adatellenőrzés és hiányzó adatok</summary><p id="v2-audit"></p><div id="v2-date-problems"></div></details>
 <details id="v2-visibility">
  <summary>Családi láthatóság és hozzájárulás</summary>
  <p id="v2-visibility-count" role="status"></p>
  <p>Az itt megjelenő lista csak a szerkesztőknek látható. Élő vagy ismeretlen státuszú személynél csak akkor rögzíts hozzájárulást, ha azt ténylegesen megkaptad.</p>
  <label>Ellenőrizendő személy <select id="v2-visibility-person"></select></label>
  <button type="button" class="secondary" id="v2-visibility-open">Adatlap megnyitása</button>
 </details>
 <div class="v2-columns">
  <form id="v2-person-form"><h3>Személyek és portrék</h3>
   <label>Személy kiválasztása <select id="v2-person"></select></label>
   <label>Teljes név <input id="v2-name" required maxlength="200" autocomplete="off"></label>
   <label>Születési dátum <input id="v2-birth" maxlength="64" placeholder="ÉÉÉÉ-HH-NN vagy GEDCOM-dátum"></label>
   <label>Halálozási dátum <input id="v2-death" maxlength="64" placeholder="ÉÉÉÉ-HH-NN vagy GEDCOM-dátum"></label>
   <label>Születési település <input id="v2-city" maxlength="75"></label>
   <label><input id="v2-deceased" type="checkbox"> Az elhunyt státusz igazolt</label>
   <label><input id="v2-approved" type="checkbox"> Az adatlapot ellenőriztem, megjelenhet</label>
   <label><input id="v2-consent" type="checkbox"> Az érintett hozzájárulását megkaptam</label>
   <p id="v2-person-visibility" aria-live="polite"></p>
   <button type="button" class="secondary" id="v2-visibility-stage">Csak a láthatóság rögzítése a piszkozatban</button>
   <label>Portré kiválasztása <input type="file" id="v2-photo" accept="image/jpeg,image/png,image/webp"></label>
   <p id="v2-photo-info"></p><button type="submit" class="secondary">Személy rögzítése a piszkozatban</button>
  </form>
  <form id="v2-family-form"><h3>Családi kapcsolatok</h3>
   <label>Családi ág kiválasztása <select id="v2-family"></select></label>
   <label>Első szülő / pár <select id="v2-adult-a"></select></label>
   <label>Második szülő / pár <select id="v2-adult-b"></select></label>
   <label>Gyermekek <select id="v2-children" multiple size="7"></select></label>
   <small>A meglévő gyermekek jelölve vannak. Több gyermekhez használd a Ctrl billentyűt, vagy telefonon válaszd ki őket a listából.</small>
   <button type="submit" class="secondary">Kapcsolat rögzítése a piszkozatban</button>
  </form>
 </div>`;
 field('mode').textContent=local?'Csak próbához, kitalált adatokkal. A mentés ebben a böngészőben marad, nem kerül át az éles oldalra. Valódi adatot ide ne írj be.':'A jóváhagyott adatokat kizárólag jogosult családtagok láthatják. Az élő személyhez hozzájárulás szükséges.';
 field('photo-info').textContent='Eredeti fájl, átméretezés nélkül. Legfeljebb '+photoLimit/1048576+' MiB.';
 if(local)field('import-label').hidden=true;
 if(local||!matchPortraits)field('portraits-label').hidden=true;
 let revision,doc,uploads=new Map(),dirty=false,busy=false,pendingImport=null;
 const status=(s,error=false)=>message(field('status'),s,error);
 function choices(pi='',fi=''){
  const people=doc.people.map(p=>[p.id,viewName(p)]).sort((a,b)=>a[1].localeCompare(b[1],'hu'));
  options(field('person'),people,'Új személy',pi);
  options(field('family'),doc.families.map(f=>[f.sourceId,f.adults.map(a=>doc.people.find(p=>p.id===a)?.name||a).join(' és ')+' ('+f.sourceId+')']),'Új családi ág',fi);
  for(const id of ['adult-a','adult-b'])options(field(id),people,'Nincs megadva');
  options(field('children'),people);
  showAudit();showPerson();showFamily();showVisibility();
 }
 let issues=new Set();
 const restricted=p=>p.restricted===true||p.hiddenSource===true||!!p.resn;
 const familyVisible=p=>p.approved===true&&(p.living===false||p.consent===true)&&!restricted(p);
 function visibilityReason(p){
  if(restricted(p))return 'a forrás korlátozza';
  if(issues.has(p.id))return 'ellenőrizendő dátum';
  if(p.living!==false&&p.consent!==true)return 'nincs rögzített hozzájárulás';
  if(!p.approved)return 'jóváhagyásra vár';
  return 'látható a családi nézetben';
 }
 function showVisibility(){
  const target=field('visibility-person'), selected=target.value;
  const visible=doc.people.filter(familyVisible).length;
  field('visibility-count').textContent=visible+' / '+doc.people.length+' adatlap látható a családi nézetben a piszkozat szerint. A változásokat a Változtatások mentése gomb véglegesíti.';
  const needs=doc.people.filter(p=>!familyVisible(p)||issues.has(p.id)).sort((a,b)=>a.name.localeCompare(b.name,'hu')||a.id.localeCompare(b.id));
  options(target,needs.map(p=>[p.id,viewName(p)+' · '+visibilityReason(p)]),needs.length?'Válassz személyt':'Nincs ellenőrizendő adatlap',selected);
  if(!target.value)target.value='';
  field('visibility-open').disabled=!target.value;
 }
 function checkVisibility(old,next,check){
  if(next.approved&&(!old||!familyVisible(old)||!old.approved)){
   if(restricted(next))throw Error('A forrás által korlátozott adatlap nem tehető láthatóvá.');
   if(check.has(next.id))throw Error('Ellenőrizetlen dátummal az adatlap nem tehető láthatóvá.');
   if(next.living!==false&&next.consent!==true)throw Error('A láthatósághoz előbb az érintett tényleges hozzájárulása szükséges.');
  }
 }
 function showAudit(){
  const summary=auditDocument(doc), problems=new Set([...summary.reversedDates,...summary.invalidDates.map(p=>p.id)]);
  issues=problems;
  field('audit').textContent=summary.missingBirth+' hiányzó születési dátum; '+summary.missingDeath+' hiányzó halálozási dátum; '+problems.size+' ellenőrzendő dátumú adatlap.';
  const host=field('date-problems');host.replaceChildren();
  for(const id of problems){
   const p=doc.people.find(row=>row.id===id);if(!p)continue;
   const b=element('button',{type:'button',class:'secondary'},viewName(p));
   b.onclick=()=>{field('person').value=id;showPerson();field('birth').focus();};
   host.append(b);
  }
 }
 function showPerson(){
  const p=doc.people.find(p=>p.id===field('person').value);
  for(const [k,key] of [['name','name'],['birth','birthDate'],['death','deathDate'],['city','city']])field(k).value=p?.[key]||'';
  field('photo').value='';field('deceased').checked=p?.living===false;field('approved').checked=!!p?.approved;field('consent').checked=!!p?.consent;
  field('person-visibility').textContent=p?('Családi láthatóság: '+visibilityReason(p)+'.'):'';
  field('visibility-stage').disabled=!p;
 }
 function showFamily(){
  const f=doc.families.find(f=>f.sourceId===field('family').value);
  field('adult-a').value=f?.adults[0]||'';field('adult-b').value=f?.adults[1]||'';
  for(const opt of field('children').options)opt.selected=f?.children.includes(opt.value)||false;
 }
 function valid(next,dates=false){
  const audit=auditDocument(next);
  if(audit.cycle)throw Error('Körkörös rokonság: valaki saját felmenője lenne.');
  if(audit.invalidLinks.length)throw Error('Nem található vagy hibás szerepű személy van a rokoni kapcsolatban.');
  if(dates&&audit.reversedDates.length)throw Error('Az egyik halálozási dátum megelőzi a születést. Lásd az adatellenőrzést.');
  if(dates&&audit.invalidDates.length)throw Error('Van hibás dátum. Pontosítsd, vagy hagyd üresen, ha nem ismert.');
  return audit;
 }
 async function start(){
  const response=await api.load(true);
  if(!response?.document||!Array.isArray(response.document.people))throw Error('Nem tölthető be szerkeszthető családfa.');
  doc=structuredClone(response.document);revision=response.revision;uploads=new Map();dirty=false;
  choices();await apply(doc,{edit:true,uploads});status('Mentett változat betöltve.');
 }
 field('person').onchange=showPerson;field('family').onchange=showFamily;
 field('visibility-person').onchange=()=>{field('visibility-open').disabled=!field('visibility-person').value;};
 field('visibility-open').onclick=()=>{
  const id=field('visibility-person').value;if(!id||busy)return;
  field('person').value=id;showPerson();field('approved').focus();
 };
 field('visibility-stage').onclick=async()=>{
  if(busy)return;
  const id=field('person').value,old=doc.people.find(p=>p.id===id);if(!old)return;
  busy=true;
  try{
   const next=structuredClone(doc),p=next.people.find(p=>p.id===id);
   p.approved=field('approved').checked;p.consent=field('consent').checked;
   checkVisibility(old,p,issues);
   if(p.approved===old.approved&&p.consent===old.consent){status('A láthatóság nem változott.');return;}
   await apply(next,{edit:true,uploads});
   doc=next;dirty=true;choices(id,field('family').value);
   status('A láthatóság a piszkozatban módosult. Az adatlap többi mezője változatlan. A véglegesítéshez mentsd el.');
  }catch(e){status(e.message,true);}finally{busy=false;}
 };
 field('close').onclick=()=>{if(busy||(dirty&&!confirm('Elveted a nem mentett változtatásokat?')))return;host.hidden=true;close?.();};
 field('reload').onclick=()=>{if(busy||(dirty&&!confirm('Elveted a nem mentett változtatásokat?')))return;start().catch(e=>status(e.message,true));};
 field('person-form').onsubmit=async ev=>{
  ev.preventDefault();if(busy)return;busy=true;
  try{
   const next=structuredClone(doc),old=next.people.find(p=>p.id===field('person').value);
   const id=old?.id||nextId(next.people,'id','I'), name=field('name').value.trim();
   const birthDate=dateValue(field('birth').value),deathDate=dateValue(field('death').value);
   if(!name)throw Error('A teljes név kötelező.');

   if(deathDate&&!field('deceased').checked)throw Error('Halálozási dátumhoz az elhunyt státuszt is ellenőrizd.');
   const p={...old,id,name,birthDate,deathDate,born:year(birthDate),died:year(deathDate),city:field('city').value.trim(),
    living:!field('deceased').checked,approved:field('approved').checked,consent:field('consent').checked};
   if(old&&old.name!==name){delete p.given;delete p.surname;delete p.nameGedcom;}
   if(old)next.people[next.people.indexOf(old)]=p;else next.people.push(p);
   const check=valid(next), before=auditDocument(doc);
   checkVisibility(old,p,new Set([...check.reversedDates,...check.invalidDates.map(q=>q.id)]));
   if(check.reversedDates.includes(id)&&(!before.reversedDates.includes(id)||birthDate!==old?.birthDate||deathDate!==old?.deathDate))throw Error('A halálozás nem lehet a születés előtt.');
   if(check.invalidDates.some(p=>p.id===id)&&(!before.invalidDates.some(p=>p.id===id)||birthDate!==old?.birthDate||deathDate!==old?.deathDate))throw Error('A dátum nem értelmezhető.');
   const file=field('photo').files[0];
   if(file)uploads.set(id,await pictureFile(file));
   doc=next;choices(id,field('family').value);dirty=true;await apply(doc,{edit:true,uploads});status(caption.draft);
  }catch(e){status(e.message,true);}finally{busy=false;}
 };
 field('family-form').onsubmit=async ev=>{
  ev.preventDefault();if(busy)return;busy=true;
  try{
   const next=structuredClone(doc),existing=next.families.find(f=>f.sourceId===field('family').value);
   const adults=['adult-a','adult-b'].map(k=>field(k).value).filter(Boolean);
   const children=[...field('children').selectedOptions].map(x=>x.value);
   if(!adults.length||new Set(adults).size!==adults.length||adults.some(a=>children.includes(a)))throw Error('Válassz különböző szülőket és hozzájuk tartozó gyerekeket.');
   const sourceId=existing?.sourceId||nextId(next.families,'sourceId','F');
   if(existing){if(existing.adults.join(',')!==adults.join(','))delete existing.roles;existing.adults=adults;existing.children=children;}
   else next.families.push({sourceId,adults,children});
   valid(next);await apply(next,{edit:true,uploads});
   doc=next;dirty=true;choices(field('person').value,sourceId);status(caption.draft);
  }catch(e){status(e.message,true);}finally{busy=false;}
 };
 field('save').onclick=async()=>{
  if(busy||!dirty)return;busy=true;
  try{
   valid(doc);const saved=await api.save(doc,revision,uploads);
   revision=saved.revision;doc=saved.document;uploads=new Map();dirty=false;await apply(doc,{edit:true,uploads});choices(field('person').value,field('family').value);status(caption.saved+' Verzió: '+revision+'.');
  }catch(e){status(e.message,true);}finally{busy=false;}
 };
 field('export').onclick=()=>{
  if(busy)return;if(dirty){status('GEDCOM-export előtt mentsd el a piszkozatot.',true);return;}
  if(!local&&!confirm('A GEDCOM személyes adatokat tartalmazhat. Az exportot biztonságos helyre mentsd. Folytatod?'))return;
  try{
   valid(doc);
   const url=URL.createObjectURL(new Blob([exportGEDCOM(doc)],{type:'text/plain;charset=utf-8'}));
   const a=element('a',{href:url,download:local?'csaladfa-minta.ged':'csaladfa-'+revision+'.ged'});
   host.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){status(e.message,true);}
 };
 field('import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file||busy)return;
  pendingImport=null;field('import-review').hidden=true;busy=true;
  try{
   if(file.size>20*1024*1024)throw Error('A fájl nagyobb 20 MiB-nál.');
   const result=importGEDCOM(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
   const currentP=new Set(doc.people.map(p=>p.id)),currentF=new Set(doc.families.map(p=>p.sourceId));
   // Xrefs are export-local, so never overwrite or merge matches automatically.
   if(result.document.people.some(p=>currentP.has(p.id))||result.document.families.some(f=>currentF.has(f.sourceId)))throw Error('Azonos GEDCOM-azonosító már szerepel az adatbázisban. Az import nem írta felül a meglévő adatokat.');
   field('import-summary').textContent=result.document.people.length+' személy, '+result.document.families.length+' családi rekord; '+result.audit.reciprocal+' egyező és '+result.audit.mismatches.length+' eltérő visszahivatkozás; '+result.audit.portraitRefCount+' képhez hivatkozás. '+result.warnings.join(' ')+' Az importált adatlapok ellenőrzésig rejtve maradnak.';
   pendingImport=result.document;field('import-review').hidden=false;
  }catch(err){status(err.message,true);}finally{busy=false;}
 };
 field('portraits').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';if(!files.length||busy||!matchPortraits)return;busy=true;
  try{
   const matches=matchPortraits(doc,files),next=new Map(uploads);let accepted=0,invalid=0;
   for(const [id,file] of matches)try{next.set(id,await pictureFile(file));accepted++;}catch{invalid++;}
   if(accepted){uploads=next;dirty=true;await apply(doc,{edit:true,uploads});}
   const unresolved=doc.people.filter(p=>p.refs?.length&&!p.hiddenSource&&!p.portrait).length-matches.length;
   status(accepted+' eredeti portré a piszkozatban. '+unresolved+' nem egyező vagy nem egyértelmű, '+invalid+' nem támogatott vagy túl nagy. '+(accepted?'Mentésig nem kerülnek az adatbázisba.':''));
  }catch(err){status(err.message,true);}finally{busy=false;}
 };
 field('import-use').onclick=async()=>{
  if(!pendingImport||busy)return;busy=true;
  try{const next={...doc,people:[...doc.people,...pendingImport.people],families:[...doc.families,...pendingImport.families]};
   valid(next);await apply(next,{edit:true,uploads});doc=next;dirty=true;pendingImport=null;field('import-review').hidden=true;choices();status(caption.draft);
  }catch(e){status(e.message,true);}finally{busy=false;}
 };
 await start();
 host.hidden=false;
}
