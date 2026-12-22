import {useEffect,useRef,useState} from 'react';
import {auth} from '../firebase';

type Destination='phuket'|'bali';
export type EditorialAsset={id:string;filename:string;contentType:string;alt:string;license:string;status:string;scanStatus:string;productionEligible:boolean;downloadUrl:string};
export function EditorialMediaPreview({destination,assetId,alt}:{destination:Destination;assetId:string;alt:string;key?:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let active=true,objectUrl='';const uid=auth.currentUser?.uid,controller=new AbortController();
  void (async()=>{try{const token=await auth.currentUser?.getIdToken();if(!token||auth.currentUser?.uid!==uid)throw Error();
   const response=await fetch(`/api/editorial/lifestyle/${destination}/media/${assetId}/download`,{headers:{Authorization:'Bearer '+token},signal:controller.signal});
   if(!response.ok)throw Error();const blob=await response.blob();if(!active||auth.currentUser?.uid!==uid)return;
   objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
  }catch{if(active)setError('Защищённый предпросмотр недоступен');}})();
  return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[destination,assetId]);
 return error?<p role="alert">{error}</p>:url?<img src={url} alt={alt} className="max-w-full max-h-96 object-contain"/>:<p>Загружаем защищённый предпросмотр…</p>;
}
export default function LifestyleMediaDesk({destination,onInsert,onAccessDenied}:{destination:Destination;onAccessDenied?:()=>void;onInsert?:(media:any)=>void}){
 const uid=useRef(auth.currentUser?.uid),active=useRef(true);
 const [assets,setAssets]=useState<EditorialAsset[]>([]),[file,setFile]=useState<File|null>(null),[alt,setAlt]=useState(''),[license,setLicense]=useState(''),[rights,setRights]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const base=`/api/editorial/lifestyle/${destination}/media`;
 const valid=()=>active.current&&auth.currentUser?.uid===uid.current;
 async function request(path:string,options:RequestInit={}){
  const token=await auth.currentUser?.getIdToken();if(!valid()||!token)throw Error('Редакционная сессия изменилась');
  const response=await fetch(path,{...options,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}});
  if(!valid())throw Error('Редакционная сессия изменилась');
  let data:any={};try{data=await response.json();}catch{}
  if(!response.ok){if(response.status===401||response.status===403){setAssets([]);setPreview(null);onAccessDenied?.();}throw Error(data.error||'Медиатека доступна только в локальном эмуляторе');}return data;
 }
 async function load(){try{const data=await request(base);if(valid())setAssets(data.assets||data.media||[]);}catch(e){if(valid())setMessage((e as Error).message);}}
 useEffect(()=>{active.current=true;void load();return()=>{active.current=false;};},[]);
 async function upload(){if(!file||!rights)return;setBusy(true);setMessage('');try{
  if(file.size>5*1024*1024)throw Error('Максимальный размер файла — 5 МБ');
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Файл не прочитан'));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);});
  await request(base,{method:'POST',body:JSON.stringify({filename:file.name,contentType:file.type,base64,alt,license,rightsConfirmed:rights})});
  if(valid()){await load();setMessage('Файл сохранён в карантине. Публикация заблокирована до доверенной проверки.');}
 }catch(e){if(valid())setMessage((e as Error).message);}finally{if(valid())setBusy(false);}}
 async function approve(asset:EditorialAsset){try{await request(base+'/'+asset.id+'/approve',{method:'POST',body:JSON.stringify({rightsConfirmed:true})});await load();if(valid())setMessage('Права подтверждены для staging. Файл остаётся непроверенным и непубличным.');}catch(e){if(valid())setMessage((e as Error).message);}}
 async function download(asset:EditorialAsset){try{const token=await auth.currentUser?.getIdToken();const response=await fetch(base+'/'+asset.id+'/download',{headers:{Authorization:'Bearer '+token}});if(!response.ok||!valid())throw Error('Скачивание запрещено');const blob=await response.blob();if(!valid())return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=asset.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(valid())setMessage((e as Error).message);}}
 return <section aria-label="Редакционная медиатека" className="border rounded p-4 my-4 break-words"><h2 className="text-xl">Медиатека</h2>
 <p>Закрытый модуль эмулятора. Файлы изолированы, антивирусная проверка не подключена. Загрузка не разрешает публичную публикацию.</p>
 <label className="block my-3">Файл медиа<input aria-label="Файл медиа" className="block max-w-full" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
 <label className="block my-3">Описание медиа<input className="border p-3 w-full" value={alt} onChange={e=>setAlt(e.target.value)}/></label>
 <label className="block my-3">Лицензия медиа<input className="border p-3 w-full" value={license} onChange={e=>setLicense(e.target.value)}/></label>
 <label className="flex gap-2 my-3"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>Права на файл подтверждены</label>
 <button className="border p-3 min-h-11" disabled={busy||!file||!alt||!license||!rights} onClick={()=>void upload()}>Загрузить в карантин</button><p role="status">{message}</p>
 <div className="grid md:grid-cols-2 gap-4 my-4">{assets.map(asset=><article className="border p-3" data-testid={'media-asset-'+asset.id} key={asset.id}><h3>{asset.filename}</h3><p>{asset.alt} · {asset.license}</p><p>{asset.status} · {asset.scanStatus} · публикация закрыта</p><div className="flex flex-wrap gap-2 my-3"><button className="border p-3" onClick={()=>setPreview(preview===asset.id?null:asset.id)}>Предпросмотр медиа</button><button className="border p-3" onClick={()=>void download(asset)}>Скачать файл</button><button className="border p-3" onClick={()=>void approve(asset)}>Одобрить для staging</button>{onInsert&&<button className="border p-3" onClick={()=>onInsert({kind:asset.contentType==='application/pdf'?'pdf':'image',assetId:asset.id,url:asset.downloadUrl||base+'/'+asset.id+'/download',alt:asset.alt,license:asset.license})}>Добавить в материал</button>}</div>{preview===asset.id&&(asset.contentType==='application/pdf'?<p>PDF выдаётся только защищённым скачиванием, без встроенного просмотра.</p>:<EditorialMediaPreview destination={destination} assetId={asset.id} alt={asset.alt}/>)}</article>)}</div>
 </section>;
}
