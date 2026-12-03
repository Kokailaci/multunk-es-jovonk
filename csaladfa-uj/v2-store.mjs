const KEY='csaladfa-demo-v8';
export const photoLimit=2*1024*1024;
const mimes=new Set(['image/jpeg','image/png','image/webp']);
export async function pictureFile(file){
 if(!file||!mimes.has(file.type)||file.size>photoLimit||!file.size)throw Error('JPG, PNG vagy WebP képet válassz, legfeljebb 2 MiB méretben.');
 const decoded=await createImageBitmap(file).catch(()=>null);
 if(!decoded)throw Error('A képfájl nem olvasható.');
 decoded.close();
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
 for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return {mime:file.type,base64:btoa(binary)};
}
export function pictureBlob(payload){
 if(!payload||!mimes.has(payload.mime)||typeof payload.base64!=='string'||payload.base64.length>photoLimit*1.5)return null;
 try{return new Blob([Uint8Array.from(atob(payload.base64),c=>c.charCodeAt(0))],{type:payload.mime});}catch{return null;}
}
export function demoStore(seed){
 let state;
 function fetchState(){
  try{const saved=localStorage.getItem(KEY);return saved?JSON.parse(saved):{revision:0,document:structuredClone(seed),photos:{}};}
  catch{return {revision:0,document:structuredClone(seed),photos:{}};}
 }
 return {
  async load(){const {revision,document}=fetchState();return {revision,document};},
  async save(document,rev,uploads=new Map()){
   state=fetchState();
   if(state.revision!==rev)throw Error('Másik lapon már megváltozott a minta. Töltsd újra a próbaszerkesztőt.');
   const doc=structuredClone(document);
   for(const p of doc.people)if(uploads.has(p.id)){p.portrait='demo-'+crypto.randomUUID();state.photos[p.portrait]=uploads.get(p.id);}
   const used=new Set(doc.people.map(p=>p.portrait));
   for(const key of Object.keys(state.photos))if(!used.has(key))delete state.photos[key];
   state.revision++;state.document=doc;
   try{localStorage.setItem(KEY,JSON.stringify(state));}catch{throw Error('Nem sikerült a próbamentés. A böngésző tárhelye megtelt vagy tiltott.');}
   return {revision:state.revision,document:structuredClone(doc)};
  },
  async portrait(id){const s=fetchState();return s.photos[s.document.people.find(p=>p.id===id)?.portrait]||null;}
 };
}
export function managedStore(db){
 async function rpc(name,args){
  const {data,error}=await db.rpc(name,args);
  if(error){
   if(error.code==='40001')throw Error('A fa időközben változott. Töltsd újra, mielőtt mentenél.');
   if(error.code==='42501'||error.code==='PGRST301')throw Error('Ehhez nincs családi vagy szerkesztési jogosultság.');
   throw Error('A családfa kiszolgálója nem fogadta el a műveletet.');
  }
  return data;
 }
 return {
  async load(edit=false){return rpc('family_tree_v2_load',{p_edit:edit});},
  async save(document,revision,uploads=new Map()){
   const doc=structuredClone(document);
   // Save new records first, then associate validated, privately stored portrait bytes.
   revision=await rpc('family_tree_v2_save',{p_document:doc,p_expected_revision:revision});
   if(uploads.size){
    try{
     for(const p of doc.people)if(uploads.has(p.id)){
      const {mime,base64}=uploads.get(p.id);
      p.portrait=await rpc('family_tree_v2_put_portrait',{p_person_id:p.id,p_mime:mime,p_base64:base64});
     }
     revision=await rpc('family_tree_v2_save',{p_document:doc,p_expected_revision:revision});
    }catch{throw Error('Az adatlapok mentése megtörtént, de a portré hozzárendelése nem sikerült. Töltsd újra a mentett változatot.');}
   }
   return {revision,document:doc};
  },
  async portrait(id,edit=false){return rpc('family_tree_v2_portrait',{p_person_id:id,p_edit:edit});}
 };
}
