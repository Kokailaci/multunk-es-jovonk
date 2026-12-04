import {previewName,writePreview} from './photo-preview.mjs';
export {previewName,writePreview};
const node=(tag,text,host)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;host?.append(x);return x};
const action=(text,host,fn)=>{const b=node('button',text,host);b.type='button';b.addEventListener('click',fn);return b};
const imageFile=f=>Boolean(f?.id&&typeof f.name==='string'&&!f.name.includes('/')&&/\.(jpe?g|png|gif|webp|avif|bmp|heic|heif|tiff?)$/i.test(f.name));
const fold=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const byName={column:'name',order:'asc'};
const folderOf=r=>String(r.year)+(Number(r.meeting_no)===1?'':'-'+r.meeting_no);
const safeCover=(path,folder)=>typeof path==='string'&&path.startsWith(folder+'/')&&!path.slice(folder.length+1).includes('/');
const show=(text,element)=>{element.textContent=text};
const assertResult=({data,error})=>{if(error)throw error;return data};
const fileName=name=>(name||'csaladi-fenykep').replace(/[\\/\u0000-\u001f]/g,'-');
function saveOriginal(href,name){
 const a=node('a',null,document.body);a.href=href;a.download=fileName(name);a.click();a.remove();
}

export function observeHeader(header=document.querySelector('header')){
 if(!header)return;
 const sync=()=>document.documentElement.style.setProperty('--family-header-offset',Math.ceil(header.getBoundingClientRect().height+12)+'px');
 sync();new ResizeObserver(sync).observe(header);
}
export function mountAlbumList(host,{rows,bucket,previewBucket,label,open,role,filter=()=>true}){
 const prior=host.querySelector('input')?.value??'',yearPrior=host.querySelector('select')?.value??'';
 const state={active:true,urls:new Set(),observer:null,generation:0};
 const meta=new Map();
 host.replaceChildren();host.classList.add('family-album-index');host.removeAttribute('aria-busy');
 const filters=node('div',null,host);filters.className='album-filters';
 const sl=node('label','Keresés címre vagy évre',filters), search=node('input',null,sl);
 search.type='search';search.placeholder='Pl. 2025';search.value=prior;
 const yl=node('label','Év szerinti szűrés',filters), year=node('select',null,yl);
 node('option','Minden év',year).value='';
 const available=rows.filter(filter);
 for(const y of [...new Set(available.map(r=>String(r.year)))].sort((a,b)=>Number(b)-Number(a)))node('option',y,year).value=y;
 if([...year.options].some(o=>o.value===yearPrior))year.value=yearPrior;
 const status=node('p','',host);status.role='status';
 const grid=node('div',null,host);grid.className='album-card-grid';
 const revoke=()=>{for(const u of state.urls)URL.revokeObjectURL(u);state.urls.clear()};
 function draw(){
  const rev=++state.generation;state.observer?.disconnect();revoke();grid.replaceChildren();
  const term=fold(search.value.trim()),selected=year.value;
  const shown=available.filter(r=>(!selected||String(r.year)===selected)&&(!term||fold([r.year,label(r),r.location,r.event_date].join(' ')).includes(term)));
  show(shown.length?shown.length+' album':'Nincs a szűrésnek megfelelő album.',status);
  const items=new Map(),queue=[];let running=0;
  const live=()=>state.active&&rev===state.generation&&host.isConnected;
  function pump(){
   while(live()&&running<4&&queue.length){running++;load(queue.shift()).finally(()=>{running--;pump()});}
  }
  async function load([r,frame,badge]){
   const folder=folderOf(r), key=folder+'|'+(r.cover_path||'');
   try{
    let data=meta.get(key);
    if(!data){
     // A full/empty label is based on the private photo listing, never event status.
     let first,count=0;
     for(let offset=0;live();offset+=100){
      const page=assertResult(await bucket.list(folder,{limit:100,offset,sortBy:byName}))||[];
      const photos=page.filter(imageFile);first||=photos[0];count+=photos.length;
      if(page.length<100)break;
     }
     if(!live())return;
     data={firstPath:first?folder+'/'+first.name:null,count};
     meta.set(key,data);
    }
    if(!live())return;
    if(!data.firstPath){show('Még nincs fénykép',badge);return;}
    show(data.count+' fénykép'+(r.state==='unknown'?' · Eseményrészletek hiányosak':''),badge);
    const candidates=[...new Set([safeCover(r.cover_path,folder)?r.cover_path:null,data.firstPath].filter(Boolean))];
    for(const path of candidates){
     const result=await (previewBucket?previewBucket.download(previewName(path)):bucket.download(path));
     if(!live())return;
     if(result.error||!result.data)continue;
     const url=URL.createObjectURL(result.data);state.urls.add(url);
     const img=node('img',null,frame);img.alt='';img.loading='lazy';img.decoding='async';img.src=url;
     img.addEventListener('error',()=>{img.remove();URL.revokeObjectURL(url);state.urls.delete(url);show(data.count+' fénykép · Borítókép nem érhető el',badge);},{once:true});
     return;
    }
    show(data.count+' fénykép · Borítókép nem érhető el',badge);
   }catch{
    if(live())show('A fényképek állapota most nem ellenőrizhető.',badge);
   }
  }
  for(const r of shown){
   const b=action('',grid,()=>open(r));b.className='album-card';
   const frame=node('span',null,b);frame.className='album-cover';const symbol=node('span','✦',frame);symbol.setAttribute('aria-hidden','true');
   node('small',String(r.year),b);node('strong',label(r),b);
   const badge=node('span','A fényképek állapotának ellenőrzése…',b);badge.className='album-state';
   items.set(b,[r,frame,badge]);
  }
  if('IntersectionObserver' in window){
   state.observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){state.observer.unobserve(entry.target);queue.push(items.get(entry.target));}}pump()},{rootMargin:'220px'});
   for(const b of items.keys())state.observer.observe(b);
  }else{queue.push(...items.values());pump();}
 }
 search.addEventListener('input',draw);year.addEventListener('change',draw);draw();
 return ()=>{state.active=false;state.generation++;state.observer?.disconnect();revoke()};
}
export function mountPhotoDialog(dialog,{load}){
 const img=dialog.querySelector('#meeting-large'), close=dialog.querySelector('#meeting-close'), prev=dialog.querySelector('#meeting-prev'), next=dialog.querySelector('#meeting-next'), save=dialog.querySelector('#meeting-download'), info=dialog.querySelector('#meeting-lightbox-status');
 let gallery=[],index=0,epoch=0,url=null,launcher,touchStart=null;
 function release(){epoch++;if(url)URL.revokeObjectURL(url);url=null;img.removeAttribute('src');if(dialog.open&&document.activeElement===save)close.focus({preventScroll:true});save.disabled=true;}
 function step(n){const k=index+n;if(k<0||k>=gallery.length)return;index=k;void showSlide();}
 async function showSlide(){
  release();const task=epoch,p=gallery[index]; if(!p)return;
  prev.disabled=index===0;next.disabled=index>=gallery.length-1;
  save.disabled=true;img.alt=p.name||'Családi fénykép';
  show((index+1)+' / '+gallery.length+' · Betöltés…',info);
  try{
   const blob=p.blob||(!p.url&&await (p.load?p.load():load(p)));
   if(task!==epoch||!dialog.open)return;
   if(!p.url&&!blob)throw Error();
   if(blob)url=URL.createObjectURL(blob);
   img.src=url||p.url;save.disabled=false;
   const updateState=()=>{
    if(task!==epoch||!dialog.open)return;
    show((index+1)+' / '+gallery.length+(p.path?' · '+(p.uploader?'Feltöltötte: '+p.uploader:'Feltöltő nem ismert'):''),info);
   };
   updateState();
   if(p.credit)void p.credit().then(updateState);
   try{await img.decode();}catch{if(task===epoch&&dialog.open)show((index+1)+' / '+gallery.length+' · Előnézet nem érhető el, az eredeti fájl letölthető.',info);}
  }catch{if(task===epoch&&dialog.open)show((index+1)+' / '+gallery.length+' · A fénykép nem tölthető be.',info);}
 }
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 dialog.addEventListener('close',()=>{release();gallery=[];launcher?.focus({preventScroll:true});launcher=null;});
 document.addEventListener('keydown',e=>{if(dialog.open&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}});
 img.addEventListener('touchstart',e=>{if(e.touches.length===1)touchStart=[e.touches[0].clientX,e.touches[0].clientY];},{passive:true});
 img.addEventListener('touchend',e=>{if(!touchStart||!e.changedTouches.length)return;const [x,y]=touchStart;touchStart=null;const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))step(dx<0?1:-1);},{passive:true});
 img.addEventListener('touchcancel',()=>{touchStart=null});
 prev.addEventListener('click',()=>step(-1));next.addEventListener('click',()=>step(1));
 save.addEventListener('click',()=>{if(!img.getAttribute('src')||save.disabled)return;
  saveOriginal(img.src,gallery[index]?.name);
 });
 return {
   open(list,at=0){if(!list?.[at])return;gallery=list;index=at;if(!dialog.open){launcher=document.activeElement;dialog.showModal();}void showSlide();},
   reset(){if(dialog.open)dialog.close();else release();}
 };
}
export function mountGallery({row,grid,status,cover,bucket,previewBucket,zoom,onCover,onDelete,attribution,active=()=>true}){
 const owner=grid.parentElement, controls=node('div',null,owner);controls.className='album-page-actions';
 const more=action('További fényképek',controls,()=>void loadBatch());more.hidden=true;
 const startedEpoch=Symbol(), urls=new Set(), files=[];
 let alive=startedEpoch,offset=0,exhausted=false,busy=false,failed=0,shown=0,coverPath=null,displayed=0;
 const live=()=>alive===startedEpoch&&active()&&grid.isConnected;
 const folder=folderOf(row);
 const setMessage=()=>{
  if(!live())return;
  if(!files.length&&exhausted&&!failed){show('Ehhez az albumhoz még nincs fénykép.',status);return;}
  if(!files.length&&!exhausted){show('Fényképek listázása…',status);return;}
  const suffix=displayed<files.length?' · További képek betölthetők':'';
  show((busy?'Fényképek betöltése: ':'Betöltve: ')+shown+' / '+files.length+suffix+(failed?' · '+failed+' kép nem érhető el.':''),status);
 };
 const makeFile=(path,name)=>({path,name,load:async()=>assertResult(await bucket.download(path))});
 const creditPages=new Map();
 function loadCredits(page){
  if(!attribution)return Promise.resolve();
  if(!creditPages.has(page)){
   const group=files.slice(page*24,page*24+24);
   const request=Promise.resolve().then(()=>attribution(group.map(f=>f.path))).then(rows=>{
    if(!live())return;
    const lookup=new Map((rows||[]).map(r=>[r.path,r.uploader_name]));
    for(const file of group){file.uploader=lookup.get(file.path)||'';file.onAttribution?.();}
   }).catch(()=>{});
   creditPages.set(page,request);
  }
  return creditPages.get(page);
 }
 const placeCover=(ref,url)=>{
  if(!live())return;
  if(coverPath===ref.path)return;
  if(coverPath&&row.cover_path!==ref.path)return;
  coverPath=ref.path;cover.replaceChildren();const b=action('',cover,()=>zoom(files,Math.max(0,files.indexOf(ref))));b.className='album-cover-action';
  const img=node('img',null,b);img.src=url;img.alt='A találkozó borítóképe';img.className='meeting-cover';cover.hidden=false;
 };
 async function append(file,slot){
  slot.replaceChildren();
  const look=action('Betöltés…',slot,()=>zoom(files,files.indexOf(file)));look.disabled=true;look.className='album-photo-open';
  const state=node('span','',slot);state.className='album-state';
  if(attribution){const by=node('small',file.uploader?'Feltöltötte: '+file.uploader:'Feltöltő nem ismert',slot);by.className='album-uploader';file.onAttribution=()=>show(file.uploader?'Feltöltötte: '+file.uploader:'Feltöltő nem ismert',by);}
  let originalAvailable=false;
  const tryLoad=async()=>{if(!live())return;retry.hidden=true;fallback.hidden=true;look.disabled=true;show('Betöltés…',look);
   originalAvailable=Boolean(previewBucket);
   try{
    const blob=previewBucket?assertResult(await previewBucket.download(previewName(file.path))):await file.load();
    if(!live())return;if(!blob)throw Error();
    originalAvailable=true;
    // Count a photo only once it decodes; all original downloads remain an explicit dialog request.
    const original=URL.createObjectURL(blob);
    const img=node('img');img.alt='Családi fénykép';img.decoding='async';img.src=original;
    let url=original;
    try{
     await img.decode();
     if(!live())return;
     if(Math.max(img.naturalWidth,img.naturalHeight)>720){
      const canvas=node('canvas'),factor=720/Math.max(img.naturalWidth,img.naturalHeight);
      canvas.width=Math.max(1,Math.round(img.naturalWidth*factor));canvas.height=Math.max(1,Math.round(img.naturalHeight*factor));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const thumb=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
      if(!live())return;
      if(thumb){url=URL.createObjectURL(thumb);img.src=url;}
     }
     urls.add(url);
    }finally{if(!urls.has(original))URL.revokeObjectURL(original);}
    if(!live())return;
    look.replaceChildren(img);look.disabled=false;
    if(file.failed){failed--;file.failed=false;}if(!file.shown){shown++;file.shown=true;}
    show('',state);placeCover(file,url);setMessage();
   }catch{if(live())markFailed();}
  };
  function markFailed(){
   if(coverPath===file.path){coverPath=null;cover.replaceChildren();cover.hidden=true;}
   if(file.shown){shown--;file.shown=false;}
   if(!file.failed){failed++;file.failed=true;}
   show(originalAvailable?'Az előnézet hiányzik. Az eredeti fájl külön letölthető.':'A fénykép nem tölthető be.',state);
   show(originalAvailable?'Előnézet nem érhető el':'Fénykép nem érhető el',look);
   fallback.hidden=!originalAvailable;retry.hidden=false;setMessage();
  }
  const retry=action('Újrapróbálás',slot,()=>void tryLoad());retry.className='album-photo-retry';retry.hidden=true;
  const fallback=action('Eredeti letöltése',slot,async()=>{
   if(!live()||!originalAvailable)return;
   fallback.disabled=true;
   try{
    const blob=await file.load();if(!live())return;if(!blob)throw Error();
    const href=URL.createObjectURL(blob);
    try{saveOriginal(href,file.name);}finally{setTimeout(()=>URL.revokeObjectURL(href),30000);}
   }catch{if(live())show('Az eredeti fájl letöltése nem sikerült. Próbáld újra.',state);}
   finally{if(live())fallback.disabled=false;}
  });
  fallback.hidden=true;
  if(onCover)action(row.cover_path===file.path?'Borítókép ✓':'Borítókép',slot,()=>onCover(file));
  if(onDelete)action('Törlés',slot,()=>onDelete(file));
  await tryLoad();
 }
 async function loadBatch(){
  if(!live()||busy)return;
  busy=true;more.disabled=true;setMessage();
  try{
   // Supabase object listing is paged; original bytes are fetched in 24-photo, four-request batches.
   while(!exhausted){
    const raw=assertResult(await bucket.list(folder,{limit:48,offset,sortBy:byName}))||[];
    if(!live())return;
    offset+=raw.length;exhausted=raw.length<48;
    for(const f of raw.filter(imageFile)){
     const photo=makeFile(folder+'/'+f.name,f.name),page=Math.floor(files.length/24);
     if(attribution)photo.credit=()=>loadCredits(page);
     files.push(photo);
    }
   }
   if(displayed===0&&safeCover(row.cover_path,folder)){
    const ref=files.find(f=>f.path===row.cover_path);
    if(ref&&files.indexOf(ref)>=24)void (previewBucket?previewBucket.download(previewName(ref.path)).then(assertResult):ref.load()).then(blob=>{
     if(!live()||!blob)return;const url=URL.createObjectURL(blob);urls.add(url);placeCover(ref,url);
    }).catch(()=>{});
   }
   const batch=files.slice(displayed,displayed+24);
   displayed+=batch.length;
   if(attribution&&batch.length)void loadCredits(Math.floor((displayed-1)/24));
   const slots=batch.map(()=>{
    const slot=node('div',null,grid);slot.className='meeting-photo';
    const pending=node('span','Betöltés…',slot);pending.className='album-photo-open';
    return slot;
   });
   setMessage();
   let index=0;
   await Promise.all(Array.from({length:Math.min(4,batch.length)},async()=>{while(index<batch.length&&live()){const i=index++;await append(batch[i],slots[i]);}}));
   if(!live())return;
   more.hidden=exhausted&&displayed>=files.length;
   more.textContent='További fényképek';
  }catch{
   if(live()){more.hidden=false;more.textContent='A betöltés újrapróbálása';show('A fényképek listája most nem tölthető be. A már megnyitott képek nem vesztek el.',status);}
   busy=false;more.disabled=false;return;
  }finally{if(live()){busy=false;more.disabled=false;}}
  if(live())setMessage();
 }
 status.role='status';grid.replaceChildren();cover.replaceChildren();cover.hidden=true;void loadBatch();
 return ()=>{alive=null;for(const url of urls)URL.revokeObjectURL(url);urls.clear();controls.remove()};
}
