import {useEffect,useState} from 'react';
import {APIProvider,Map,AdvancedMarker,InfoWindow,useMap} from '@vis.gl/react-google-maps';
import {useMapsApiKey} from '../services/mapsKey';
import {type Item,type Destination,type Language} from '../domain/edition';
// Article-level coordinates (main) first; event-level coordinates are the older shape.
const point=(i:Item)=>i.article?.coordinates||i.article?.event?.coordinates;
import {safeLifestyleUrl} from '../domain/lifestyle';

function Fit({items}:{items:Item[]}){
  const map=useMap();
  const key=items.map(i=>i.key+JSON.stringify(point(i))).join('|');
  useEffect(()=>{
    if(!map||!items.length)return;
    const bounds=new google.maps.LatLngBounds();
    items.forEach(i=>bounds.extend(point(i)!));
    if(items.length===1){map.setCenter(point(items[0])!);map.setZoom(14);}
    else map.fitBounds(bounds,48);
  },[map,key]);
  return null;
}
export default function LifestyleEventMap({items,destination,locale}:{items:Item[];destination:Destination;locale:Language}){
  const t=(ru:string,en:string)=>locale==='ru'?ru:en;
  const key=useMapsApiKey();
  const [error,setError]=useState(false),[ready,setReady]=useState(false),[selected,select]=useState<string|null>(null);
  const points=items.filter(i=>point(i));
  const current=points.find(i=>i.key===selected);
  useEffect(()=>{
    if(!key||ready||error)return;
    const timer=setTimeout(()=>setError(true),10000);
    return ()=>clearTimeout(timer);
  },[key,ready,error]);
  return <section className="rounded-card border border-line p-3 mb-4 space-y-3" aria-label={t('Карта событий','Event map')}>
    {key&&!error&&points.length>0?<div className="h-80 rounded-ctl overflow-hidden">
      <APIProvider apiKey={key} language={locale} region={destination==='phuket'?'TH':'ID'} onError={()=>setError(true)}>
        <Map mapId="DEMO_MAP_ID" defaultCenter={point(points[0])!} defaultZoom={12} onTilesLoaded={()=>setReady(true)} gestureHandling="cooperative" streetViewControl={false} mapTypeControl={false}>
          <Fit items={points}/>
          {points.map(i=><AdvancedMarker key={i.key} position={point(i)!} title={i.title} onClick={()=>select(i.key)}/>)}
          {current&&<InfoWindow position={point(current)!} onCloseClick={()=>select(null)}>
            <a className="text-brand font-semibold" href={current.href}>{current.title}</a>
          </InfoWindow>}
        </Map>
      </APIProvider>
    </div>:<p role="status" className="text-sm text-muted">{points.length?t('Карта недоступна. Используйте ссылки на места.','Map unavailable. Use the venue links.'):t('У событий пока нет подтверждённых координат.','No verified event coordinates yet.')}</p>}
    {items.length>points.length&&<p className="text-sm text-muted">{t('На карте только события с подтверждёнными координатами.','Only events with verified coordinates appear on the map.')}</p>}
    <ul className="grid gap-2 sm:grid-cols-2">{items.filter(i=>i.article?.mapUrl&&safeLifestyleUrl(i.article.mapUrl)).map(i=><li key={i.key}><a className="ed-link min-h-11" target="_blank" rel="noopener noreferrer" href={i.article!.mapUrl}>{i.title}</a></li>)}</ul>
  </section>;
}
