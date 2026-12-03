const key=row=>row.year+':'+row.meeting_no;
const folder=row=>String(row.year)+(row.meeting_no===1?'':'-'+row.meeting_no);
export const compareAlbums=(a,b)=>a.year-b.year||(a.event_date||'').localeCompare(b.event_date||'')||a.meeting_no-b.meeting_no;
const dateFormat=new Intl.DateTimeFormat('hu-HU',{dateStyle:'long',timeZone:'UTC'});
const make=(parent,tag,className,text)=>{
  const e=document.createElement(tag);if(className)e.className=className;
  if(text)e.textContent=text;parent.append(e);return e;
};
const button=(parent,className,text,label)=>{
  const e=make(parent,'button',className,text);e.type='button';
  if(label)e.setAttribute('aria-label',label);return e;
};

export async function readAlbumCover(bucket,row,read,active=()=>true,override=null) {
  const dir=folder(row);
  const image=/\.(?:png|jpe?g|gif|webp)$/i;
  const valid=path=>path?.startsWith(dir+'/')&&!path.slice(dir.length+1).includes('/')&&image.test(path);
  const tried=new Set();
  for(const path of [override,row.cover_path]){
    if(!active())return null;
    if(!valid(path)||tried.has(path))continue;
    tried.add(path);
    const cover=await read(path);if(cover)return cover;
  }
  if(!active())return null;
  const result=await bucket.list(dir,{limit:8,sortBy:{column:'created_at',order:'asc'}});
  if(!active()||result.error)return null;
  const item=result.data?.find(f=>f.id&&valid(dir+'/'+f.name)&&!tried.has(dir+'/'+f.name));
  return item?read(dir+'/'+item.name):null;
}

export function mountChooser(host, {rows,bucket,label,open}) {
  const events=[...rows].sort(compareAlbums), cards=[], cached=new Map(), urls=new Set();
  const life=new AbortController(), {signal}=life;
  host.replaceChildren();host.hidden=!events.length;
  let live=true, selected=0, sliding=false, slideTimer;
  const on=(e,type,fn,opts={})=>e.addEventListener(type,fn,{...opts,signal});
  const media=make(host,'div','mc-preview');
  const picture=make(media,'div','mc-picture');
  const big=make(picture,'img');big.hidden=true;big.decoding='async';big.draggable=false;
  const empty=make(picture,'span','mc-empty','Borítókép betöltése…');
  const details=make(media,'div','mc-info');
  const year=make(details,'span','mc-year');
  const name=make(details,'h2');
  const facts=make(details,'p','mc-facts');
  const story=make(details,'p','mc-story');
  const view=button(details,'mc-open','Album megnyitása ›');
  const line=make(host,'div','mc-controls');
  const back=button(line,'mc-arrow','‹','Korábbi albumok');
  const strip=make(line,'div','mc-strip');strip.id='meeting-strip-scroll';strip.tabIndex=0;
  strip.setAttribute('role','group');strip.setAttribute('aria-label','Időrendi albumválasztó');
  const next=button(line,'mc-arrow','›','Későbbi albumok');
  const seek=make(host,'input','mc-seek');seek.type='range';seek.min='0';seek.step='1';
  seek.setAttribute('aria-label','Görgetés az albumok között');
  for(const control of [back,next,seek])control.setAttribute('aria-controls',strip.id);

  function imageFor(row){
    const id=key(row);if(cached.has(id))return cached.get(id);
    const task=(async()=>{
      return readAlbumCover(bucket,row,async path=>{
        if(!live)return null;
        const {data,error}=await bucket.download(path);
        return live&&!error&&data?remember(data):null;
      },()=>live);
    })().catch(()=>null);
    cached.set(id,task);return task;
  }
  function remember(blob){
    const url=URL.createObjectURL(blob);urls.add(url);return url;
  }
  function select(index){
    if(!live||!events[index])return;
    if(index===selected&&cards[index]?.hasAttribute('aria-current'))return;
    cards[selected]?.removeAttribute('aria-current');selected=index;cards[index].setAttribute('aria-current','true');
    const row=events[index], title=label(row);
    year.textContent=String(row.year);name.textContent=title;
    const when=row.event_date&&new Date(row.event_date+'T00:00:00Z');
    facts.textContent=[when&&!isNaN(when)?dateFormat.format(when):'',row.location||'',row.state==='planned'?'Tervezett':row.state==='cancelled'?'Elmaradt':''].filter(Boolean).join(' · ');
    facts.hidden=!facts.textContent;
    story.textContent=row.story||'';story.hidden=!story.textContent;
    view.setAttribute('aria-label',title+' ('+row.year+') album megnyitása');
    big.hidden=true;big.removeAttribute('src');empty.hidden=false;empty.textContent='Borítókép betöltése…';
    void imageFor(row).then(url=>{
      if(!live||selected!==index)return;
      if(!url){empty.textContent='Nincs megjeleníthető borítókép';return;}
      big.src=url;big.alt=title+' borítóképe';big.hidden=false;empty.hidden=true;
    });
  }
  on(view,'click',()=>events[selected]&&open(events[selected]));
  const fills=new Map();
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting&&live){
      observer.unobserve(entry.target);fills.get(entry.target)?.();
    }
  },{root:strip,threshold:.01});
  for(const [index,row] of events.entries()){
    const b=button(strip,'mc-card','',label(row)+' ('+row.year+') album megnyitása');
    const thumb=make(b,'span','mc-thumb');const img=make(thumb,'img');
    img.alt='';img.hidden=true;img.decoding='async';img.draggable=false;
    const info=make(b,'span','mc-caption');
    make(info,'strong','',String(row.year));make(info,'span','',label(row));
    cards.push(b);
    const load=()=>void imageFor(row).then(url=>{
      if(!live||!url)return;
      img.src=url;img.hidden=false;
    });
    fills.set(b,load);observer.observe(b);
    on(b,'pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen'){load();select(index);}});
    on(b,'focus',()=>{load();select(index);});
    on(b,'click',()=>open(row));
  }
  const maxIndex=Math.max(0,cards.length-4);
  const position=index=>cards[index]?cards[index].offsetLeft-cards[0].offsetLeft:0;
  const stride=()=>cards.length>1?position(1):1;
  const leftIndex=()=>Math.min(maxIndex,Math.max(0,Math.round(strip.scrollLeft/(stride()||1))));
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function go(index,smooth){
    const target=Math.min(maxIndex,Math.max(0,index));
    strip.scrollTo({left:position(target),behavior:smooth&&!reduced.matches?'smooth':'instant'});
  }
  function sync(){
    if(!live)return;
    const reached=leftIndex();
    if(!sliding)seek.value=String(reached);
    back.disabled=strip.scrollLeft<2;
    next.disabled=strip.scrollWidth-strip.clientWidth-strip.scrollLeft<2;
    if(events[reached])seek.setAttribute('aria-valuetext',events[reached].year+' – '+events[Math.min(reached+3,events.length-1)].year);
  }
  for(const c of [back,next,seek])c.hidden=!maxIndex;
  seek.max=String(maxIndex);seek.value='0';
  on(back,'click',()=>go(leftIndex()-4,true));
  on(next,'click',()=>go(leftIndex()+4,true));
  on(seek,'input',()=>{sliding=true;go(Number(seek.value),false);});
  on(seek,'change',()=>{sliding=false;sync();});
  on(strip,'scroll',()=>{
    sync();clearTimeout(slideTimer);
    slideTimer=setTimeout(()=>{
      if(!live)return;
      const visible=strip.getBoundingClientRect(), active=cards[selected]?.getBoundingClientRect();
      if(active&&(active.right<=visible.left+1||active.left>=visible.right-1))select(leftIndex());
    },160);
  },{passive:true});
  on(strip,'keydown',e=>{
    if(e.target!==strip)return;
    const n={ArrowLeft:leftIndex()-1,ArrowRight:leftIndex()+1,Home:0,End:maxIndex}[e.key];
    if(n===undefined)return;e.preventDefault();go(n,true);
  });
  const resize=new ResizeObserver(sync);resize.observe(strip);
  if(events.length)select(0);
  sync();
  return ()=>{
    live=false;life.abort();observer.disconnect();resize.disconnect();clearTimeout(slideTimer);
    host.replaceChildren();host.hidden=true;urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();cached.clear();
  };
}
