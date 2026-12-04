const by=id=>document.getElementById(id);
const append=(into,tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;into.append(n);return n;};
const route=()=>location.hash.slice(1);
const compare=(a,b)=>a.year-b.year||String(a.event_date||'').localeCompare(String(b.event_date||''))||a.meeting_no-b.meeting_no;
const label=r=>r.title||(r.meeting_kind==='family_day'?'Családi nap':r.meeting_kind==='small_gathering'?'Kisebb összejövetel':'Egyéb alkalom');
const dateFmt=new Intl.DateTimeFormat('hu-HU',{dateStyle:'long',timeZone:'UTC'});
let generation=0, stopGallery;
const clear=()=>{generation++;stopGallery?.();stopGallery=undefined;by('photo-browser-content')?.replaceChildren();by('timeline-content')?.replaceChildren();};
const detailButton=(into,auth,row,text)=>{const b=append(into,'button',text);b.type='button';b.onclick=()=>auth.openMeetingAlbum(row.year,row.meeting_no);return b;};
function timeline(host,rows,auth){
 if(!rows.length){append(host,'p','Még nincs esemény az idővonalon.');return;}
 let year,list;
 for(const row of rows){
  if(row.year!==year){year=row.year;append(host,'h2',String(year));list=append(host,'ol');list.className='family-timeline';}
  const item=append(list,'li');
  let when='Pontos dátum nélkül';
  if(/^\d{4}-\d{2}-\d{2}$/.test(row.event_date||'')){const dt=new Date(row.event_date+'T00:00:00Z');if(!Number.isNaN(dt.getTime()))when=dateFmt.format(dt);}
  const type=row.meeting_kind==='family_day'?'Családi nap':row.meeting_kind==='small_gathering'?'Kisebb összejövetel':'Egyéb alkalom';
  append(item,'p',when+' · '+type);
  detailButton(item,auth,row,label(row)+' megnyitása');
 }
}
function browser(host,rows,auth,token){
 if(!rows.length){append(host,'p','Még nincs böngészhető fényképalbum.');return;}
 const controls=append(host,'div');controls.className='family-photo-picker';
 const field=append(controls,'label','Album kiválasztása');
 const select=append(field,'select');
 const placeholder=append(select,'option','Válassz albumot…');placeholder.value='';
 rows.forEach((row,i)=>{const o=append(select,'option',`${row.year} · ${label(row)}`);o.value=String(i);});
 const status=append(host,'p','Válassz egy albumot a képek megtekintéséhez.');status.setAttribute('role','status');
 const holder=append(host,'div');holder.className='family-photo-results';
 let selection=0;
 select.onchange=async()=>{
  const selected=++selection;stopGallery?.();stopGallery=undefined;holder.replaceChildren();
  const row=select.value===''?null:rows[Number(select.value)];
  if(!row){status.textContent='Válassz egy albumot a képek megtekintéséhez.';return;}
  status.textContent='Fotók betöltése…';const tools=append(holder,'p');detailButton(tools,auth,row,'Az album és az esemény adatai');
  const grid=append(holder,'div');grid.className='meeting-photo-grid';
  const cover=append(holder,'div');cover.className='family-photo-no-cover';cover.setAttribute('aria-hidden','true');
  const active=()=>generation===token&&selection===selected&&route()==='fotok'&&window.familyHomeBridge===auth;
  try{const dispose=await auth.mountPhotoGallery({row,grid,status,cover,active});if(active())stopGallery=dispose;else dispose?.();}
  catch{if(active())status.textContent='A fotók most nem tölthetők be. Válassz újra albumot.';}
 };
}
async function sync(){
 clear();const token=generation,current=route(),auth=window.familyHomeBridge;
 if(!auth||!['fotok','idovonal'].includes(current))return;
 const host=by(current==='fotok'?'photo-browser-content':'timeline-content');if(!host)return;
 host.textContent='Betöltés…';
 try{const rows=await auth.listMeetingAlbums();if(token!==generation||window.familyHomeBridge!==auth)return;
  host.replaceChildren();const sorted=[...rows].sort(compare);
  if(current==='idovonal')timeline(host,sorted,auth);else browser(host,sorted.slice().reverse(),auth,token);
 }catch{if(generation===token)host.textContent='A nézet most nem tölthető be.';}
}
window.addEventListener('hashchange',sync);window.addEventListener('family-home-session',sync);
window.addEventListener('pagehide',clear);window.addEventListener('pageshow',sync);void sync();
