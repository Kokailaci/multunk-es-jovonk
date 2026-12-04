import {compareAlbums,readAlbumCover} from '../meeting-strip/chooser.js?v=albumlista-1';
import {markup} from './markup.js';
import {frames} from './frames.js';
const svgNS='http://www.w3.org/2000/svg';
const validSignaturePng=value=>typeof value==='string'&&value.length<=28000&&/^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(value);
const creditStyle=`
 footer{position:relative}
 .home-credit{display:inline-flex;align-items:center;justify-content:center;gap:clamp(.19rem,1vw,.55rem);
   height:1.35rem;max-width:100%;color:#e1bc79;font:normal 500 clamp(.74rem,2.4vw,.97rem)/1.35 var(--title-font);
   text-align:center;white-space:nowrap;text-shadow:0 1px 2px #090f0b}
 .home-credit[hidden]{display:none}
 .home-credit .signature-ink{display:block;width:clamp(106px,36vw,151px);height:auto;flex:none;overflow:visible}
 .home-credit::before,.home-credit::after{content:"";height:1px;width:clamp(.45rem,2.8vw,2.6rem);flex:none;
   background:linear-gradient(to right,transparent,var(--gold-mid))}
 .home-credit::after{transform:scaleX(-1)}
 @media(min-width:691px){
   .home-credit{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
 }
 @media(max-width:960px){
   .home-credit{gap:.3rem}
   .home-credit .signature-ink{width:clamp(106px,36vw,126px)}
   .home-credit::before,.home-credit::after{width:.65rem}
 }
 @media(min-width:691px) and (max-width:825px){
   footer:has(.home-credit:not([hidden])){flex-wrap:wrap;row-gap:.2rem}
   .home-credit{position:static;transform:none;flex-basis:100%;order:3}
 }
 @media(max-width:690px){.home-credit{align-self:center;margin-top:.25rem}}
`;
const slotIds=[...Array.from({length:6},(_,i)=>'frame-'+(i+1)),...Array.from({length:4},(_,i)=>'album-'+(i+1))];
const imageName=/^[a-zA-Z0-9._-]+\.(jpe?g|png|webp|gif)$/i;
const imageType=/^image\/(jpeg|png|webp|gif)$/;
const folder=a=>String(a.year)+(a.meeting_no===1?'':'-'+a.meeting_no);
const albumKey=a=>a.year+':'+a.meeting_no;
const label=a=>a.title||String(a.year);
function add(p,tag,txt,cls){const t=document.createElement(tag);if(txt)t.textContent=txt;if(cls)t.className=cls;p.append(t);return t;}
function icon(p,id,cls){const s=document.createElementNS(svgNS,'svg'),u=document.createElementNS(svgNS,'use');s.setAttribute('aria-hidden','true');if(cls)s.setAttribute('class',cls);u.setAttribute('href','#i-'+id);s.append(u);p.append(s);}
const link=(p,href,text)=>{const a=add(p,'a',text);a.href=href;return a;};
function action(p,txt,click,cls){const b=add(p,'button',txt,cls);b.type='button';b.onclick=click;return b;}
function result(r){if(r.error)throw r.error;return r.data;}
class FamilyHome extends HTMLElement {
  #root; #auth; #epoch=0; #abort; #urls=new Map(); #slots=new Map(); #albums=new Map(); #edit=false; #loaded=false; #photoLayout=null; #albumObserver; #albumLayout;
  constructor(){
    super();this.#root=this.attachShadow({mode:'closed'});
  }
  connectedCallback(){
    window.addEventListener('family-home-session',this.sync);
    window.addEventListener('hashchange',this.sync);
    this.sync();
  }
  disconnectedCallback(){
    window.removeEventListener('family-home-session',this.sync);
    window.removeEventListener('hashchange',this.sync);
    this.#clear();
  }
  #find(q){return this.#root.querySelector(q);}
  #clear(){
    this.#photoLayout?.disconnect();this.#photoLayout=null;
    this.#albumObserver?.disconnect();this.#albumLayout?.disconnect();
    this.#epoch++;this.#abort?.abort();this.#abort=null;this.#loaded=false;
    this.#root.replaceChildren();this.#edit=false;this.#slots.clear();this.#albums.clear();
    for(const entry of this.#urls.values())if(entry.url)URL.revokeObjectURL(entry.url);
    this.#urls.clear();
    this.hidden=true;document.body.classList.remove('using-approved-home');
  }
  sync=()=>{
    const auth=window.familyHomeBridge, home=!location.hash||location.hash==='#kezdolap';
    if(auth===this.#auth&&home&&this.#abort)return;
    this.#clear();this.#auth=auth;
    if(home&&auth){
      window.familyHomeStart.begin('loading');
      this.#abort=new AbortController();
      const epoch=this.#epoch;
      void this.#init(epoch).catch(()=>{if(this.#active(epoch))window.familyHomeStart.fail();});
    }
  };
  #active(n){return n===this.#epoch;}
  async #init(n){
    const signal=this.#abort.signal;
    let sheets;
    // The attribution is protected data, not part of the public website source.
    const credit=Promise.resolve().then(()=>this.#auth.db.rpc('family_home_signature').abortSignal(signal))
      .then(({data,error})=>!error&&data&&typeof data.name==='string'&&typeof data.suffix==='string'&&
        (validSignaturePng(data.png)||(typeof data.ink==='string'&&data.ink.length<10000&&/^[Mhvz0-9 -]+$/.test(data.ink)))?data:null).catch(()=>null);
    const art=Promise.all(['latvany-alap.png','parchment.webp','gold-tree.webp','corner-leaves.webp',
      'scenery.webp','compass.webp','ancestry.webp','volumes.webp'].map(file=>{
      const image=new Image();image.src=new URL('./'+file,import.meta.url).href;
      return image.decode().catch(()=>{if(file==='latvany-alap.png')return false;});
    }));
    try{
      const db=this.#auth.db;
      const rs=await Promise.all([
        db.from('family_home_slots').select('slot,year,meeting_no,photo_path,revision').abortSignal(signal),
        this.#auth.listMeetingAlbums(),
        db.from('family_home_editors').select('user_id').limit(1).abortSignal(signal),
        Promise.all(['home.css','patina.css','album-strip.css'].map(f=>fetch(new URL('./'+f,import.meta.url),{signal}).then(r=>{if(!r.ok)throw Error('Stíluslap');return r.text();}))).then(t=>t.join('\n'))
      ]);
      if(!this.#active(n))return;
      const data=result(rs[0]);
      if(!data||data.length!==10||!slotIds.every(id=>data.some(r=>r.slot===id)))throw Error('Kezdőlapi beállítások');
      this.#slots=new Map(data.map(r=>[r.slot,r]));
      this.#albums=new Map(rs[1].sort(compareAlbums).map(a=>[albumKey(a),a]));
      this.#edit=this.#auth.role==='admin'&&!!result(rs[2]).length;
      // Constructed stylesheets resolve relative assets against the page, so pin the local art URL.
      sheets=rs[3].replace(/url\('([a-z0-9.-]+)'\)/g,(_m,f)=>"url('"+new URL('./'+f,import.meta.url).href+"')");
    }catch{if(this.#active(n))window.familyHomeStart.fail();return;}
    const wrap=document.createElement('div');wrap.className='approved-home';
    wrap.innerHTML=markup; // Trusted build-time HTML only. Dynamic captions use textContent.
    wrap.querySelector('.main-nav a[href="#kezdolap"]')?.setAttribute('aria-current','page');
    const style=document.createElement('style');style.textContent=sheets+'\n'+creditStyle;this.#root.append(style,wrap);
    const footer=wrap.querySelector('footer');
    const imprint=document.createElement('span');imprint.className='home-credit';imprint.hidden=true;
    footer.insertBefore(imprint,footer.lastElementChild);
    void credit.then(signature=>{
      if(!signature||!this.#active(n)||!imprint.isConnected)return;
      imprint.setAttribute('role','img');
      imprint.setAttribute('aria-label','By '+signature.name+' '+signature.suffix);
      add(imprint,'span','By').setAttribute('aria-hidden','true');
      const svg=document.createElementNS(svgNS,'svg');
      svg.setAttribute('class','signature-ink');svg.setAttribute('viewBox','0 0 267 46');svg.setAttribute('aria-hidden','true');
      if(validSignaturePng(signature.png)){
        const image=document.createElementNS(svgNS,'image');
        image.setAttribute('width','267');image.setAttribute('height','46');
        image.setAttribute('preserveAspectRatio','xMidYMid meet');
        image.setAttribute('href','data:image/png;base64,'+signature.png);svg.append(image);
      }else{
        const ink=document.createElementNS(svgNS,'path');
        ink.setAttribute('d',signature.ink);ink.setAttribute('fill','currentColor');svg.append(ink);
      }
      imprint.append(svg);
      add(imprint,'span',signature.suffix).setAttribute('aria-hidden','true');
      imprint.hidden=false;
    });
    const menu=this.#find('.family-menu'), pop=this.#find('#family-pop');
    this.#find('.skip').onclick=e=>{
      e.preventDefault();
      const content=this.#find('#tartalom');
      content.focus();content.scrollIntoView();
    };
    menu.onclick=()=>{pop.hidden=!pop.hidden;menu.setAttribute('aria-expanded',String(!pop.hidden));};
    wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){pop.hidden=true;menu.setAttribute('aria-expanded','false');menu.focus();}});
    this.#find('.bell').onclick=()=>{location.hash='kovetkezo';};
    this.#find('#home-access').hidden=this.#auth.role!=='admin';
    this.#find('#home-edit').hidden=!this.#edit;this.#find('#home-edit').onclick=()=>{menu.click();this.#editor();};
    this.#find('#home-logout').onclick=this.#auth.logout;
    const canUploadPhotos=['member','admin'].includes(this.#auth.role);
    this.#find('#upload-open').onclick=()=>canUploadPhotos&&this.#upload();
    this.#find('#upload-open').hidden=!canUploadPhotos;
    const [tree] = await art;
    if(!this.#active(n))return;
    if(tree===false){window.familyHomeStart.fail();return;}
    this.#loaded=true;this.hidden=false;document.body.classList.add('using-approved-home');
    this.#paint();
    window.familyHomeStart.stop();
  }
  #bucket(){return this.#auth.db.storage.from('family-meeting-photos');}
  async #image(path){
    if(!this.#urls.has(path)){
      const n=this.#epoch, entry={url:null};
      entry.promise=(async()=>{
        const r=await this.#bucket().download(path,{}, {cache:'no-store',signal:this.#abort.signal});
        if(!this.#active(n))return null;
        const b=result(r);
        if(!b||!imageType.test(b.type)||b.size>20000000)return null;
        return entry.url=URL.createObjectURL(b);
      })().catch(()=>null);
      this.#urls.set(path,entry);
    }
    return this.#urls.get(path).promise;
  }
  #valid(a,path){return a&&path?.startsWith(folder(a)+'/')&&imageName.test(path.split('/').pop());}
  #paint(){
    if(!this.#loaded)return;
    const tree=this.#find('.hero-tree');tree.replaceChildren();
    const map=document.createElementNS(svgNS,'svg');
    map.setAttribute('viewBox','0 0 1672 941');map.setAttribute('preserveAspectRatio','none');
    map.setAttribute('class','frame-map');map.setAttribute('aria-hidden','true');tree.append(map);
    this.#photoLayout?.disconnect();this.#photoLayout=null;
    const photoLayers=[];
    frames.forEach((pts,i)=>{
      const row=this.#slots.get('frame-'+(i+1)),album=this.#albums.get(albumKey(row));
      if(!this.#valid(album,row.photo_path))return;
      const pad=2, x=Math.min(...pts.map(p=>p[0]))-pad,y=Math.min(...pts.map(p=>p[1]))-pad;
      const w=Math.max(...pts.map(p=>p[0]))-x+pad,h=Math.max(...pts.map(p=>p[1]))-y+pad;
      const layer=document.createElementNS(svgNS,'svg'),img=document.createElementNS(svgNS,'image');
      layer.setAttribute('x',x);layer.setAttribute('y',y);
      layer.setAttribute('width',w);layer.setAttribute('height',h);
      layer.setAttribute('preserveAspectRatio','none');
      img.setAttribute('width','100%');img.setAttribute('height','100%');
      img.setAttribute('preserveAspectRatio','xMidYMid slice');
      const id='family-frame-clip-'+i,clip=document.createElementNS(svgNS,'clipPath'),poly=document.createElementNS(svgNS,'polygon');
      poly.setAttribute('points',pts.map(p=>p.join(',')).join(' '));clip.id=id;clip.append(poly);
      const group=document.createElementNS(svgNS,'g');
      group.setAttribute('clip-path','url(#'+id+')');layer.append(img);group.append(layer);map.append(clip,group);
      photoLayers.push({layer,w,h});
      void this.#image(row.photo_path).then(url=>{if(url&&img.isConnected)img.setAttribute('href',url);});
    });
    // The full artwork is stretched to align with the fixed picture-frame corners.
    // Define each photo's inner viewBox in screen proportions so the photo itself is only cropped.
    const sizePhotos=()=>{
      const {width,height}=map.getBoundingClientRect();
      if(width<=0||height<=0)return;
      const aspect=(width/1672)/(height/941);
      for(const {layer,w,h} of photoLayers)layer.setAttribute('viewBox','0 0 '+(w*aspect)+' '+h);
    };
    sizePhotos();
    if(typeof ResizeObserver==='function'&&photoLayers.length){
      this.#photoLayout=new ResizeObserver(sizePhotos);
      this.#photoLayout.observe(map);
    }
    this.#paintAlbumStrip();
  }
  #paintAlbumStrip(){
    const grid=this.#find('#album-grid'), section=this.#find('#home-featured');
    const before=grid.scrollLeft, n=this.#epoch, alive=()=>this.#active(n)&&grid.isConnected;
    this.#albumObserver?.disconnect();this.#albumLayout?.disconnect();
    for(const node of section.querySelectorAll('.home-album-control'))node.remove();
    grid.replaceChildren();
    const rows=[...this.#albums.values()];
    this.#find('#album-note').hidden=!!rows.length;
    grid.hidden=!rows.length;
    if(!rows.length)return;
    const overrides=new Map();
    for(const id of slotIds.filter(id=>id.startsWith('album-'))){
      const slot=this.#slots.get(id), k=albumKey(slot);
      if(!overrides.has(k)&&this.#valid(this.#albums.get(k),slot.photo_path))overrides.set(k,slot.photo_path);
    }
    const loads=new Map();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting&&alive()){
        observer.unobserve(entry.target);const run=loads.get(entry.target);loads.delete(entry.target);run?.();
      }
    },{root:grid,threshold:.01});this.#albumObserver=observer;
    const groups=[];
    rows.forEach((a,i)=>{
      if(i%4===0)groups.push(add(grid,'div',null,'album-page'));
      const b=action(groups.at(-1),'',()=>this.#auth.openMeetingAlbum(a.year,a.meeting_no),'album');
      const cover=add(b,'span',null,'cover');
      const img=add(cover,'img',null,'cover-image');img.alt='';img.decoding='async';img.draggable=false;img.hidden=true;
      const load=()=>void readAlbumCover(this.#bucket(),a,path=>this.#valid(a,path)?this.#image(path):null,()=>alive()&&img.isConnected,overrides.get(albumKey(a)))
        .then(url=>{if(url&&alive()&&img.isConnected){img.src=url;img.hidden=false;}}).catch(()=>{});
      loads.set(b,load);observer.observe(b);
      b.addEventListener('focus',()=>{if(loads.delete(b)){observer.unobserve(b);load();}});
      const meta=add(b,'span',null,'album-meta');icon(meta,'photo');
      const words=add(meta,'span');add(words,'span',label(a),'album-title');
      add(words,'span',String(a.year),'album-sub');icon(meta,'next','next');
    });
    grid.tabIndex=0;grid.setAttribute('role','group');grid.setAttribute('aria-label','Időrendi, görgethető albumválasztó');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const page=()=>Math.min(groups.length-1,Math.max(0,Math.round(grid.scrollLeft/(grid.clientWidth||1))));
    const go=(i,smooth=true)=>grid.scrollTo({left:groups[Math.max(0,Math.min(i,groups.length-1))].getBoundingClientRect().left-grid.getBoundingClientRect().left+grid.scrollLeft,behavior:smooth&&!reduced.matches?'smooth':'instant'});
    const back=action(section,'‹',()=>go(page()-1),'home-album-control home-album-prev');
    const next=action(section,'›',()=>go(page()+1),'home-album-control home-album-next');
    back.setAttribute('aria-label','Korábbi albumok');next.setAttribute('aria-label','Későbbi albumok');
    const seek=add(section,'input',null,'home-album-control home-album-seek');seek.type='range';seek.min='0';seek.max=String(groups.length-1);seek.step='1';
    seek.setAttribute('aria-label','Görgetés a kezdőlap albumjai között');
    for(const control of [back,next,seek]){control.hidden=groups.length<=1;control.setAttribute('aria-controls',grid.id);}
    const sync=()=>{
      if(!alive())return;
      const i=page();seek.value=String(i);
      if(rows[i*4])seek.setAttribute('aria-valuetext',rows[i*4].year+' – '+rows[Math.min(rows.length-1,i*4+3)].year);
      back.disabled=i===0;next.disabled=i===groups.length-1;
    };
    seek.oninput=()=>go(Number(seek.value),false);
    grid.onscroll=sync;
    grid.onkeydown=e=>{
      if(e.target!==grid)return;
      const i={ArrowLeft:page()-1,ArrowRight:page()+1,Home:0,End:groups.length-1}[e.key];
      if(i!==undefined){e.preventDefault();go(i);}
    };
    const resize=new ResizeObserver(sync);this.#albumLayout=resize;resize.observe(grid);
    grid.scrollLeft=before;sync();
  }
  #dialog(title){
    const dlg=this.#find('#dialog'),p=this.#find('#dialog-body');p.replaceChildren();
    this.#find('#dialog-title').textContent=title;
    if(!dlg.open)dlg.showModal();return p;
  }
  #chooseAlbum(p,selected,optional=true){
    const l=add(p,'label','Album'),s=add(l,'select');
    s.setAttribute('aria-label','Album');
    if(optional){const o=add(s,'option','Nincs kiválasztva');o.value='';}
    for(const [key,a] of this.#albums){const o=add(s,'option',label(a)+' ('+a.year+')');o.value=key;}
    if(selected&&this.#albums.has(selected))s.value=selected;
    return s;
  }
  #upload(){
    const p=this.#dialog('Fotók feltöltése');p.className='home-editor';
    add(p,'p','Válaszd ki, melyik meglévő albumhoz szeretnél fényképeket hozzáadni.');
    const sel=this.#chooseAlbum(p,null,false);
    const b=action(p,'Tovább a feltöltéshez',()=>{
      const a=this.#albums.get(sel.value);if(!a)return;
      this.#find('#dialog').close();this.#auth.showAlbum(a.year,a.meeting_no,true);
    },'text-button');b.disabled=!sel.options.length;
  }
  #editor(){
    if(!this.#edit)return;
    const p=this.#dialog('Kezdőlap képeinek szerkesztése');p.className='home-editor';
    const slotLabel=add(p,'label','Képhely'),slot=add(slotLabel,'select');
    const names=['felső bal','felső jobb','középső bal','középső jobb','alsó bal','alsó jobb'];
    for(const id of slotIds){
      const album=id.startsWith('album'),n=Number(id.split('-')[1]);
      const selectedAlbum=album&&this.#albums.get(albumKey(this.#slots.get(id)));
      const o=add(slot,'option',album?'Kiemelt album '+n+(selectedAlbum?' · '+label(selectedAlbum):''):'Fa: '+names[n-1]);o.value=id;
    }
    const panel=add(p,'div'),msg=add(p,'p');msg.setAttribute('role','status');
    let pickEpoch=0;
    const bind=()=>{
      const id=slot.value, row=this.#slots.get(id);
      ++pickEpoch;panel.replaceChildren();msg.textContent='';
      const sel=this.#chooseAlbum(panel,albumKey(row));
      let picked=sel.value?row.photo_path:null;
      const list=add(panel,'div',null,'editor-grid');
      const more=action(panel,'További fényképek',()=>void load(false),'text-button');
      const clear=action(panel,'Kép levétele',()=>{picked=null;mark();},'text-button');
      const b=action(panel,'Mentés',async()=>{
        if(!this.#edit||!this.#loaded||!p.isConnected)return;
        const a=this.#albums.get(sel.value),n=this.#epoch;
        if(!id.startsWith('album')&&!picked)sel.value='';
        const data={year:sel.value?a.year:null,meeting_no:sel.value?a.meeting_no:null,photo_path:sel.value?picked:null};
        slot.disabled=sel.disabled=clear.disabled=more.disabled=b.disabled=true;
        try{
          const next=result(await this.#auth.db.from('family_home_slots').update(data).eq('slot',id)
            .eq('revision',row.revision).select('slot,year,meeting_no,photo_path,revision').maybeSingle());
          if(!this.#active(n)||!p.isConnected)return;
          if(!next){msg.textContent='Valaki közben módosította ezt a helyet. Nyisd meg újra a kezdőlapot, és próbáld meg ismét.';return;}
          this.#slots.set(id,next);this.#paint();bind();msg.textContent='Elmentve. Az eredeti fénykép és az album változatlan.';
        }catch{if(p.isConnected)msg.textContent='A mentés nem sikerült. A kép nem változott.';}
        finally{slot.disabled=sel.disabled=clear.disabled=more.disabled=b.disabled=false;}
      },'text-button');
      let offset=0;
      function mark(){for(const item of list.children)item.setAttribute('aria-pressed',String(item.dataset.path===picked));}
      const load=async reset=>{
        const a=this.#albums.get(sel.value),q=++pickEpoch;
        if(reset){offset=0;list.replaceChildren();}
        more.hidden=true;
        if(!a)return;
        try{
          const photos=result(await this.#bucket().list(folder(a),{limit:12,offset,sortBy:{column:'created_at',order:'desc'}}));
          if(q!==pickEpoch||!list.isConnected)return;
          for(const f of photos){
            if(!f.id||!imageName.test(f.name)||!imageType.test(f.metadata?.mimetype))continue;
            const path=folder(a)+'/'+f.name,i=offset+photos.indexOf(f)+1;
            const item=action(list,'',()=>{picked=path;mark();});item.dataset.path=path;
            item.setAttribute('aria-label','Fénykép '+i);
            const img=add(item,'img');img.alt='Fénykép '+i;img.loading='lazy';
            void this.#image(path).then(url=>{if(url&&img.isConnected)img.src=url;else if(img.isConnected)item.disabled=true;});
          }
          offset+=photos.length;more.hidden=photos.length<12;mark();
        }catch{if(q===pickEpoch&&list.isConnected)msg.textContent='A galéria most nem tölthető be.';}
      };
      sel.onchange=()=>{picked=null;void load(true);};
      void load(true);
    };
    slot.onchange=bind;bind();
  }
}
customElements.define('family-home',FamilyHome);
