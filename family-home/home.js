import {markup} from './markup.js';
import {frames} from './frames.js';
const svgNS='http://www.w3.org/2000/svg';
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
  #root; #auth; #epoch=0; #abort; #urls=new Map(); #slots=new Map(); #albums=new Map(); #edit=false; #loaded=false; #photoLayout=null;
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
    if(home&&auth){this.#abort=new AbortController();void this.#init(this.#epoch);}
  };
  #active(n){return n===this.#epoch;}
  async #init(n){
    const signal=this.#abort.signal;
    let sheets;
    try{
      const db=this.#auth.db;
      const rs=await Promise.all([
        db.from('family_home_slots').select('slot,year,meeting_no,photo_path,revision').abortSignal(signal),
        db.from('family_meetings').select('year,meeting_no,title,event_date').order('year',{ascending:false}).order('meeting_no').abortSignal(signal),
        db.from('family_home_editors').select('user_id').limit(1).abortSignal(signal),
        Promise.all(['home.css','patina.css'].map(f=>fetch(new URL('./'+f,import.meta.url),{signal}).then(r=>{if(!r.ok)throw Error('Stíluslap');return r.text();}))).then(t=>t.join('\n'))
      ]);
      if(!this.#active(n))return;
      const data=result(rs[0]);
      if(!data||data.length!==10||!slotIds.every(id=>data.some(r=>r.slot===id)))return;
      this.#slots=new Map(data.map(r=>[r.slot,r]));
      this.#albums=new Map(result(rs[1]).map(a=>[albumKey(a),a]));
      this.#edit=this.#auth.role==='admin'&&!!result(rs[2]).length;
      // Constructed stylesheets resolve relative assets against the page, so pin the local art URL.
      sheets=rs[3].replace(/url\('([a-z0-9.-]+)'\)/g,(_m,f)=>"url('"+new URL('./'+f,import.meta.url).href+"')");
    }catch{ return; } // Original working home remains visible when this add-on is unavailable.
    const wrap=document.createElement('div');wrap.className='approved-home';
    wrap.innerHTML=markup; // Trusted build-time HTML only. Dynamic captions use textContent.
    const style=document.createElement('style');style.textContent=sheets;this.#root.append(style,wrap);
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
    this.#find('#upload-open').onclick=()=>this.#edit||this.#auth.role==='admin'?this.#upload():location.hash='albumok';
    this.#find('#upload-open').hidden=this.#auth.role!=='admin'; // Existing upload permission stays untouched.
    this.#loaded=true;this.hidden=false;document.body.classList.add('using-approved-home');
    this.#paint();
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
    const grid=this.#find('#album-grid');grid.replaceChildren();
    const featured=slotIds.filter(id=>id.startsWith('album-')).map(id=>{
      const row=this.#slots.get(id);
      return {id,row,a:this.#albums.get(albumKey(row))};
    }).sort((left,right)=>
      (left.a?.year??Infinity)-(right.a?.year??Infinity)||
      (left.a?.meeting_no??0)-(right.a?.meeting_no??0)||
      left.id.localeCompare(right.id)
    );
    for(const {row,a} of featured){
      const b=action(grid,'',()=>a?this.#auth.showAlbum(a.year,a.meeting_no):location.hash='albumok','album');
      const cover=add(b,'span',null,'cover');
      if(this.#valid(a,row.photo_path)){
        const img=add(cover,'img',null,'cover-image');img.alt='';img.decoding='async';img.hidden=true;
        void this.#image(row.photo_path).then(url=>{if(url&&img.isConnected){img.src=url;img.hidden=false;}});
      }
      const meta=add(b,'span',null,'album-meta');icon(meta,'photo');
      const words=add(meta,'span');add(words,'span',a?label(a):'Fotóalbumok','album-title');
      add(words,'span',a?String(a.year):'Összes album','album-sub');icon(meta,'next','next');
    }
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
