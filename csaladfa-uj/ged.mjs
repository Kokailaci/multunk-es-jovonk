/** Browser-local GEDCOM 5.5.1 interchange for reviewed genealogy fields only. */
const XREF=/^@[A-Za-z0-9_][A-Za-z0-9_.:-]{0,62}@$/u;
const SEX=/^[MFUX]$/u, MONTHS='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const terms=new Set(['birth','adopted','foster','sealing']);
const dedup=items=>[...new Set(items)];
const each=(r,tag)=>r?.nodes?.filter(n=>n.tag===tag)||[];
const first=(r,tag)=>each(r,tag)[0];
const txt=v=>String(v??'').replace(/@@/gu,'@');
const fold=v=>String(v??'').trim().replace(/[\x00-\x1f\x7f]+/gu,' ').replace(/\s+/gu,' ').trim();
const str=(r,tag)=>fold(txt(first(r,tag)?.v));
function assertId(id) {if(typeof id!=='string'||!XREF.test(id))throw Error('Érvénytelen GEDCOM-azonosító.');return id;}
function filename(value){
 const raw=fold(value);
 if(!raw||/^\w+:\/\//u.test(raw)||/^(?:blob|data|file):/iu.test(raw))return '';
 const slash=raw.replace(/\\/g,'/'), path=slash.split('/').filter(p=>p&&p!=='.');
 if(path.includes('..'))return '';
 const name=path.at(-1), folder=path.findIndex(p=>/\.files$/iu.test(p));
 if(!name||!/\.(?:png|webp|jpe?g|gif|bmp|tiff?|heic|avif)$/iu.test(name))return '';
 const rooted=slash.startsWith('/')||/^[a-z]:/iu.test(slash);
 const safe=(rooted?(folder<0?[name]:path.slice(folder)):path);
 return safe.every(p=>/^[^<>:*"?|]{1,240}$/u.test(p))&&safe.join('/').length<=300?safe.join('/'):'';
}
function parseTree(value){
 if(typeof value!=='string'||value.length>20*1024*1024)throw Error('Legfeljebb 20 MB-os szöveges GEDCOM-fájlt lehet beolvasni.');
 const roots=[],stack=[], ids=new Set();
 for(const [i,raw] of value.replace(/^\uFEFF/u,'').split(/\r\n|\n|\r/u).entries()){
  if(!raw.trim())continue;
  const m=/^(\d{1,2}) +(?:(@[^@\s]+@) +)?([A-Za-z0-9_]+)(?: (.*))?$/u.exec(raw);
  if(!m)throw Error('Hibás GEDCOM-sor: '+(i+1)+'.');
  const [,level,id,tag,v='']=m,n=Number(level);
  if(n>0&&(!stack[n-1]||stack.length<n||id))throw Error('Hibás GEDCOM-tagolás: '+(i+1)+'.');
  const row={n,id,tag:tag.toUpperCase(),v,nodes:[]};stack[n]=row;stack.length=n+1;
  if(n===0){roots.push(row);if(id){assertId(id);if(ids.has(id))throw Error('Ismétlődő GEDCOM-azonosító.');ids.add(id);}}
  else stack[n-1].nodes.push(row);
 }
 if(roots[0]?.tag!=='HEAD'||roots.at(-1)?.tag!=='TRLR')throw Error('Nem teljes GEDCOM-fájl.');
 const declared=str(roots[0],'CHAR').toUpperCase();
 if(declared&&!['UTF-8','UTF8','ASCII'].includes(declared))throw Error('Exportáld a fát UTF-8 kódolással; a fájl '+declared+' kódolást jelöl.');
 function join(node){
  for(const child of node.nodes){join(child);if(child.tag==='CONC')node.v+=child.v;else if(child.tag==='CONT')node.v+='\n'+child.v;}
 }
 roots.forEach(join);return roots;
}
function dateParts(raw){
 const value=fold(raw).toUpperCase().replace(/^@#DGREGORIAN@ +|^GREGORIAN +/u,'');
 let y,m,d,matches=/^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
 if(matches){y=+matches[1];m=+matches[2];d=+matches[3];}
 else if((matches=/^(?:(\d{1,2}) )?([A-Z]{3}) (\d{1,4})$/u.exec(value))){
  y=+matches[3];m=MONTHS.indexOf(matches[2])+1;d=matches[1]?+matches[1]:null;
 }else if(/^\d{1,4}$/u.test(value)){y=+value;m=null;d=null;}else return null;
 const leap=y%4===0&&(y%100!==0||y%400===0);
 if(!y||(m!==null&&(m<1||m>12))||(d!==null&&(d<1||d>[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1])))return null;
 return {y,m,d};
}
function dateYear(raw){
 const simple=dateParts(raw);
 if(simple)return String(simple.y);
 const v=fold(raw).toUpperCase();
 const point=/^(ABT|EST|CAL|BEF|AFT|FROM|TO) (.+)$/u.exec(v);
 if(point&&dateParts(point[2]))return ({ABT:'kb. ',EST:'becsült: ',CAL:'számított: ',BEF:'< ',AFT:'> ',FROM:'',TO:''}[point[1]])+dateParts(point[2]).y+({FROM:'-tól',TO:'-ig'}[point[1]]||'');
 const span=/^(BET (.+) AND (.+)|FROM (.+) TO (.+))$/u.exec(v);
 if(span){const a=dateParts(span[2]||span[4]),b=dateParts(span[3]||span[5]);if(a&&b&&a.y<=b.y)return a.y+'–'+b.y;}
 return '';
}
function exportDate(text, fallback=''){
 const val=fold(text), point=dateParts(val);
 if(/^\d{4}-\d{2}-\d{2}$/u.test(val)&&point)
   return point.d+' '+MONTHS[point.m-1]+' '+point.y;
 if(val)return val;
 return /^\d{1,4}$/u.test(fold(fallback))?fold(fallback):'';
}
function extractName(record){
 const n=first(record,'NAME'), raw=fold(txt(n?.v)), slash=/^(.*?)\/([^/]+)\/(.*)$/u.exec(raw);
 const surname=str(n,'SURN')||fold(slash?.[2]),given=str(n,'GIVN')||fold(slash?.[1]), suffix=str(n,'NSFX')||fold(slash?.[3]),prefix=str(n,'NPFX');
 const display=surname?fold([prefix,surname,given,suffix].join(' ')):fold(raw.replace(/\//gu,' '));
 return {name:display,surname,given,namePrefix:prefix,nameSuffix:suffix};
}
function auditedRelations(people,families,personRows){
 const members=new Map(families.map(f=>[f.sourceId,{FAMC:new Set(f.children),FAMS:new Set(f.adults)}]));
 const mismatch=new Set();
 let reciprocal=0;
 for(const p of people){
  const r=personRows.get(p.id);
  for(const role of ['FAMC','FAMS']){
   const declared=new Set(each(r,role).map(n=>n.v.trim()));
   for(const f of declared){if(members.get(f)?.[role].has(p.id))reciprocal++;else mismatch.add([p.id,f,role].join('|'));}
   if(declared.size)for(const [f,assoc] of members)if(assoc[role].has(p.id)&&!declared.has(f))mismatch.add([p.id,f,role].join('|'));
  }
 }
 return {reciprocal,mismatches:[...mismatch]};
}
const P_TAGS=new Set(['NAME','SEX','BIRT','DEAT','OBJE','FAMC','FAMS','RESN']);
const F_TAGS=new Set(['HUSB','WIFE','_PARTNER','CHIL','RESN']);
const N_TAGS=new Set(['NPFX','GIVN','SURN','NSFX','RESN','CONC','CONT']);
const E_TAGS=new Set(['DATE','PLAC','RESN','CONC','CONT']);
const cleanCity=s=>/^[\p{L}][\p{L}\p{M} .’'–-]{0,80}$/u.test(s)&&!/(?:^|\s)(utca|út|házszám|kórház|lakás|emelet)(?:$|\s)/iu.test(s)?s:'';
export function importGEDCOM(text){
 const roots=parseTree(text), people=[], families=[], warnings=[], pRows=new Map(), types=new Set(), media=new Map();
 let portraitRefCount=0, restricted=0, unmatchedPeople=0, unknownRefs=0;
 for(const r of roots){
  if(r.tag==='INDI'&&r.id)pRows.set(r.id,r);
  else if(r.tag==='OBJE'&&r.id)media.set(r.id,r);
  else if(!['FAM','HEAD','TRLR'].includes(r.tag))types.add('0 '+r.tag);
 }
 if(!pRows.size||pRows.size>3000)throw Error('A GEDCOM-fájlban 1 és 3000 közötti személy szükséges.');
 const placeForm=str(first(roots[0],'PLAC'),'FORM');
 const familyPEDI=new Map();
 for(const [id,r] of pRows){
  const born=first(r,'BIRT'), died=first(r,'DEAT'), name=first(r,'NAME'), protectedRecord=!!first(r,'RESN');
  const place=first(born,'PLAC'), shape=str(place,'FORM')||placeForm;
  const ci=shape.split(',').findIndex(v=>/^(city|town|village|municipality|locality|település|város|község|falu)$/iu.test(v.trim()));
  const city=ci<0||first(born,'RESN')||first(place,'RESN')?'':cleanCity(fold(txt(place?.v).split(',')[ci]));
  // Retain names/dates for the admin only when the export did not restrict those fields.
  const signature=protectedRecord||first(name,'RESN')?{name:'',surname:'',given:'',namePrefix:'',nameSuffix:''}:extractName(r);
  const bRaw=protectedRecord||first(born,'RESN')||first(first(born,'DATE'),'RESN')?'':str(born,'DATE');
  const dRaw=protectedRecord||first(died,'RESN')||first(first(died,'DATE'),'RESN')?'':str(died,'DATE');
  const hasDeath=!!(dRaw||/^Y$/iu.test(fold(died?.v)));
  const refs=[];
  if(!protectedRecord)for(const link of each(r,'OBJE')){
   const ref=link.v.trim(), doc=media.get(ref)||link;
   if(XREF.test(ref)&&doc===link){unknownRefs++;continue;}
   if(first(link,'RESN')||first(doc,'RESN'))continue;
   for(const f of each(doc,'FILE')){
    if(first(f,'RESN'))continue;
    const fn=filename(txt(f.v));
    if(fn)refs.push(fn);else unknownRefs++;
   }
  }
  for(const item of each(r,'FAMC')){
   const p=str(item,'PEDI').toLowerCase();
   if(terms.has(p)){const a=familyPEDI.get(item.v.trim())||{};a[id]=p;familyPEDI.set(item.v.trim(),a);}
   else if(p)types.add('FAMC.PEDI');
   if(first(item,'STAT'))types.add('FAMC.STAT');
  }
  if(protectedRecord)restricted++;
  if(refs.length)portraitRefCount++;
  const sex=str(r,'SEX');
  people.push({id,...signature,sex:SEX.test(sex)?sex:'',birthDate:bRaw,deathDate:dRaw,born:dateYear(bRaw),died:dateYear(dRaw),city:protectedRecord?'':city,
   living:!hasDeath,approved:false,consent:false,portrait:'',refs:dedup(refs),...(protectedRecord||first(name,'RESN')?{hiddenSource:true,restricted:true,resn:'confidential'}:{})});
  for(const n of r.nodes)if(!P_TAGS.has(n.tag))types.add('INDI.'+n.tag);
  if(each(r,'NAME').length>1)types.add('INDI.NAME (több névváltozat)');
  if(each(r,'BIRT').length>1||each(r,'DEAT').length>1)types.add('INDI.BIRT/DEAT (több esemény)');
  for(const n of name?.nodes||[])if(!N_TAGS.has(n.tag))types.add('NAME.'+n.tag);
  for(const e of [born,died])for(const n of e?.nodes||[])if(!E_TAGS.has(n.tag))types.add(e.tag+'.'+n.tag);
  if(place?.v&&!city)types.add('BIRT.PLAC (külön városmező vagy formátum nélkül)');
 }
 for(const r of roots.filter(x=>x.tag==='FAM')){
  if(!r.id){types.add('FAM (azonosító nélkül)');continue;}
  if(first(r,'RESN')){types.add('FAM.RESN (korlátozott)');continue;}
  const existing=n=>{const id=n.v.trim();if(pRows.has(id))return id;unmatchedPeople++;return '';};
  const H=each(r,'HUSB').map(existing).filter(Boolean), W=each(r,'WIFE').map(existing).filter(Boolean);
  if(H.length>1||W.length>1)types.add('FAM.HUSB/WIFE (több hivatkozás szerepenként)');
  const adults=dedup([...H,...W,...each(r,'_PARTNER').map(existing).filter(Boolean)]), children=dedup(each(r,'CHIL').map(existing).filter(Boolean));
  const pedigrees=Object.fromEntries(Object.entries(familyPEDI.get(r.id)||{}).filter(([id])=>children.includes(id)));
  families.push({sourceId:r.id,adults,children,roles:{husband:H[0]||null,wife:W[0]||null},...(Object.keys(pedigrees).length?{pedigrees}:{})});
  for(const n of r.nodes)if(!F_TAGS.has(n.tag))types.add('FAM.'+n.tag);
 }
 const document={people,families};
 const audit={...auditDocument(document),...auditedRelations(people,families,pRows),portraitRefCount,restricted,unmatchedPeople,unknownRefs,unsupported:[...types].sort()};
 if(audit.mismatches.length||audit.unmatchedPeople)warnings.push('Nem egyező vagy hiányzó rokoni hivatkozás. A fában csak a jelen lévő, kifejezett FAM-kapcsolatok szerepelnek.');
 if(audit.invalidDates.length||audit.reversedDates.length)warnings.push('Ellenőrizendő dátumok vannak. Ezekből ne számolj pontos életkort.');
 if(types.size)warnings.push('Nem minden GEDCOM-mező kerül a webes fába. Őrizd meg az eredeti fájlt; a visszaexport nem teljes archívummásolat.');
 if(restricted)warnings.push('A forrás által korlátozott személyek adatai nem kerültek át.');
 if(portraitRefCount||unknownRefs)warnings.push('A GEDCOM csak képhivatkozásokat tartalmaz. Az eredeti portréfájlokat külön kell kiválasztani vagy feltölteni.');
 return {document,warnings,audit};
}

export function auditDocument(document){
 if(!document||!Array.isArray(document.people)||!Array.isArray(document.families))throw Error('Hibás családfadokumentum.');
 const ids=new Map(), fIds=new Set(), invalidDates=[], reversedDates=[], invalidLinks=[], childrenOf=new Map();
 let missingBirth=0, missingDeath=0;
 for(const p of document.people){
  if(!p||!XREF.test(p.id||'')||ids.has(p.id))throw Error('Hibás vagy ismétlődő személyazonosító.');
  ids.set(p.id,p);
  for(const [key,fallback] of [['birthDate','born'],['deathDate','died']]){
   const value=exportDate(p[key],p[fallback]);if(value&&!dateYear(value))invalidDates.push({id:p.id,field:key});
  }
  const b=exportDate(p.birthDate,p.born),d=exportDate(p.deathDate,p.died), bb=dateParts(b), dd=dateParts(d);
  const numeric=(p,max)=>p.y*10000+(p.m|| (max?12:1))*100+(p.d||(max?31:1));
  if(!b)missingBirth++;if(p.living===false&&!d)missingDeath++;
  if(bb&&dd&&numeric(bb,false)>numeric(dd,true))reversedDates.push(p.id);
 }
 for(const f of document.families){
  if(!f||!XREF.test(f.sourceId||'')||ids.has(f.sourceId)||fIds.has(f.sourceId))throw Error('Hibás vagy ismétlődő családazonosító.');
  fIds.add(f.sourceId);
  if(!Array.isArray(f.adults)||!Array.isArray(f.children))throw Error('Hibás rokoni kapcsolatlista.');
  for(const id of dedup([...f.adults,...f.children]))if(!ids.has(id))invalidLinks.push({family:f.sourceId,id,reason:'missing'});
  for(const a of dedup(f.adults))for(const b of dedup(f.children))if(ids.has(a)&&ids.has(b)){
   if(!childrenOf.has(a))childrenOf.set(a,new Set());childrenOf.get(a).add(b);
  }
  for(const key of ['husband','wife'])if(f.roles?.[key]&&!f.adults.includes(f.roles[key]))invalidLinks.push({family:f.sourceId,id:f.roles[key],reason:'role'});
 }
 const color=new Map();let cycle=false;
 for(const id of ids.keys())if(!color.has(id)){
  color.set(id,1);const stack=[[id,[...(childrenOf.get(id)||[])][Symbol.iterator]()]];
  while(stack.length){const [p,iter]=stack.at(-1),q=iter.next();
   if(q.done){color.set(p,2);stack.pop();}
   else if(color.get(q.value)===1)cycle=true;
   else if(!color.has(q.value)){color.set(q.value,1);stack.push([q.value,[...(childrenOf.get(q.value)||[])][Symbol.iterator]()]);}
  }
 }
 const errors=[];
 if(cycle)errors.push('Körkörös rokonság: valaki a saját felmenője lenne.');
 if(invalidLinks.length)errors.push('Hiányzó személy vagy hibás családi szerep.');
 if(reversedDates.length)errors.push('A halálozás nem lehet a születés előtt.');
 return {people:ids.size,families:fIds.size,missingBirth,missingDeath,invalidDates,reversedDates,invalidLinks,cycle,errors};
}

export function exportGEDCOM(document){
 const audit=auditDocument(document);
 if(audit.invalidLinks.length||audit.cycle)throw Error('Nem exportálható: hibás vagy körkörös rokoni hivatkozás.');
 const {people,families}=document, lines=[], all=new Map(people.map(p=>[p.id,p]));
 const encoder=new TextEncoder(), text=v=>fold(v).replace(/@/gu,'@@');
 function add(level,tag,value,asText=false){
  const prefix=level+' '+tag;
  const val=asText?text(value):String(value??'');
  if(!val){lines.push(prefix);return;}
  if(/[\x00-\x1f\x7f]/u.test(val))throw Error('A GEDCOM-mező nem tartalmazhat vezérlőkaraktert.');
  let row=prefix+' ',n=encoder.encode(row).length;
  for(const cp of val){
   const b=encoder.encode(cp).length;
   if(n+b>247){lines.push(row);row=(level+1)+' CONC ';n=encoder.encode(row).length;}
   row+=cp;n+=b;
  }
  lines.push(row);
 }
 const from=new Map(), into=new Map();
 function assoc(map,id,f){if(!map.has(id))map.set(id,[]);map.get(id).push(f);}
 for(const f of families){
  for(const id of dedup(f.adults))assoc(from,id,f);
  for(const id of dedup(f.children))assoc(into,id,f);
 }
 add(0,'HEAD');add(1,'SOUR','MULTUNK_ES_JOVONK');add(1,'GEDC');add(2,'VERS','5.5.1');add(2,'FORM','LINEAGE-LINKED');
 add(1,'CHAR','UTF-8');
 for(const p of people){
  add(0,assertId(p.id)+' INDI');
  if(p.hiddenSource||p.restricted||p.resn){add(1,'RESN','confidential');}
  else{
   const sur=fold(p.surname).replace(/\//gu,''), given=fold(p.given).replace(/\//gu,'');
   const prefix=fold(p.namePrefix),suffix=fold(p.nameSuffix);
   if(sur){
    add(1,'NAME',fold([prefix,given,'/'+sur+'/',suffix].join(' ')),true);
    if(prefix)add(2,'NPFX',prefix,true);if(given)add(2,'GIVN',given,true);add(2,'SURN',sur,true);if(suffix)add(2,'NSFX',suffix,true);
   }else if(fold(p.name))add(1,'NAME',fold(p.name).replace(/\//gu,''),true);
   if(/^[MFU]$/u.test(p.sex||''))add(1,'SEX',p.sex);
   const b=exportDate(p.birthDate,p.born),d=exportDate(p.deathDate,p.died),city=cleanCity(fold(p.city));
   if(b||city){
    add(1,'BIRT');if(b)add(2,'DATE',b);
    if(city){add(2,'PLAC',city,true);add(3,'FORM','City');}
   }
   if(d||p.living===false){add(1,'DEAT',d?'':'Y');if(d)add(2,'DATE',d);}
   for(const fn of dedup((p.refs||[]).map(filename).filter(Boolean))){
    add(1,'OBJE');add(2,'FILE',fn,true);
    const ext=fn.split('.').at(-1).toLowerCase();
    add(3,'FORM',({jpg:'jpeg',jpeg:'jpeg',tif:'tiff',tiff:'tiff'})[ext]||ext);
   }
  }
  for(const f of from.get(p.id)||[])add(1,'FAMS',assertId(f.sourceId));
  for(const f of into.get(p.id)||[]){
   add(1,'FAMC',assertId(f.sourceId));
   if(terms.has(f.pedigrees?.[p.id]))add(2,'PEDI',f.pedigrees[p.id]);
  }
 }
 for(const f of families){
  add(0,assertId(f.sourceId)+' FAM');
  const ps=dedup(f.adults);
  const known=f.roles&&('husband' in f.roles||'wife' in f.roles);
  const h=f.roles?.husband||(!known?ps.find(id=>all.get(id).sex==='M'):null);
  const w=f.roles?.wife||(!known?ps.find(id=>all.get(id).sex==='F'):null);
  if(h)add(1,'HUSB',assertId(h));if(w&&w!==h)add(1,'WIFE',assertId(w));
  for(const id of ps)if(id!==h&&id!==w)add(1,'_PARTNER',assertId(id));
  for(const id of dedup(f.children))add(1,'CHIL',assertId(id));
 }
 add(0,'TRLR');
 return lines.join('\r\n')+'\r\n';
}
