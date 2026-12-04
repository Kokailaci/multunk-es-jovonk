'use strict';
const q=s=>document.querySelector(s), ns='http://www.w3.org/2000/svg';
function el(tag,props={},...kids){const x=document.createElement(tag);for(const [k,v] of Object.entries(props))x.setAttribute(k,v);x.append(...kids);return x}
const svg=(tag,attrs)=>{const x=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
const clean=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu').trim();
const kid=(r,k)=>r?.nodes.find(e=>e.tag===k), many=(r,k)=>r?.nodes.filter(e=>e.tag===k)||[];
const monthKeys='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const monthNames='január február március április május június július augusztus szeptember október november december'.split(' ');
const cityName=s=>{const v=s.trim().replace(/\s+/gu,' ');return v.length<=75&&/^[\p{L}][\p{L}\p{M} .’'–-]*$/u.test(v)&&!/(?:^|\s)(utca|út|házszám|kórház|lakás|emelet)(?:$|\s)/iu.test(v)?v:''};
function civilDate(raw){
 const m=/^(?:(\d{1,2}) )?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) (\d{1,4})$/.exec(raw);
 if(!m)return /^\d{1,4}$/.test(raw)&&+raw>0?{year:+raw,label:raw}:null;
 const year=+m[3], month=monthKeys.indexOf(m[2])+1, day=m[1]?+m[1]:null;
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const max=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
 if(!year||(day!==null&&(day<1||day>max)))return null;
 return {year,month,day,label:year+'. '+monthNames[month-1]+(day===null?'':' '+day+'.')};
}
function fullYears(a,b){
 if(!a?.day||!b?.day)return null;
 if(a.year===b.year&&(b.month<a.month||(b.month===a.month&&b.day<a.day)))return null;
 const n=b.year-a.year-Number(b.month<a.month||(b.month===a.month&&b.day<a.day));
 return n>=0?n:null;
}
function eventDate(e){
 const d=kid(e,'DATE');
 if(!d||kid(e,'RESN')||kid(d,'RESN')||!d.v)return {year:'',date:'',exact:null};
 const raw=d.v.toUpperCase().replace(/^@#DGREGORIAN@ +|^GREGORIAN +/,'');
 const a=civilDate(raw);
 if(a)return {year:String(a.year),date:a.label,exact:a};
 const span=/^(BET (.+) AND (.+)|FROM (.+) TO (.+))$/.exec(raw);
 if(span){
  const first=civilDate(span[2]||span[4]),last=civilDate(span[3]||span[5]);
  if(first&&last&&first.year<=last.year)return {year:first.year+'–'+last.year,date:first.label+' és '+last.label+' között',exact:null};
 }
 const q=/^(ABT|CAL|EST|BEF|AFT|FROM|TO) (.+)$/.exec(raw);
 if(q){
  const point=civilDate(q[2]);
  if(point){const marker={ABT:'kb. ',CAL:'számított: ',EST:'becsült: ',BEF:'< ',AFT:'> ',FROM:'',TO:''}[q[1]],tail={FROM:'-tól',TO:'-ig'}[q[1]]||'';
   return {year:marker+point.year+tail,date:marker+point.label+tail,exact:null};}
 }
 // Preserve a date in an historical calendar or free text verbatim, but do not derive an age.
 const historical=/^(@#D(?:JULIAN|HEBREW|FRENCH R)@|JULIAN|HEBREW|FRENCH_R) (.+)$/i.exec(d.v);
 const h=historical?.[2].match(/(?:^|\s)(\d{1,4})(?=$|\s)/g)?.at(-1)?.trim();
 return {year:h?h+'*':'',date:d.v,exact:null};
}
function yearAge(b,d,hasDeath,now=new Date()){
 const end=hasDeath?d.exact:{year:now.getFullYear(),month:now.getMonth()+1,day:now.getDate()};
 return fullYears(b.exact,end);
}
function birthday(raw,now=new Date()){
 const a=civilDate(raw), age=yearAge({exact:a},null,false,now);
 return {date:a?.label||'',age:age===null?'':age+' éves'};
}
const tidy=s=>s.replace(/\s+/gu,' ').trim();
function hungarianName(n){
 const raw=tidy(n?.v||''), split=/^(.*?)\/([^/]+)\/(.*)$/u.exec(raw);
 const family=tidy(kid(n,'SURN')?.v||split?.[2]||'').replace(/,\s*/g,' ');
 const prefix=tidy(kid(n,'SPFX')?.v||'').replace(/,\s*/g,' ');
 const title=tidy(kid(n,'NPFX')?.v||'');
 let given=tidy(kid(n,'GIVN')?.v||split?.[1]||'').replace(/,\s*/g,' ');
 if(!given&&!split&&family&&raw){
  const surname=tidy([prefix,family].join(' '));
  const body=title&&raw.startsWith(title+' ')?raw.slice(title.length+1):raw;
  const matches=[...new Set([surname,family])];
  for(const f of matches){
   if(body===f)break;
   if(body.startsWith(f+' ')){given=body.slice(f.length+1);break;}
   if(body.endsWith(' '+f)){given=body.slice(0,-f.length-1);break;}
  }
  if(!given&&!matches.includes(body))return raw.slice(0,200);
 }
 if(title&&given.startsWith(title+' '))given=given.slice(title.length+1);
 const suffix=tidy(kid(n,'NSFX')?.v||split?.[3]||'').replace(/,\s*/g,' ');
 const surname=prefix&&!clean(family).startsWith(clean(prefix)+' ')?tidy(prefix+' '+family):family;
 return (family?tidy([title,surname,given,suffix].join(' ')):tidy(raw.replace(/\//g,' '))||tidy([title,given,suffix].join(' '))).slice(0,200)||'Név nélkül';
}
const primaryPicture=r=>['_PRIM','_PRIMARY','_MAIN'].some(tag=>/^(Y|YES|1|TRUE)$/i.test(kid(r,tag)?.v||''));
const bornIn=(place,defaultForm='')=>{
 if(!place||kid(place,'RESN'))return '';
 const form=kid(place,'FORM')?.v||defaultForm;
 const n=form.split(',').findIndex(v=>/^(city|town|village|municipality|locality|település|város|község|falu)$/iu.test(v.trim()));
 return n<0?'':cityName(place.v.split(',')[n]||'');
};
function setConsent(p,allow,city){
 if(!p?.profile)return false;
 const yes=allow===true;
 p.name=yes?p.profile.name:'Név nem jelenik meg';
 p.restricted=!yes;
 p.consented=yes;
 p.city=yes?cityName(city||''):'';
 p.refs=yes?p.profile.refs:[];
 if(p.profile.birth)p.born=yes?p.profile.birth.year:'';
 return true;
}
function parseGed(input){
  const roots=[], stack=[], ids=new Map();
  for(const [i,row] of input.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).entries()){
    if(!row.trim())continue;
    const m=/^(\d{1,2})\s+(?:(@[^@\s]+@)\s+)?([_A-Za-z0-9]+)(?:\s+(.*))?$/.exec(row);
    if(!m)throw Error('Nem olvasható GEDCOM-sor: '+(i+1)+'.');
    const n=+m[1], record={id:m[2],tag:m[3].toUpperCase(),v:(m[4]||'').trim(),nodes:[]};
    if(n===0){roots.push(record);if(record.id){if(ids.has(record.id))throw Error('Ismétlődő GEDCOM-azonosító.');ids.set(record.id,record)}}
    else {if(!stack[n-1]||stack.length<n)throw Error('Hibás GEDCOM-tagolás a(z) '+(i+1)+'. sorban.');stack[n-1].nodes.push(record)}
    stack[n]=record;stack.length=n+1;
  }
  if(roots[0]?.tag!=='HEAD'||roots.at(-1)?.tag!=='TRLR')throw Error('Nem teljes GEDCOM-fájl. Az eredeti előnézet változatlan.');
  const charset=kid(roots[0],'CHAR')?.v.toUpperCase();
  if(charset && charset!=='UTF-8' && charset!=='ASCII')throw Error('Kérlek, UTF-8 beállítással exportálj az Agelong Tree-ből.');
  const people=new Map(), families=[], missing=new Set();
  const placeForm=kid(kid(roots[0],'PLAC'),'FORM')?.v||'';
  for(const p of roots.filter(x=>x.tag==='INDI'&&x.id)){
    const death=kid(p,'DEAT'), hasDeath=death && (death.v==='Y'||kid(death,'DATE')?.v);
    const hardRestricted=!!kid(p,'RESN') || !!kid(death,'RESN') || !!kid(kid(p,'NAME'),'RESN');
    const restricted=!hasDeath || hardRestricted;
    const refs=[];
    if(!hardRestricted) for(const node of many(p,'OBJE')){
      const ob=ids.get(node.v)??node;
      if(ob.tag==='OBJE'&&!kid(ob,'RESN')&&!kid(node,'RESN')) for(const file of many(ob,'FILE'))
       if(file.v&&!kid(file,'RESN'))refs.push({path:file.v,main:primaryPicture(node)||primaryPicture(ob)||primaryPicture(file)});
    }
    const name=hungarianName(kid(p,'NAME'));
    const b=kid(p,'BIRT'), birth=eventDate(b), died=eventDate(death);
    const age=yearAge(birth,died,!!hasDeath);
    const city=kid(b,'RESN')?'':bornIn(kid(b,'PLAC'),placeForm);
    const safePhotos=[...new Set(refs.sort((a,b)=>Number(b.main)-Number(a.main)).map(r=>r.path))].slice(0,16);
    const profile=!hardRestricted&&!hasDeath?{name,refs:safePhotos,city,birth,date:birth.date,age:age===null?'':age+' éves',years:age}:null;
    const person={id:p.id,name:restricted?'Név nem jelenik meg':name,restricted,born:restricted?'':birth.year,died:restricted?'':died.year,refs:restricted?[]:safePhotos,profile,
     vital:restricted?null:{birth,death:died,age,city,hasDeath:!!hasDeath}};
    if(profile)setConsent(person,true,profile.city);
    people.set(p.id,person);
  }
  if(!people.size||people.size>3000)throw Error('Az előnézet 1–3000 GEDCOM-személyt tud megjeleníteni.');
  const resolve=id=>{if(people.has(id))return true;if(id&&id!=='@VOID@')missing.add(id);return false};
  for(const f of roots.filter(r=>r.tag==='FAM')){
    const adults=[...new Set([...many(f,'HUSB'),...many(f,'WIFE'),...many(f,'_PARTNER')].map(x=>x.v).filter(resolve))];
    const children=[...new Set(many(f,'CHIL').map(x=>x.v).filter(resolve))];
    if(!kid(f,'RESN'))families.push({adults,children,sourceId:f.id||null});
  }
  const checked=auditFamilyLinks(ids,families,people);
  return {people,families,missing:missing.size,checked};
}
function auditFamilyLinks(records,families,people){
 // FAM is the source of the drawing; compare independent INDI links without rewriting either.
 const by=new Map(families.filter(f=>f.sourceId).map(f=>[f.sourceId,{FAMC:new Set(f.children),FAMS:new Set(f.adults)}]));
 const links=new Map(), problem=new Set();
 const key=(id,tag,f)=>JSON.stringify([id,tag,f]);
 let matched=0;
 for(const id of people.keys())for(const tag of ['FAMC','FAMS']){
  const refs=new Set(many(records.get(id),tag).map(n=>n.v).filter(v=>v&&v!=='@VOID@'));
  links.set(key(id,tag,''),refs);
  for(const f of refs){
   const rec=records.get(f);
   if(rec?.tag==='FAM'&&kid(rec,'RESN'))continue;
   if(by.get(f)?.[tag].has(id))matched++;else problem.add(key(id,tag,f));
  }
 }
 for(const [fam,roles] of by)for(const tag of ['FAMC','FAMS'])for(const id of roles[tag]){
  const refs=links.get(key(id,tag,''));
  if(refs?.size&&!refs.has(fam))problem.add(key(id,tag,fam));
 }
 return {families:families.length,matched,issues:problem.size};
}
function edges(families){
  const parent=new Map(),partner=new Map(),child=new Map(), p=[],s=[];
  function set(m,a,b){if(!m.has(a))m.set(a,new Set());const v=m.get(a);if(v.has(b))return false;v.add(b);return true;}
  for(const fam of families){
    for(const a of fam.adults)for(const b of fam.children)if(set(parent,b,a)){set(child,a,b);p.push([a,b])}
    for(let i=0;i<fam.adults.length;i++)for(let j=i+1;j<fam.adults.length;j++){
      const a=fam.adults[i],b=fam.adults[j];if(set(partner,a,b)){set(partner,b,a);s.push([a,b])}
    }
  }
  return {parent,partner,child,p,s}
}
const BOX_W=156, BOX_H=114, PERSON_GAP=26, ROW_H=203, TOP=42, GUTTER=55;
function projectTree(data,root,mode){
 if(mode==='full'||!data.people.has(root))return data;
 const all=edges(data.families), primary=new Set([root]), queue=[root], relation=mode==='ancestors'?all.parent:all.child;
 for(let i=0;i<queue.length;i++)for(const id of relation.get(queue[i])||[])if(!primary.has(id)){primary.add(id);queue.push(id);}
 const visible=new Set(primary);
 if(mode==='descendants')for(const [a,b] of all.s){if(primary.has(a))visible.add(b);if(primary.has(b))visible.add(a);}
 return {people:new Map([...data.people].filter(([id])=>visible.has(id))),
  families:data.families.map(f=>({sourceId:f.sourceId,adults:f.adults.filter(id=>visible.has(id)),children:f.children.filter(id=>primary.has(id))}))
   .filter(f=>f.adults.some(id=>primary.has(id))||f.children.length)};
}
function orderDAG(nodes,out){
 const incoming=new Map(nodes.map(id=>[id,0])), ranks=new Map(nodes.map(id=>[id,0])), queue=[];
 for(const a of nodes)for(const b of out.get(a)||[])incoming.set(b,incoming.get(b)+1);
 for(const id of nodes)if(!incoming.get(id))queue.push(id);
 for(let i=0;i<queue.length;i++)for(const b of out.get(queue[i])||[]){
  ranks.set(b,Math.max(ranks.get(b),ranks.get(queue[i])+1));incoming.set(b,incoming.get(b)-1);if(!incoming.get(b))queue.push(b);
 }
 return queue.length===incoming.size?ranks:null;
}
function relationGuide(groups,ugraph,from,into,by){
 const rows=[];
 for(const g of groups.values())(rows[g.r]??=[]).push(g);
 const originGap=(a,b)=>a.origin.size&&b.origin.size?([...a.origin].some(f=>b.origin.has(f))?28:61):43;
 const size=Math.max(...rows.map(row=>row.reduce((n,g)=>n+g.width,0)+Math.max(0,row.length-1)*61));
 const centers=new Map(), sx=id=>centers.get(by.get(id))+groups.get(by.get(id)).local.get(id);
 const mean=v=>v.reduce((a,b)=>a+b)/v.length;
 function seed(row){
  const occupied=row.reduce((n,g,i)=>n+g.width+(i?originGap(row[i-1],g):0),0);
  let edge=(size-occupied)/2;
  for(const [i,g] of row.entries()){
   if(i)edge+=originGap(row[i-1],g);
   centers.set(g.unitId,edge+g.width/2);edge+=g.width;
  }
 }
 function tune(row,down){
  const desired=new Map(row.map(g=>{
   const goals=[];
   for(const id of g.ids)for(const f of (down?into:from).get(id)||[]){
    const xs=(down?f.adults:f.children).map(sx).filter(Number.isFinite);
    if(xs.length)goals.push(mean(xs)-g.local.get(id));
   }
   const other=[...((down?ugraph.parents:ugraph.children).get(g.unitId)||[])].map(id=>centers.get(id));
   return [g.unitId,goals.length?mean(goals):other.length?mean(other):centers.get(g.unitId)];
  }));
  row.sort((a,b)=>desired.get(a.unitId)-desired.get(b.unitId)||a.order-b.order);
  const blocks=[],ofs=[];let edge=0;
  for(const [i,g] of row.entries()){
   if(i)edge+=originGap(row[i-1],g);ofs.push(edge);edge+=g.width;
   blocks.push({a:i,b:i,sum:desired.get(g.unitId)-g.width/2-ofs[i],n:1});
   while(blocks.length>1){
    const b=blocks.at(-1),a=blocks.at(-2);
    if(a.sum/a.n<=b.sum/b.n)break;
    blocks.pop();a.sum+=b.sum;a.n+=b.n;a.b=b.b;
   }
  }
  for(const b of blocks){const at=Math.max(0,Math.min(size-edge,b.sum/b.n));for(let i=b.a;i<=b.b;i++)centers.set(row[i].unitId,at+ofs[i]+row[i].width/2);}
 }
 for(const row of rows){row.sort((a,b)=>a.order-b.order);seed(row);}
 for(let k=0;k<4;k++){
  for(let i=1;i<rows.length;i++)tune(rows[i],true);
  for(let i=rows.length-2;i>=0;i--)tune(rows[i],false);
 }
 for(let i=1;i<rows.length;i++)tune(rows[i],true);
 return centers;
}
// Compare complete proposals using their actual routes, not just card centers.
// An unusable route cannot win on compactness alone.
function placementCost(g){
 const routes=connectorPaths(g), rebuilt=prepareCrossings(routes);
 const segs=routeSegments(routes), ranks=['h','v'];
 let clashes=0, repeated=0, contacts=0, length=0, longest=0;
 for(const axis of ranks){
  const list=segs[axis].sort((a,b)=>a.offset-b.offset);
  for(const [i,a] of list.entries()){
   const len=a.max-a.min;length+=len;
   if(axis==='h')longest=Math.max(longest,len);
   for(let j=i+1;j<list.length&&list[j].offset-a.offset<7.97;j++){
    const b=list[j];
    const common=Math.min(a.max,b.max)-Math.max(a.min,b.min);
    if(a.family!==b.family&&common>3)clashes++;
    if(a.family===b.family&&common>.02&&Math.abs(a.offset-b.offset)<.003)repeated++;
   }
  }
 }
 const matching=(a,x)=>rebuilt[a.i].some(s=>s.op===a.op&&s.offset===a.offset&&s.min===a.min&&s.max===a.max&&s.gaps.some(k=>Math.abs(k.at-x)<.003));
 const cuts=crossings(segs,(a,b)=>{if(!matching(a,b.offset)&&!matching(b,a.offset))contacts++;});
 const center=id=>g.positions.get(id).x+BOX_W/2;
 let familyTotal=0, worst=0, excess=0;
 for(const f of familyUnits(g.families)){
  const adult=f.adults.map(center), anchor=adult.reduce((s,n)=>s+n,0)/adult.length;
  const span=Math.max(...adult)-Math.min(...adult);
  familyTotal+=span;worst=Math.max(worst,span);
  for(const id of f.children){
   const dist=Math.abs(center(id)-anchor);
   worst=Math.max(worst,dist);familyTotal+=dist;excess+=Math.max(0,dist-370)**2/850;
  }
 }
 return {clashes,repeated,contacts,length,worst,cuts,score:clashes*1e7+contacts*1e7+length+.86*g.W+1.6*longest+.95*familyTotal+4*worst+1.9*excess+cuts*320};
}
// Horizontal-only refinement: cards keep their topological generation and partners keep their block.
// Fit each row into disjoint intervals, guided by relatives above, below, and alongside it.
function compactPlacement(base,seeds,groups,by,families,rel,drawing){
 const active=groups.size;
 if(active<3)return base;
 const pull=new Map([...groups.values()].map(g=>[g,[]]));
 const sameFamily=(a,b)=>[...a.origin].some(f=>b.origin.has(f));
 const pullTo=(id,ids,w)=>{
  const group=groups.get(by.get(id)), members=ids.filter(i=>by.get(i)!==group.unitId);
  if(!members.length)return;
  pull.get(group).push({local:group.local.get(id),refs:members.map(i=>{
   const g=groups.get(by.get(i));return [g,g.local.get(i)];
  }),w});
 };
 for(const f of families){
  for(const child of f.children)pullTo(child,f.adults,2.4);
  for(const adult of f.adults)pullTo(adult,f.children,Math.min(3.2,1.3*Math.sqrt(f.children.length)));
  for(const child of f.children)pullTo(child,f.children,0.42);
 }
 for(const [a,b] of rel.s){pullTo(a,[b],3.7);pullTo(b,[a],3.7);}
 let best=base;
 const baseline=placementCost(base);let bestCost=baseline.score;
 const distinct=[...new Set([base,...seeds])];
 for(const [seedIndex,seed] of distinct.entries()){
 const order=Array.from(seed.rows,ids=>[...new Set(ids.map(id=>groups.get(by.get(id))))]);
 const start=new Map([...groups.values()].map(g=>[g,(seed.positions.get(g.ids[0]).x+g.width/2)]));
 const mid=(Math.min(...start.values())+Math.max(...start.values()))/2;
 for(const variant of (active>260?(seedIndex?[1]:[0,2]):[0,1,2,3,4,5,6,7,8,9,10,11])){
  const rows=order.map(row=>[...row]);
  for(const [g,x] of start)g.at=x-mid;
  const rowGap=(a,b)=>sameFamily(a,b)?26:variant>=8?36+(variant%3)*8:variant===2||variant===4||variant===6?43:53;
  function fit(row,iteration){
   const wish=new Map();
   for(const g of row){
    const refs=pull.get(g);
    let count=0, sum=0;
    for(const f of refs){
     const n=f.refs.reduce((x,[peer,local])=>x+peer.at+local,0)/f.refs.length-f.local;
     const strength=f.w*(variant>3?1+Math.min(3,Math.abs(n-g.at)/(variant>=8?160+(variant%4)*120:variant>5?260:560)):1);
     count+=strength;sum+=strength*n;
    }
    const inertia=variant===0?.34:.53;
    const w=variant===0?.037:.055;
    wish.set(g,{n:(sum+inertia*g.at+w*(start.get(g)-mid))/(count+inertia+w+.058),w:count+inertia+w+.058});
   }
   if(variant>0&&iteration<(variant>=4?16:9)){
    // Try nearby row orders, giving stronger preference to preserving branch order in variant 1.
    const blend=variant===1?.36:variant===2||variant===4?.71:variant===6?.54:variant>=8?.59+(variant%4)*.11:.88;
    const desired=g=>blend*wish.get(g).n+(1-blend)*g.at;
    row.sort((a,b)=>desired(a)-desired(b)||a.order-b.order);
   }
   const blocks=[],ofs=[];let edge=0;
   for(const [i,g] of row.entries()){
    if(i)edge+=rowGap(row[i-1],g);
    ofs.push(edge+g.width/2);
    const {n,w}=wish.get(g);blocks.push({l:i,r:i,sum:(n-ofs[i])*w,w});edge+=g.width;
    while(blocks.length>1){
     const b=blocks.at(-1),a=blocks.at(-2);
     if(a.sum/a.w<=b.sum/b.w)break;
     blocks.pop();a.sum+=b.sum;a.w+=b.w;a.r=b.r;
    }
   }
   for(const b of blocks)for(let i=b.l;i<=b.r;i++)row[i].at=b.sum/b.w+ofs[i];
  }
  for(let i=0;i<24;i++){
   for(const row of (i%2?[...rows].reverse():rows))fit(row,i);
   if(i===2||i===3||i===5||i===8||i===12||i===15||i===19||i===23){
    const candidate=drawing(rows), cost=placementCost(candidate);
    if(cost.score<bestCost&&cost.length<=baseline.length+.01&&candidate.W<=base.W+.01&&cost.worst<=baseline.worst+50&&cost.cuts<=baseline.cuts+1&&cost.clashes<=baseline.clashes&&cost.repeated<=baseline.repeated&&cost.contacts<=baseline.contacts){best=candidate;bestCost=cost.score;}
   }
  }
 }
 }
 return best;
}

const placementCache=new WeakMap();
function layout(data,root,pattern=0){
 if(pattern)return computePlacement(data,root,pattern);
 const key=JSON.stringify([[...data.people.keys()],data.families.map(f=>[f.sourceId,f.adults,f.children])]);
 const prior=placementCache.get(data);
 if(prior?.key===key)return prior.geometry;
 const geometry=computePlacement(data,root,0);
 placementCache.set(data,{key,geometry});
 return geometry;
}
function computePlacement(data,root,pattern){
 const rel=edges(data.families), sourceIds=[...data.people.keys()];
 if(!orderDAG(sourceIds,rel.child))throw Error('A kapcsolatok kört alkotnak: valaki saját felmenője lenne.');
 const by=new Map(sourceIds.map(id=>[id,id])), units=new Map(sourceIds.map(id=>[id,[id]]));
 function unitGraph(){
  const children=new Map([...units.keys()].map(id=>[id,new Set()])), parents=new Map([...units.keys()].map(id=>[id,new Set()]));
  for(const [a,b] of rel.p){const ga=by.get(a),gb=by.get(b);children.get(ga).add(gb);parents.get(gb).add(ga);}
  return {children,parents};
 }
 for(const [a,b] of rel.s){
  const ua=by.get(a), ub=by.get(b);if(ua===ub||units.get(ua).length+units.get(ub).length>12)continue;
  const left=units.get(ua),right=units.get(ub);
  // Join genuine partners at the nearest vacant side of the common person's card.
  // The common case of two marriages becomes spouse / person / spouse.
  let group;
  if(right.length===1){
   const i=left.indexOf(a), before=i===left.length-1&&i>0?false:(i===0?true:!rel.partner.get(a)?.has(left[i-1]));
   if(left.length===1)group=[a,b];
   else if(i===0&&rel.partner.get(a)?.has(left[1]))group=[b,...left];
   else group=[...left.slice(0,i+(before?0:1)),b,...left.slice(i+(before?0:1))];
  }else if(left.length===1){
   const j=right.indexOf(b);group=j===0?[a,...right]:[...right.slice(0,j+1),a,...right.slice(j+1)];
  }else{
   const l=left[0]===a?[...left].reverse():left, r=right.at(-1)===b?[...right].reverse():right;group=[...l,...r];
  }
  units.set(ua,group);units.delete(ub);
  for(const i of right)by.set(i,ua);
  if(!orderDAG([...units.keys()],unitGraph().children)){units.set(ua,left);units.set(ub,right);for(const i of right)by.set(i,ub);}
 }
 const ugraph=unitGraph(), ranks=orderDAG([...units.keys()],ugraph.children);
 const groups=new Map(), ix=new Map(sourceIds.map((id,i)=>[id,i]));
 const families=familyUnits(data.families), from=new Map(), into=new Map();
 function add(m,id,f){if(!m.has(id))m.set(id,[]);m.get(id).push(f);}
 for(const f of families){
  for(const id of f.adults)add(from,id,f);
  for(const id of f.children)add(into,id,f);
 }
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
 for(const [unitId,ids] of units){
  const origin=new Set(ids.flatMap(id=>(into.get(id)||[]).map(f=>f.key)));
  const width=ids.length*(BOX_W+PERSON_GAP)-PERSON_GAP, r=ranks.get(unitId);
  const local=new Map(ids.map((id,i)=>[id,BOX_W/2+i*(BOX_W+PERSON_GAP)-width/2]));
  groups.set(unitId,{unitId,ids,r,width,local,origin,order:Math.min(...ids.map(i=>ix.get(i))),children:[],at:0});
 }
 const hint=pattern?relationGuide(groups,ugraph,from,into,by):null;
 const sameFamily=(a,b)=>[...a.origin].some(f=>b.origin.has(f));
 const roots=[];
 for(const g of groups.values()){
  const parents=new Map();
  for(const id of g.ids)for(const f of into.get(id)||[]){
   const localChild=g.local.get(id);
   for(const a of f.adults){
    const parent=groups.get(by.get(a));if(parent.r>=g.r)continue;
    const k=JSON.stringify([parent.unitId,f.key]), v=parents.get(k)||{parent,f,adults:new Set(),children:new Map()};
    v.adults.add(a);v.children.set(id,localChild);parents.set(k,v);
   }
  }
  // One geometric anchor per group, but all real relationships still render.
  const choice=[...parents.values()].sort((a,b)=>b.adults.size-a.adults.size||
   b.parent.r-a.parent.r||b.children.size-a.children.size||
   (hint?Math.abs(hint.get(g.unitId)-hint.get(a.parent.unitId))-Math.abs(hint.get(g.unitId)-hint.get(b.parent.unitId)):0)||a.parent.order-b.parent.order)[0];
  if(choice){
   g.anchor=choice.f.key;
   g.anchorX=mean([...choice.adults].map(id=>choice.parent.local.get(id)));
   g.target=g.anchorX-mean([...choice.children.values()]);
   g.familyOrder=Math.min(...[...choice.children.keys()].map(id=>choice.f.children.indexOf(id)));
   choice.parent.children.push(g);
  }else roots.push(g);
 }
 function merge(a,b,dx){
  for(const [r,[l,h]] of b){
   const u=a.get(r);if(u){u[0]=Math.min(u[0],l+dx);u[1]=Math.max(u[1],h+dx);}else a.set(r,[l+dx,h+dx]);
  }
 }
 function clearance(a,b,gap,at){
  // Pack whole branch contours; unoccupied levels are not padded or stretched.
  let x=at;
  for(const [r,[l]] of b)if(a.has(r))x=Math.max(x,a.get(r)[1]+gap-l);
  return x;
 }
 const contours=new Map(), sorted=[...groups.values()].sort((a,b)=>b.r-a.r||a.order-b.order);
 for(const g of sorted){
  const children=new Map();
  const anchors=new Map();
  for(const child of g.children){if(!anchors.has(child.anchor))anchors.set(child.anchor,child.anchorX);}
  g.children.sort((a,b)=>{
   // Keep the entire sibling group together, even when one child has its own wider couple.
   const target=k=>anchors.get(k);
   return (a.anchor===b.anchor?(hint?hint.get(a.unitId)-hint.get(b.unitId):a.familyOrder-b.familyOrder):target(a.anchor)-target(b.anchor)||a.anchor.localeCompare(b.anchor))||a.order-b.order;
  });
  let prior=null;
  for(const child of g.children){
   const profile=contours.get(child.unitId);
   child.at=clearance(children,profile,prior?.anchor===child.anchor?28:82,child.target);
   merge(children,profile,child.at);contours.delete(child.unitId);prior=child;
  }
  const drift=g.children.length?mean(g.children.map(c=>c.at-c.target)):0;
  for(const child of g.children)child.at-=drift;
  const profile=new Map([[g.r,[-g.width/2,g.width/2]]]);
  merge(profile,children,-drift);contours.set(g.unitId,profile);
 }
 function rootOrder(g){
  // Place roots near the earliest family they connect into, including cross-branch marriages.
  return Math.min(g.order,...g.ids.flatMap(id=>(from.get(id)||[]).flatMap(f=>f.adults.map(a=>ix.get(a)))));
 }
 roots.sort((a,b)=>(hint?hint.get(a.unitId)-hint.get(b.unitId):rootOrder(a)-rootOrder(b))||a.order-b.order);
 const all=new Map();
 for(const g of roots){
  const shape=contours.get(g.unitId);
  g.at=clearance(all,shape,92,0);merge(all,shape,g.at);
 }
 const rowsByUnit=[];
 for(const stack=[...roots];stack.length;){
  const g=stack.pop();(rowsByUnit[g.r]??=[]).push(g);
  for(const c of g.children){c.at+=g.at;stack.push(c);}
 }
 if(pattern===2)for(const g of groups.values()){
  // For interconnected branches, use relational order rather than the order of large footprints.
  // Single-column groups still have no obligation to fill their generation.
  g.at=hint.get(g.unitId);
 }
 for(const row of rowsByUnit)row.sort((a,b)=>a.at-b.at||a.order-b.order);
 const x=id=>{const g=groups.get(by.get(id));return g.at+g.local.get(id);};
 const gap=(a,b)=>sameFamily(a,b)?28:68;
 function settle(row){
  // The contour order stays in place. Small shifts shorten connectors without filling the row.
  const pools=[], offsets=[];let edge=0;
  for(const [i,g] of row.entries()){
   if(i)edge+=gap(row[i-1],g);
   offsets.push(edge);
   const goals=[];
   for(const id of g.ids){
    const dx=g.local.get(id);
    for(const f of into.get(id)||[])if(f.adults.length)goals.push(mean(f.adults.map(x))-dx);
    for(const f of from.get(id)||[])if(f.children.length){
     const peers=f.adults.filter(a=>by.get(a)===g.unitId);
     if(peers[0]===id)goals.push(mean(f.children.map(x))-mean(peers.map(a=>g.local.get(a))));
    }
   }
   for(const id of g.ids)for(const peer of rel.partner.get(id)||[])
    if(by.get(peer)!==g.unitId)goals.push(x(peer)-g.local.get(id));
   // Original contours still influence movement. Prefer the median to a far-off edge.
   const goalsSorted=[...goals,g.initial,g.initial,...(pattern===2?[g.initial,g.initial]:[])].filter(Number.isFinite).sort((a,b)=>a-b);
   const mid=(goalsSorted.length-1)/2;
   const want=(goalsSorted[Math.floor(mid)]+goalsSorted[Math.ceil(mid)])/2;
   const w=Math.min(5,goals.length+1), v=want-g.width/2-edge;
   pools.push({start:i,end:i,sum:v*w,n:w});
   while(pools.length>1){
    const b=pools.at(-1),a=pools.at(-2);
    if(a.sum/a.n<=b.sum/b.n)break;
    pools.pop();a.sum+=b.sum;a.n+=b.n;a.end=b.end;
   }
   edge+=g.width;
  }
  for(const p of pools)for(let i=p.start;i<=p.end;i++)row[i].at=p.sum/p.n+offsets[i]+row[i].width/2;
 }
 for(const g of groups.values())g.initial=g.at;
 function drawing(unitRows=rowsByUnit){
  let min=0,max=0;
  for(const g of groups.values()){min=Math.min(min,g.at-g.width/2);max=Math.max(max,g.at+g.width/2);}
  const rows=[],positions=new Map();
  for(const [r,row] of unitRows.entries()){
   rows[r]=[];
   for(const g of row)for(const id of g.ids){
    rows[r].push(id);
    positions.set(id,{id,key:id,x:g.at+g.local.get(id)-BOX_W/2-min+GUTTER,y:TOP+r*ROW_H,r,unit:g.unitId});
   }
  }
  return {rel,W:max-min+2*GUTTER,H:TOP+rows.length*ROW_H,rows,positions,families:data.families};
 }
 if(pattern===2)for(const row of rowsByUnit)settle(row);
 let best=drawing(), burden=lineBurden(best);
 for(let pass=0;pass<4;pass++){
  for(const row of (pass%2?[...rowsByUnit].reverse():rowsByUnit))settle(row);
  const next=drawing(), score=lineBurden(next);
  if(score<burden){best=next;burden=score;}
 }
 const seeds=[];
 if(!pattern&&groups.size>=10){
  for(const variant of (groups.size>750?[1]:[1,2])){
   const next=layout(data,root,variant), score=lineBurden(next);seeds.push(next);
   if(score<burden){best=next;burden=score;}
  }
 }
 return pattern||groups.size<3?best:compactPlacement(best,seeds,groups,by,families,rel,drawing);
}
function familyUnits(families){
 const groups=new Map();
 for(const f of families){
  const adults=[...new Set(f.adults)].sort(), key=f.sourceId?'GED:'+f.sourceId:JSON.stringify([[...adults],[...new Set(f.children)].sort()]);
  if(!adults.length)continue;
  const g=groups.get(key)||{key,adults,children:[]};
  const known=new Set(g.children);
  for(const id of f.children)if(!known.has(id)){g.children.push(id);known.add(id);}
  groups.set(key,g);
 }
 return [...groups.values()];
}
function routeSegments(routes){
 const h=[],v=[];
 const paths=routes.map(({d,family},i)=>{
  let x=0,y=0;
  return Array.from(d.matchAll(/([MHV])\s*(-?\d+(?:\.\d+)?)(?:\s+(-?\d+(?:\.\d+)?))?/g),([,op,a,b])=>{
   const n=+a,m=+b;
   if(op==='M'){x=n;y=m;return {op,x,y};}
   const start=op==='H'?x:y, to=n, offset=op==='H'?y:x;
   const seg={op,start,to,offset,min:Math.min(start,to),max:Math.max(start,to),i,family,gaps:[]};
   if(op==='H')x=to;else y=to;
   if(seg.max-seg.min>.01)(op==='H'?h:v).push(seg);
   return seg;
  });
 });
 return {h,v,paths};
}
const coord=n=>String(Math.round(n*1000)/1000);
function crossings(segments,visit){
 const {h,v}=segments;
 v.sort((a,b)=>a.offset-b.offset);
 let count=0;
 for(const a of h){
  let low=0,high=v.length;
  while(low<high){const i=(low+high)>>>1;if(v[i].offset<a.min-.002)low=i+1;else high=i;}
  for(let i=low;i<v.length&&v[i].offset<=a.max+.002;i++){
   const b=v[i];
   if(a.i===b.i||a.family===b.family||a.offset<b.min-.002||a.offset>b.max+.002)continue;
   count++;if(visit)visit(a,b);
  }
 }
 return count;
}
function lineBurden(g){
 const segments=routeSegments(connectorPaths(g));let score=0;
 for(const s of segments.h){const dist=s.max-s.min;score+=dist+Math.max(0,dist-3*BOX_W)*1.5;}
 return score+crossings(segments)*180;
}
function prepareCrossings(routes){
 const s=routeSegments(routes), junctions=new Map();
 for(const r of routes)if(r.junction){
  if(!junctions.has(r.family))junctions.set(r.family,[]);
  junctions.get(r.family).push(r.junction);
 }
 const clearance=(line,at)=>{
  let distance=Math.min(at-line.min,line.max-at);
  for(const [x,y] of junctions.get(line.family)||[]){
   const [along,across]=line.op==='H'?[x,y]:[y,x];
   if(Math.abs(across-line.offset)<.005)distance=Math.min(distance,Math.abs(along-at));
  }
  return distance;
 };
 crossings(s,(a,b)=>{
  // Preserve actual family joins and card endpoints. Normally interrupt the horizontal branch.
  const ha=clearance(a,b.offset), vb=clearance(b,a.offset);
  const cut=ha>=10||ha>=vb?a:b, room=cut===a?ha:vb;
  if(room>.02)cut.gaps.push({at:cut===a?b.offset:a.offset,room});
 });
 return s.paths;
}
function gappedPath(path,scale){
 const d=[];
 for(const seg of path){
  if(seg.op==='M'){d.push('M'+coord(seg.x)+' '+coord(seg.y));continue;}
  const blocks=[];
  for(const {at,room} of seg.gaps.sort((a,b)=>a.at-b.at)){
   // A screen-space gap that neither disappears on zoom-out nor blooms on zoom-in.
   const radius=Math.min(3.4/scale,11,room*.84), l=at-radius, h=at+radius;
   const last=blocks.at(-1);
   if(last&&l<=last[1]+.015)last[1]=Math.max(h,last[1]);else blocks.push([l,h]);
  }
  const forward=seg.start<seg.to;
  if(!forward)blocks.reverse();
  for(const [l,h] of blocks){
   const end=coord(forward?h:l);
   d.push(seg.op+coord(forward?l:h),seg.op==='H'?'M'+end+' '+coord(seg.offset):'M'+coord(seg.offset)+' '+end);
  }
  d.push(seg.op+coord(seg.to));
 }
 return d.join(' ');
}
function connectorPaths(g){
 const {positions:p,W}=g, out=[], occupied=new Map(), reserved=new Map();
 const box=id=>p.get(id), x=id=>box(id).x+BOX_W/2, bottom=r=>TOP+r*ROW_H+BOX_H;
 const midpoint=ns=>ns.reduce((a,b)=>a+b,0)/ns.length;
 const M=(x,y)=>' M'+coord(x)+' '+coord(y), H=x=>' H'+coord(x), V=y=>' V'+coord(y);
 const range=(a,b)=>[Math.min(a,b),Math.max(a,b)];
 const clearance=8;
 const units=familyUnits(g.families);
 const from=new Map(), to=new Map();
 for(const f of units){
  f.mid=midpoint(f.adults.map(x));f.row=Math.max(...f.adults.map(id=>box(id).r));
  f.near=f.adults.length===2&&f.adults.every(id=>box(id).r===f.row)&&Math.abs(x(f.adults[0])-x(f.adults[1]))<=BOX_W+PERSON_GAP+1;
  if(f.near&&f.children.length){
   if(!reserved.has(f.row))reserved.set(f.row,[]);
   reserved.get(f.row).push(f.mid);
  }
  for(const [ids,map] of [[f.adults,from],[f.children,to]])for(const id of ids){
   if(!map.has(id))map.set(id,[]);map.get(id).push(f);
  }
 }
 function port(id,f,top){
  const list=(top?to:from).get(id).filter(e=>top||!e.near).sort((a,b)=>a.mid-b.mid||a.key.localeCompare(b.key));
  if(list.length===1)return x(id);
  const step=Math.min(18,112/(list.length-1));
  return x(id)+(list.indexOf(f)-(list.length-1)/2)*step;
 }
 function lane(row,type,min,max){
  const prefs=type==='start'?[14,22,30,38]:type==='through'?[46,54,62,70,78]:[70,78,62,54,46];
  const options=[...new Set([...prefs,14,22,30,38,46,54,62,70,78])];
  let best=options[0], cost=Infinity;
  for(const [i,n] of options.entries()){
   let value=i;
   for(const [a,b] of occupied.get(row+':'+n)||[]){
    if(min<b+clearance&&a<max+clearance)value+=100+Math.max(0,Math.min(max,b)-Math.max(min,a));
   }
   if(value<cost){best=n;cost=value;}
  }
  if(max-min>.01){
   const k=row+':'+best;
   if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push([min,max]);
  }
  return bottom(row)+best;
 }
 const gaps=g.rows.map(row=>{
  const cards=row.map(box).sort((a,b)=>a.x-b.x);
  if(!cards.length)return [[8,W-8]];
  return [[8,cards[0].x],...cards.slice(1).map((b,i)=>[cards[i].x+BOX_W,b.x]),[cards.at(-1).x+BOX_W,W-8]];
 });
 // A cross-generation connector uses a free slot in each between-card corridor.
 // Reuse a straight column where possible, rather than forcing a bend at every row.
 function descend(fromRank,toRank,startX,toX,startY,endY,omitFinalH=false){
  let d=M(startX,startY),cx=startX;
  for(let row=fromRank+1;row<=toRank;row++){
   const used=reserved.get(row)||[], candidates=[];
   for(const [a,b] of gaps[row]){
    const lo=a+4, hi=b-4;if(hi<lo)continue;
    const clamp=n=>Math.min(hi,Math.max(lo,n));
    candidates.push(clamp(cx),clamp(toX),(lo+hi)/2,lo,hi);
    for(const slot of used)candidates.push(clamp(slot-clearance-.01),clamp(slot+clearance+.01));
   }
   const cost=n=>Math.abs(n-cx)+Math.abs(n-toX)*.85+(Math.abs(n-cx)>.002?31:0)
    +used.reduce((v,k)=>v+(Math.abs(k-n)<clearance?1600+200*(clearance-Math.abs(k-n)):0),0);
   let next=candidates[0];
   for(const n of candidates)if(cost(n)<cost(next))next=n;
   used.push(next);reserved.set(row,used);
   if(Math.abs(next-cx)>.002){
    const turn=lane(row-1,'through',...range(cx,next));
    d+=V(turn)+H(next);
   }
   cx=next;
  }
  return {d:d+V(endY)+(omitFinalH||Math.abs(cx-toX)<.002?'':H(toX)),cx};
 }
 const pairOrigins=new Map();
 for(const f of units){
  const {adults,children,mid,row,near}=f, pair=adults.length===2, partnered=adults.length>1;
  const ids=[...adults,...children], add=(d,opts={})=>out.push({
   d:d.trim().replace(/ V-?[\d.]+(?= V)/g,'').replace(/ H-?[\d.]+(?= H)/g,''),
   ids,family:f.key,...opts
  });
  const groups=new Map();
  for(const id of children){
   const rank=box(id).r;if(rank<=row)continue;
   if(!groups.has(rank))groups.set(rank,[]);groups.get(rank).push(id);
  }
  let y,origin=mid;
  if(near){
   const [a,b]=adults.map(box).sort((a,b)=>a.x-b.x), sy=a.y+BOX_H/2;
   const pairKey=JSON.stringify(adults);
   if(!pairOrigins.has(pairKey)){add(M(a.x+BOX_W,sy)+H(b.x),{partner:true});pairOrigins.set(pairKey,[]);}
   const otherStarts=pairOrigins.get(pairKey);
   if(groups.size){
    const offsets=[0,-6,6,-10,10];
    origin+=offsets[otherStarts.length]??0;otherStarts.push(origin);
   }
   y=sy;
  }else if(!partnered){
   origin=port(adults[0],f,false);y=bottom(row);
  }else{
   const parents=adults.map(id=>({id,cx:port(id,f,false)}));
   // Foreign generations reach the same union via separate, local corridors.
   const incoming=parents.map(({id,cx})=>{
    const a=box(id);
    return a.r===row?{d:M(cx,bottom(row)),cx}:descend(a.r,row,cx,mid,a.y+BOX_H,bottom(row),true);
   });
   const arrivals=incoming.map(r=>r.cx);
   y=lane(row,'start',Math.min(...arrivals),Math.max(...arrivals));
   for(const r of incoming)add(r.d+V(y),{ids:adults,partner:pair});
   origin=Math.max(Math.min(...arrivals),Math.min(Math.max(...arrivals),mid));
   add(M(Math.min(...arrivals),y)+H(Math.max(...arrivals)),{ids:adults,partner:pair});
  }
  if(!groups.size)continue;
  if(partnered)add(M(origin,y),{junction:[origin,y]});
  // One branch per family and generation. A different marriage can never borrow this bus.
  let previous=null;
  for(const [rank,kids] of [...groups].sort(([a],[b])=>a-b)){
   const xs=kids.map(id=>port(id,f,true)), min=Math.min(...xs), max=Math.max(...xs);
   const target=Math.max(min,Math.min(max,origin));
   const start=previous||{rank:row,cx:origin,y};
   const endRank=rank-1;
   let cx=start.cx, stem='';
   if(endRank>start.rank){
    // Route to the last row first; the bus is allocated from the actual arrival column.
    const arrival=descend(start.rank,endRank,start.cx,target,start.y,bottom(endRank),true);
    stem=arrival.d;cx=arrival.cx;
   }
   const bus=lane(endRank,'children',Math.min(cx,min),Math.max(cx,max));
   if(!stem)stem=M(cx,start.y);
   // All branches to later generations can start at this junction, never from a sibling's card.
   const turn=Math.max(min,Math.min(max,cx));
   add(stem+V(bus)+H(turn),{ids:[...adults,...kids]});
   if(min!==max)add(M(min,bus)+H(max),{ids:[...adults,...kids]});
   for(const [i,id] of kids.entries()){
    add(M(xs[i],bus)+V(box(id).y),{ids:[...adults,id]});
    if(xs[i]>min+.002&&xs[i]<max-.002)add(M(xs[i],bus),{ids:[...adults,id],junction:[xs[i],bus]});
   }
   if(turn>min+.002&&turn<max-.002&&!xs.some(x=>Math.abs(x-turn)<.002))
    add(M(turn,bus),{ids:[...adults,...kids],junction:[turn,bus]});
   previous={rank:endRank,cx:turn,y:bus};
  }
 }
 return out;
}

const demoPeople=[
  ['a','Példa Mihály','1879','1952',0],['b','Minta Róza','1886','1963',1],
  ['c','Példa Árpád','1906','1983',2],['d','Ligeti Emma','1910','1994',3],['e','Példa Ilona','1914','2002',4],['f','Rétvári Dénes','1912','1991',5],
  ['g','Példa Márton','1934','2014',6],['h','Példa Júlia','1938','2020',7],['i','Rétvári Éva','1941','2019',8],['j','Rétvári Dániel','1945','2023',9]
];
function demoData(){
 const people=new Map(demoPeople.map(([id,name,born,died,art])=>[id,{id,name,born,died,art,refs:[]}]));
 const accepted={id:'k',art:10,profile:{name:'Példa Ágnes',refs:[],city:'Budapest',...birthday('12 MAY 1978')}};
 const waiting={id:'l',art:11,profile:{name:'Példa Gábor',refs:[],city:'Pécs',...birthday('2 MAR 1983')}};
 setConsent(accepted,true,'Budapest');setConsent(waiting,true,'Pécs');people.set('k',accepted);people.set('l',waiting);
 return {people,families:[{adults:['a','b'],children:['c','e']},{adults:['c','d'],children:['g','h']},{adults:['e','f'],children:['i','j']},{adults:['g'],children:['k','l']}]};
}
const mediaKey=s=>s.normalize('NFC').replace(/\\/g,'/').replace(/^\.\//,'').toLowerCase();
const imageOk=f=>/\.(jpe?g|png|webp|gif)$/i.test(f.name)&&f.size<=25*1024*1024;
function photoIndex(files){
 const index=new Map(), prefix=new Set();
 const offer=(k,f)=>{if(index.has(k)&&index.get(k)!==f)index.set(k,null);else if(!index.has(k))index.set(k,f);};
 for(const f of files){
  if(!imageOk(f))continue;
  const path=mediaKey(f.webkitRelativePath||f.name), parts=path.split('/').filter(Boolean);
  for(let i=0;i<parts.length;i++)offer(parts.slice(i).join('/'),f);
  for(const p of parts.slice(0,-1))prefix.add(p);
 }
 return {index,prefix};
}
function resolvePhoto(raw,{index,prefix}){
 const k=mediaKey(raw).trim();
 if(/^(?:https?|file|data|blob):/i.test(k)||k.startsWith('//'))return null;
 const parts=k.split('/').filter(Boolean);
 if(parts.includes('..'))return null;
 // Match longest relative suffix first, with no guessing on ambiguous names.
 for(let i=0;i<parts.length;i++){
  const match=parts.slice(i).join('/');
  if(index.has(match))return index.get(match);
 }
 return null;
}
const canvas=q('#canvas'),world=q('#world'),cards=q('#cards'),links=q('#links'), search=q('#search'), hits=q('#hits');
let data=demoData(), geometry, drawnLinks=[], pathParts=[], gapPaths=[], detailScale=0, allLinks, picked=null, root='a', view='full', selected='a', mode='demo', admin=false, stage=0, media=new Map(), x=0,y=0,z=1, fitZ=1;
function status(msg,bad=false){q('#source').textContent=msg;q('#source').classList.toggle('error',bad)}
function resetFiles(){for(const url of media.values())URL.revokeObjectURL(url);media.clear();q('#photos').value='';}
const shapes=[
  'M8 62c0-15 9-22 15-24v-5c-4-4-5-8-4-14 1-7 5-11 12-11 9 0 15 7 15 14 0 5-3 10-6 13v4c10 3 16 11 17 23z',
  'M8 62c1-10 5-17 16-21l1-5c-9-3-7-10-6-16 0-7 4-11 9-13 9-4 19 1 19 11 1 5 5 11 0 15l-7 4 1 6c9 3 14 8 16 19z',
  'M7 62c2-13 8-20 18-22v-6c-5-2-7-7-7-13h-4v-3c2-3 5-4 8-5 2-9 13-9 18-4l4 4c5 1 7 4 7 6h-5c-1 6-4 13-8 16v5c11 4 17 10 18 22z',
  'M9 62c1-14 9-20 15-24l1-4c-4-2-8-8-7-15 0-10 8-12 11-13 2-3 10-3 13 0 5 2 6 8 6 14 0 5-3 10-8 14l1 5c11 4 15 9 16 23z'
];

function portrait(p,url){
  const wrap=el('span',{class:'portrait','aria-hidden':'true'});
  if(p.restricted){wrap.append(el('span',{class:'redacted'},'◇'));return wrap}
  if(url){const img=el('img',{src:url,alt:'',decoding:'async',loading:'lazy'});img.addEventListener('error',()=>{wrap.replaceChildren(cameo(p));});wrap.append(img);}
  else wrap.append(cameo(p));
  return wrap;
}
function cameo(p){
 const art=p.art??0, icon=svg('svg',{viewBox:'0 0 64 66'}), a=svg('path',{d:shapes[art%shapes.length]});
 a.style.color=['#614735','#7a563c','#55422f','#684b35','#594336','#75593f'][art%6];icon.append(a);
 return icon;
}
const pictures=p=>p.restricted?[]:(p.refs||[]).map(r=>media.get(mediaKey(r))).filter(Boolean);
const life=p=>{
 if(p.restricted)return 'Adatok rejtve';
 if(p.born&&p.died)return p.born+' – '+p.died;
 if(p.died)return '† '+p.died;
 if(p.born)return p.born+(p.consented&&p.profile.age?' · '+p.profile.age:'');
 return p.consented&&p.profile.age||'Nincs megadott évszám';
};
function render(){
  world.style.width=geometry.W+'px';world.style.height=geometry.H+'px';links.setAttribute('viewBox','0 0 '+geometry.W+' '+geometry.H);cards.replaceChildren();links.replaceChildren();gapPaths=[];detailScale=0;
  for(const [i,row] of geometry.rows.entries())if(row.length){
    const xs=row.map(id=>geometry.positions.get(id).x),left=Math.min(...xs);
    const label=el('span',{class:'gen'},(i+1)+'. nemzedék');
    label.style.cssText='left:'+left+'px;top:'+(TOP-34+i*ROW_H)+'px;width:'+(Math.max(...xs)+BOX_W-left)+'px';
    cards.append(label);
  }
  for(const [i,line] of drawnLinks.entries()){
    const active=line.ids.includes(selected);
    const p=svg('path',{d:line.d,class:(line.partner?'partner ':'')+(active?'active-link':''),'data-ids':JSON.stringify(line.ids),'data-family':line.family||''});if(pathParts[i].some(seg=>seg.gaps?.length))gapPaths.push([p,pathParts[i]]);
    if(pathParts[i].some(seg=>seg.op!=='M'&&seg.max-seg.min>.01))links.append(p);
    if(line.junction){const point=svg('circle',{cx:line.junction[0],cy:line.junction[1],r:3,class:active?'active-link':'','data-ids':JSON.stringify(line.ids),'data-family':line.family||''});links.append(point);}
  }
  for(const [id,pos] of geometry.positions){
    const p=data.people.get(id);
    const btn=el('button',{type:'button',class:'node'+(id===root?' root-node':''),'data-id':id,'data-occurrence':pos.key,'aria-pressed':String(id===selected&&(picked?.key||geometry.positions.get(id)?.key)===pos.key)},portrait(p,pictures(p)[0]),el('strong',{},p.name),el('small',{},life(p)));
    btn.style.left=pos.x+'px';btn.style.top=pos.y+'px';btn.addEventListener('click',()=>select(id,false,true,pos));
    btn.addEventListener('focus',()=>{if(btn.matches(':focus-visible')&&!visible(pos))center(id,z,false,pos);});
    cards.append(btn);
  }
  updateToolbar();details();updateTransform();
}
function visible(p){return x+p.x*z>=0&&y+p.y*z>=0&&x+(p.x+156)*z<=canvas.clientWidth&&y+(p.y+114)*z<=canvas.clientHeight}
function details(){
  const p=data.people.get(selected), host=q('#person');host.replaceChildren();
  if(!p){host.append(el('p',{},'Válassz személyt a családfán.'));return;}
  const imgs=pictures(p);
  host.append(el('p',{class:'eyebrow'},'Személyi adatlap'),portrait(p,imgs[0]),el('h2',{id:'who',tabindex:'-1'},p.name),el('p',{class:'life'},life(p)));
  if(p.restricted){host.append(el('p',{},'Ehhez a rekordhoz most nincs megjeleníthető adat.'));return}
  const bd=p.consented?p.profile.date:p.vital?.birth.date, dd=p.vital?.death.date, city=p.consented?p.city:p.vital?.city;
  if(bd)host.append(el('p',{class:'birthdetail'},el('strong',{},'Született: '),bd));
  if(dd)host.append(el('p',{class:'birthdetail'},el('strong',{},'Elhunyt: '),dd));
  if(p.vital?.age!==null&&p.vital?.age!==undefined)host.append(el('p',{class:'birthdetail'},el('strong',{},'Életkor halálakor: '),p.vital.age+' év'));
  if(city)host.append(el('p',{class:'birthdetail'},el('strong',{},'Születési település: '),city));
  if(imgs.length>1){const group=el('div',{class:'mini-photos'});for(const pic of imgs.slice(1))group.append(portrait(p,pic));host.append(el('h3',{},'További fényképek'),group)}
  for(const [title,key] of [['Szülők','parent'],['Pár','partner'],['Gyermekek','child']]){
    const rel=allLinks[key].get(p.id);if(!rel?.size)continue;
    host.append(el('h3',{},title));for(const id of rel){const b=el('button',{type:'button',class:'rel'},data.people.get(id).name);b.onclick=()=>select(id,true);host.append(b)}
  }
  const unions=familyUnits(data.families).filter(f=>f.adults.includes(p.id)&&(f.adults.length>1||f.children.length));
  if(unions.length>1){
    host.append(el('h3',{},'Külön családi ágak'));
    for(const f of unions){
      const other=f.adults.filter(id=>id!==p.id);
      const label=other.map(id=>data.people.get(id).name).join(', ')||'Nincs megadva másik szülő';
      host.append(el('p',{class:'birthdetail'},el('strong',{},label+': '),f.children.length?f.children.map(id=>data.people.get(id).name).join(', '):'Nincs rögzített gyermek'));
    }
  }
  if(admin&&mode==='demo'&&!p.profile){const b=el('button',{type:'button',class:'edit-button'},'Személy szerkesztése');b.onclick=()=>edit(p.id);host.append(b)}
}
function updateToolbar(){
 const p=data.people.get(root);
 q('#root-name').textContent=p?.name||'Nincs kiválasztva';
 q('#view-count').textContent=geometry.positions.size+' / '+data.people.size+' személy';
 q('#set-root').disabled=!selected||selected===root;
 for(const b of document.querySelectorAll('[data-tree-view]'))b.setAttribute('aria-pressed',String(b.dataset.treeView===view));
}
function select(id,move=false,userTap=false,at=null){
 if(!data.people.has(id))return;
 selected=id;picked=at;
 if(!geometry.positions.has(id)){root=id;refreshView(false);}
 const key=(picked||geometry.positions.get(id))?.key;
 for(const b of cards.querySelectorAll('.node'))b.setAttribute('aria-pressed',String(b.dataset.occurrence===key));
 for(const p of links.children)p.classList.toggle('active-link',JSON.parse(p.dataset.ids).includes(id));
 updateToolbar();details();q('#details').hidden=false;
 if(move)center(id,Math.max(z,.86),true,picked);
 if(userTap&&matchMedia('(max-width:720px)').matches)q('#details').scrollIntoView({block:'nearest'});
}
function refreshView(reframe=true){
 picked=null;geometry=layout(projectTree(data,root,view),root);drawnLinks=connectorPaths(geometry);pathParts=prepareCrossings(drawnLinks);
 render();if(reframe)frameBranch();
}
function apply(next){
 layout(next);data=next;allLinks=edges(next.families);selected=data.people.keys().next().value||null;root=selected;view='full';
 q('#details').hidden=true;search.value='';hideHits();refreshView();
}
for(const button of document.querySelectorAll('[data-tree-view]'))button.onclick=()=>{
 view=button.dataset.treeView;if(view!=='full')selected=root;refreshView();
};
function setRoot(id){if(!data.people.has(id))return;root=selected=id;refreshView();}
q('#set-root').onclick=()=>setRoot(selected);
q('#go-root').onclick=()=>{select(root,true);};
q('#toggle-details').onclick=()=>{q('#details').hidden=!q('#details').hidden;};
q('#close-details').onclick=()=>{q('#details').hidden=true;};
function frameBranch(){
 fit();
 if(fitZ<.62&&geometry.positions.has(root))center(root,.78,false);
}
function updateTransform(){
 world.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';q('#scale').textContent=Math.round(100*z)+'%';
 if(z!==detailScale){
  detailScale=z;
  for(const [path,parts] of gapPaths)path.setAttribute('d',gappedPath(parts,z));
  const weight=Math.max(1,Math.min(2.4,.95/z));
  links.style.setProperty('--line-weight',weight);
  links.style.setProperty('--junction-size',Math.max(2.1,Math.min(5,2/z))+'px');
 }
}
function zoom(target,cx=canvas.clientWidth/2,cy=canvas.clientHeight/2){
 const n=Math.max(Math.min(fitZ,.22),Math.min(2.5,target));x=cx-(cx-x)*n/z;y=cy-(cy-y)*n/z;z=n;updateTransform();
}
function center(id,scale=z,leaveRoom=false,at=null){const p=at||geometry.positions.get(id);if(!p)return;z=scale;x=(canvas.clientWidth-(leaveRoom&&canvas.clientWidth>720&&!q('#details').hidden?280:0))/2-(p.x+78)*z;y=canvas.clientHeight/2-(p.y+57)*z;updateTransform();}
function fit(){
 fitZ=Math.max(.012,Math.min(1.05,(canvas.clientWidth-24)/geometry.W,(canvas.clientHeight-24)/geometry.H));z=fitZ;x=(canvas.clientWidth-geometry.W*z)/2;y=(canvas.clientHeight-geometry.H*z)/2;updateTransform();
}
q('#plus').onclick=()=>zoom(z*1.25);q('#minus').onclick=()=>zoom(z/1.25);q('#fit').onclick=fit;
canvas.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const p=canvas.getBoundingClientRect();zoom(z*Math.exp(-e.deltaY*.004),e.clientX-p.left,e.clientY-p.top)},{passive:false});
canvas.addEventListener('keydown',e=>{if(e.target!==canvas)return;const d=40;switch(e.key){case '+':case '=':zoom(z*1.25);break;case '-':zoom(z/1.25);break;case 'ArrowLeft':x+=d;break;case 'ArrowRight':x-=d;break;case 'ArrowUp':y+=d;break;case 'ArrowDown':y-=d;break;default:return;}e.preventDefault();updateTransform()});
const touches=new Map();let moved=false, suppress=0;
function measure(){const a=[...touches.values()];return a.length>1?{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[1].x-a[0].x,a[1].y-a[0].y)}:a[0]}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0||touches.size>=2)return;if(!touches.size)moved=false;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)moved=true;});
canvas.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;const was=measure();
 if(!moved&&Math.hypot(e.clientX-was.x,e.clientY-was.y)<5)return;
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const now=measure();moved=true;canvas.classList.add('drag');canvas.setPointerCapture(e.pointerId);
 x+=now.x-was.x;y+=now.y-was.y;
 if(now.d&&was.d){const rect=canvas.getBoundingClientRect();zoom(z*now.d/was.d,now.x-rect.left,now.y-rect.top)}else updateTransform();
});
function endPointer(e){if(!touches.delete(e.pointerId))return;if(moved)suppress=performance.now()+200;if(!touches.size)canvas.classList.remove('drag');}
window.addEventListener('pointerup',endPointer);window.addEventListener('pointercancel',endPointer);
canvas.addEventListener('click',e=>{if(e.detail!==0&&performance.now()<suppress){e.preventDefault();e.stopImmediatePropagation()}},true);
function hideHits(){hits.hidden=true}
function results(){
 const s=clean(search.value);hits.replaceChildren();
 if(!s){hideHits();return [];}
 const matches=[...data.people.values()].filter(p=>!p.restricted&&clean(p.name).includes(s)).slice(0,24);
 if(!matches.length)hits.append(el('li',{},'Nincs megjeleníthető találat.'));
 for(const p of matches){
   const b=el('button',{type:'button'},p.name+' · '+life(p));b.onclick=()=>{select(p.id,true);hideHits();search.value=p.name;search.focus()};hits.append(el('li',{},b));
 }
 hits.hidden=false;return matches;
}
search.addEventListener('input',results);search.addEventListener('keydown',e=>{
 if(e.key==='Escape')hideHits();
 if(e.key==='ArrowDown'&&!hits.hidden){e.preventDefault();hits.querySelector('button')?.focus();}
 if(e.key==='Enter'){const m=results()[0];if(m){select(m.id,true);hideHits();search.value=m.name}}
});
document.addEventListener('click',e=>{if(!e.target.closest('.lookup'))hideHits()});
q('#ged').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 const step=++stage;
 try{
  if(file.size>20*1024*1024)throw Error('A fájl nagyobb 20 MB-nál.');
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());if(step!==stage)return;
  const next=parseGed(raw);layout(next);resetFiles();resetPortraitStatus();mode='ged';admin=false;q('#admin').checked=false;showAdmin();apply(next);
  q('#photos-label').hidden=false;q('#photo-files-label').hidden=false;q('#demo').hidden=false;
  consentButton();
  const hidden=[...next.people.values()].filter(p=>p.restricted).length;
  const audit=next.checked;
  status('Helyi előnézet: '+next.people.size+' személy, '+audit.families+' családi rekord. '+
   (audit.matched?audit.matched+' egyező, kétoldali rokonsági hivatkozás. ':'Nincs egyező kétoldali hivatkozás. ')+
   (audit.issues?audit.issues+' nem egyező családhivatkozás. ':'')+
   (next.missing?next.missing+' hivatkozott személy hiányzik az exportból. ':'')+
   (hidden?hidden+' exportban korlátozott rekord. ':'')+'Semmi nem töltődött fel.',!!(audit.issues||next.missing));
 }catch(err){if(step===stage)status('Az import nem sikerült: '+(err instanceof TypeError?'a fájl nem UTF-8 kódolású.':err.message),true)}
};
let photoRun=0;
function resetPortraitStatus(){++photoRun;q('#photo-status').hidden=true;q('#photo-status').textContent='';q('#photo-files').value='';}
async function loadPhotos(e){
 const files=[...e.target.files].filter(imageOk);e.target.value='';if(!files.length){status('A kijelölésben nincs támogatott, legfeljebb 25 MB-os JPG, PNG, GIF vagy WebP.',true);return}
 const run=++photoRun, result=q('#photo-status');result.hidden=false;result.textContent='A portrék ellenőrzése…';
 const source=photoIndex(files), wanted=new Set([...data.people.values()].flatMap(p=>p.profile?.refs||p.refs).map(mediaKey)), found=new Map(), missing=[];
 for(const raw of wanted){const f=resolvePhoto(raw,source);if(f)found.set(raw,f);else missing.push(raw);}
 const unique=[...new Set(found.values())], valid=new Set();
 let i=0;
 await Promise.all(Array.from({length:Math.min(5,unique.length)},async()=>{
  while(run===photoRun&&i<unique.length){
   const f=unique[i++];
   try{const img=await createImageBitmap(f);img.close();valid.add(f);}catch{/* Unreadable image, no broken portrait shown. */}
  }
 }));
 if(run!==photoRun)return;
 if(!valid.size){
  result.textContent='Egyetlen megnyitható portré sem egyezett. '+(wanted.size?'Válaszd az exporttal létrejött .files mappát, vagy a megfelelő képeket.':'A GEDCOM nem tartalmaz használható képhivatkozást.');
  return;
 }
 resetFiles();const local=new Map();
 for(const [raw,f] of found)if(valid.has(f)){if(!local.has(f))local.set(f,URL.createObjectURL(f));media.set(raw,local.get(f));}
 render();const visible=[...data.people.values()].filter(p=>pictures(p).length).length;
 result.textContent='Portréimport: '+valid.size+' megnyitható képfájl, jelenleg '+visible+' személynél látható.'
  +(missing.length?' '+missing.length+' képhivatkozás nem egyezett.':'')
  +(unique.length>valid.size?' '+(unique.length-valid.size)+' képfájl nem nyitható meg.':'');
}
q('#photos').onchange=loadPhotos;
q('#photo-files').onchange=loadPhotos;
q('#demo').onclick=()=>{++stage;resetFiles();resetPortraitStatus();mode='demo';q('#photos-label').hidden=true;q('#photo-files-label').hidden=true;q('#demo').hidden=true;apply(demoData());showAdmin();consentButton();status('Most kitalált mintaadatok láthatók.');};
new ResizeObserver(()=>{if(geometry)frameBranch()}).observe(canvas);
const editor=q('#editor'), editForm=q('#edit-form');
let editing=null, newId=1;
function showAdmin(){
 q('#adminrow').hidden=mode!=='demo';q('#add').hidden=!admin;details();
}
q('#admin').onchange=e=>{admin=mode==='demo'&&e.target.checked;showAdmin();status(admin?'Adminisztrátori próbamód: a mintafán szabadon kipróbálható a szerkesztés.':'Mintafa megtekintési módban. A próbamódosítások az oldal újratöltéséig látszanak.');};
q('#add').onclick=()=>edit(null);
q('#cancel').onclick=()=>editor.close();
function edit(id){
 if(!admin||mode!=='demo')return;
 editForm.reset();editing=id;const p=data.people.get(id);
 q('#edit-title').textContent=p?'Személy szerkesztése':'Új személy hozzáadása';
 q('#edit-name').value=p?.name||'';q('#edit-born').value=p?.born||'';q('#edit-died').value=p?.died||'';
 q('#remove-photo-line').hidden=!p?.refs?.some(r=>r.startsWith('local:'));
 q('#edit-error').textContent='';
 const c=q('#rel-choices');c.replaceChildren(el('strong',{class:'col'},'Személy'),el('strong',{class:'col'},'Szülő'),el('strong',{class:'col'},'Pár'),el('strong',{class:'col'},'Gyermek'));
 const sorted=[...data.people.values()].sort((a,b)=>a.name.localeCompare(b.name,'hu'));
 for(const person of sorted)if(person.id!==id){
  c.append(el('span',{class:'rel-person'},person.name));
  for(const [key,label] of [['parent','Szülő'],['partner','Pár'],['child','Gyermek']]){
   const input=el('input',{type:'checkbox','aria-label':person.name+' · '+label,'data-key':key,'data-id':person.id});
   input.checked=!!allLinks[key].get(id)?.has(person.id);c.append(input);
  }
 }
 editor.showModal();q('#edit-name').focus();
}
editForm.addEventListener('submit',e=>{
 e.preventDefault();if(!admin||mode!=='demo')return;
 const prev=data.people.get(editing),id=editing||'new'+newId,name=q('#edit-name').value.trim(),born=q('#edit-born').value,died=q('#edit-died').value, photo=q('#edit-photo').files[0];
 try{
  if(!name)throw Error('A név megadása kötelező.');
  if(born&&died&&+died<+born)throw Error('A halálozás éve nem lehet a születés előtt.');
  if(photo&&!imageOk(photo))throw Error('JPG, PNG, GIF vagy WebP fényképet válassz, legfeljebb 25 MB méretben.');
  const next={people:new Map(data.people),families:[]};
  const key='local:'+id;
  const changingRefs=photo?[key]:q('#remove-photo').checked?[]:prev?.refs||[];
  const nextP={...prev,id,name,born,died,refs:changingRefs};
  if(nextP.profile){nextP.profile={...nextP.profile,name,refs:changingRefs,date:born,age:''};setConsent(nextP,nextP.consented,nextP.city);}
  next.people.set(id,nextP);
  for(const [a,b] of allLinks.p)if(a!==id&&b!==id)next.families.push({adults:[a],children:[b]});
  for(const [a,b] of allLinks.s)if(a!==id&&b!==id)next.families.push({adults:[a,b],children:[]});
  for(const input of q('#rel-choices').querySelectorAll('input:checked')){
   const o=input.dataset.id;
   if(input.dataset.key==='parent')next.families.push({adults:[o],children:[id]});
   if(input.dataset.key==='child')next.families.push({adults:[id],children:[o]});
   if(input.dataset.key==='partner')next.families.push({adults:[id,o],children:[]});
  }
  layout(next);
  if(photo||q('#remove-photo').checked){if(media.has(key))URL.revokeObjectURL(media.get(key));media.delete(key);if(photo)media.set(key,URL.createObjectURL(photo));}
  if(!editing)newId++;
  data=next;allLinks=edges(next.families);selected=id;editor.close();if(view!=='full')root=id;refreshView(false);q('#details').hidden=false;center(id,Math.max(z,.82),true);status('A mintafa módosítása megjelent. Semmi nem került feltöltésre.');
 }catch(err){q('#edit-error').textContent=err.message}
});
// The file is read by this owner-only preview; selections are temporary and never serialized.
function consentButton(){q('#consent-open').hidden=![...data.people.values()].some(p=>p.profile);}
const consent=q('#consent'), consentNames=q('#consent-names');
function renderConsent(){
 const term=clean(q('#consent-filter').value);
 const candidates=[...data.people.values()].filter(p=>p.profile&&clean(p.profile.name).includes(term)).sort((a,b)=>a.profile.name.localeCompare(b.profile.name,'hu'));
 consentNames.replaceChildren();
 for(const p of candidates){
  const c=el('input',{type:'checkbox'}), city=el('input',{type:'text',maxlength:'75',placeholder:'Születési település (nem kötelező)','aria-label':p.profile.name+' születési települése'});
  c.checked=p.consented===true;city.value=p.city||p.profile.city;city.disabled=!c.checked;
  const row=el('div',{class:'consent-person'},el('label',{},c,' '+p.profile.name),city);
  function set(){setConsent(p,c.checked,city.value);city.disabled=!c.checked;if(!c.checked&&clean(search.value)===clean(p.profile.name))search.value='';render();if(!hits.hidden)results();}
  c.addEventListener('change',set);city.addEventListener('change',set);consentNames.append(row);
 }
 if(!candidates.length)consentNames.append(el('p',{},'Nincs ilyen nevű, itt beállítható személy.'));
}
q('#consent-filter').oninput=renderConsent;
q('#consent-close').onclick=()=>consent.close();
consent.addEventListener('close',()=>{consentNames.replaceChildren();q('#consent-filter').value='';});
q('#consent-open').onclick=()=>{q('#consent-filter').value='';renderConsent();consent.showModal();q('#consent-filter').focus();};
apply(demoData());consentButton();
// The same chart is used for the persistent editor; its approved layout and CSS are unchanged.
let managedViewEpoch=0;
const dateForView=value=>{
 const raw=String(value||'').trim();
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
 const v=m&&monthKeys[+m[2]-1]?+m[3]+' '+monthKeys[+m[2]-1]+' '+m[1]:raw;
 return eventDate({nodes:[{tag:'DATE',v,nodes:[]}]});
};
const portraitRef=(id)=>'managed-portrait:'+id;
window.familyTreeV2View={
 sample(){
  const m=demoData(), ids=new Map([...m.people.keys()].map((id,i)=>[id,'@I'+(i+1)+'@']));
  return {people:[...m.people].map(([id,p])=>({id:ids.get(id),name:p.name,born:p.born||'',died:p.died||'',birthDate:p.born||'',deathDate:p.died||'',city:p.city||'',
   living:!p.died,approved:true,consent:!p.died,art:p.art,refs:[]})),
   families:m.families.map((f,i)=>({sourceId:'@F'+(i+1)+'@',adults:f.adults.map(a=>ids.get(a)),children:f.children.map(c=>ids.get(c))}))};
 },
 matchPortraits(doc,files){
  const source=photoIndex(files),result=[];
  for(const p of doc.people)if(!p.portrait&&!p.hiddenSource)for(const ref of p.refs||[]){
   const local=resolvePhoto(ref,source);if(local){result.push([p.id,local]);break;}
  }
  return result;
 },
 show(doc,options={}){
  const next={people:new Map(),families:doc.families};
  for(const p of doc.people){
   const b=dateForView(p.birthDate||p.born),d=dateForView(p.deathDate||p.died);
   const age=yearAge(b,d,p.living===false);
   const portrait=p.portrait||options.uploads?.has(p.id);
   next.people.set(p.id,{id:p.id,name:p.name,art:p.art,born:p.born||b.year,died:p.died||d.year,
    refs:portrait?[portraitRef(p.id)]:[],vital:{birth:b,death:d,age:p.living===false?age:null,city:p.city||'',hasDeath:p.living===false},
    ...(p.living===false?{}:{consented:true,city:p.city||'',profile:{name:p.name,date:b.date,age:age===null?'':age+' éves',refs:portrait?[portraitRef(p.id)]:[]}})});
  }
  layout(next);const prior=mode==='managed'?{root,selected,view}:null;
  const token=++managedViewEpoch;++stage;resetFiles();resetPortraitStatus();hideHits();
  mode='managed';admin=false;q('#admin').checked=false;showAdmin();q('#consent-open').hidden=true;
  q('#photos-label').hidden=true;q('#photo-files-label').hidden=true;q('#demo').hidden=true;
  apply(next);
  if(prior&&next.people.has(prior.root)){root=prior.root;selected=next.people.has(prior.selected)?prior.selected:root;view=prior.view;refreshView();}
  const owner=options.fetchPortrait;
  if(owner){
   const wanted=doc.people.filter(p=>p.portrait||options.uploads?.has(p.id)).sort((a,b)=>Number(b.id===root)-Number(a.id===root));let i=0;
   void Promise.all(Array.from({length:Math.min(3,wanted.length)},async()=>{
    while(token===managedViewEpoch&&i<wanted.length){
     const {id}=wanted[i++];
     try{
      const payload=await owner(id);
      if(token!==managedViewEpoch||!payload)continue;
      media.set(mediaKey(portraitRef(id)),URL.createObjectURL(payload));
      for(const node of cards.querySelectorAll('.node'))if(node.dataset.id===id)node.querySelector('.portrait')?.replaceWith(portrait(data.people.get(id),pictures(data.people.get(id))[0]));
      if(selected===id&&!q('#details').hidden)details();
     }catch{/* An unavailable portrait does not make the chart fail. */}
    }
   }));
  }
 },
 reset(){
  ++managedViewEpoch;++stage;resetFiles();resetPortraitStatus();hideHits();mode='demo';
  apply(demoData());showAdmin();consentButton();
 }
};
