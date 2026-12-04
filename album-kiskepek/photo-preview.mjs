export const previewName=path=>path+'.webp';
export async function makePreview(blob){
 const url=URL.createObjectURL(blob);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Érvénytelen fénykép.');
  const c=document.createElement('canvas');
  for(const [side,q] of [[480,.81],[360,.74],[240,.65]]){
   const ratio=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));
   c.width=Math.max(1,Math.round(ratio*img.naturalWidth));c.height=Math.max(1,Math.round(ratio*img.naturalHeight));
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   const p=await new Promise(ok=>c.toBlob(ok,'image/webp',q));
   if(p?.type==='image/webp'&&p.size<=98304)return p;
  }
  throw Error('A kiskép nem fért bele a mérethatárba.');
 }finally{URL.revokeObjectURL(url);}
}
export async function writePreview(bucket,path,original){
 const image=await makePreview(original);
 const {error}=await bucket.upload(previewName(path),image,{contentType:'image/webp',upsert:false});
 if(error)throw error;
 return image.size;
}
export async function fillMissingPreviews({source,previews,folders,active=()=>true,progress=()=>{}}){
 const counts={already:0,created:0,failed:0};
 async function list(bucket,folder){
  const files=[];
  for(let offset=0;active();offset+=100){
   const {data,error}=await bucket.list(folder,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
   if(error)throw error;
   files.push(...(data||[]).filter(f=>f.id&&typeof f.name==='string'&&!f.name.includes('/')));
   if((data||[]).length<100)break;
  }
  return files;
 }
 for(const folder of new Set(folders)){
  if(!active())break;
  if(!/^\d{4}(?:-\d{1,3})?$/.test(folder))throw Error('Érvénytelen albummappa.');
  const images=(await list(source,folder)).filter(f=>/\.(jpe?g|png|gif|webp|avif|bmp|heic|heif|tiff?)$/i.test(f.name));
  const existing=new Set((await list(previews,folder)).map(f=>f.name));
  for(const image of images){
   if(!active())break;
   const path=folder+'/'+image.name;
   if(existing.has(previewName(image.name)))counts.already++;
   else{
    try{
     const {data,error}=await source.download(path);
     if(!active())break;
     if(error||!data)throw error||Error('Az eredeti hiányzik.');
     await writePreview(previews,path,data);
     counts.created++;
    }catch{counts.failed++;}
   }
   if(active())progress({...counts,folder});
  }
 }
 return counts;
}
