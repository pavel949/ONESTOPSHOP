import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useLanguage} from '../i18n';

// Keep queries in memory only. History gets an opaque key so opening the same
// market again starts fresh, while Back restores that particular result list.
type Snapshot = {scope:string; filters:unknown; pages:Record<string,number>; y:number};
const snapshots=new Map<string,Snapshot>();
// Six fills whole rows in the three-column grid. Guide cards stand four across, so they come in eights.
export const FIRST_PAGE=6;
const pageOf=(group:string)=>group==='guide'?8:FIRST_PAGE;
// One or two leftovers are shown at once: a button that reveals a single card only costs a tap.
export const shownCount=(limit:number,total:number)=>total-limit<=2?total:limit;

export function useMarketResults<T>(scope:string, filters:T, restore:(v:T)=>void) {
  const {t}=useLanguage();
  const criteria=JSON.stringify([scope,filters]);
  const [state,set]=useState<{criteria:string;pages:Record<string,number>}>({criteria,pages:{}});
  const pages=state.criteria===criteria?state.pages:{};
  const latest=useRef({scope,filters,pages});
  useLayoutEffect(()=>{latest.current={scope,filters,pages}});
  useEffect(()=>{
    if(state.criteria!==criteria)set({criteria,pages:{}});
  },[criteria]);

  useEffect(()=>{
    const key=history.state?.marketResultKey;
    const previous=key&&snapshots.get(key);
    if(previous?.scope===scope){
      restore(previous.filters as T);
      set({criteria:JSON.stringify([scope,previous.filters]),pages:previous.pages});
    }
    let disconnect=()=>{};
    const frame=requestAnimationFrame(()=>{
      const id=crypto.randomUUID?.()??Date.now()+'-'+Math.random();
      history.replaceState({...history.state,marketResultKey:id},'',location.href);
      const save=()=>{
        if(latest.current.scope!==scope||history.state?.marketResultKey!==id)return;
        snapshots.set(id,{...latest.current,y:window.scrollY});
        if(snapshots.size>20)snapshots.delete(snapshots.keys().next().value!);
      };
      const y=previous?.scope===scope?previous.y:0;
      const observer=new ResizeObserver(reposition);
      let timeout=0, retry=0;
      function stop(){
        observer.disconnect();
        clearTimeout(timeout);
        cancelAnimationFrame(retry);
        for(const event of ['touchstart','pointerdown','wheel','keydown'])window.removeEventListener(event,stop);
      }
      function reposition(){
        window.scrollTo({top:y,behavior:'instant'});
        if(window.scrollY>=y-1 && retry)stop();
      }
      if(y>0){
        observer.observe(document.body);
        for(const event of ['touchstart','pointerdown','wheel','keydown'])window.addEventListener(event,stop,{passive:true});
        timeout=window.setTimeout(stop,3000);
        retry=requestAnimationFrame(reposition);
      }
      save();
      // Capture before another tab's click handler can scroll the page to top.
      window.addEventListener('click',save,true);
      window.addEventListener('scroll',save,{passive:true});
      disconnect=()=>{
        stop();
        window.removeEventListener('click',save,true);
        window.removeEventListener('scroll',save);
      };
    });
    return ()=>{cancelAnimationFrame(frame);disconnect()};
  },[scope]);

  function visible<R>(group:string,rows:R[]){
    return rows.slice(0,shownCount(pages[group]??pageOf(group),rows.length));
  }
  function more(group:string,total:number){
    const count=shownCount(pages[group]??pageOf(group),total);
    if(total<=count)return null;
    return <button type="button" className="mt-4 w-full min-h-12 rounded-full border border-line text-sm font-semibold text-brand hover:bg-brand-50"
      onClick={()=>set({criteria,pages:{...pages,[group]:count+pageOf(group)}})}>
      {t('Показать ещё','Show more')} · {t('Осталось','Remaining')} {total-count}
    </button>;
  }
  return {visible,more};
}
