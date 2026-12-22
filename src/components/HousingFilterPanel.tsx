import {useEffect,useRef,useState,type ReactNode} from 'react'
import {useLanguage} from '../i18n'

export function HousingFilterPanel({open,close,id,children,reset,total}:{open:boolean;close:()=>void;id:string;children:ReactNode;reset?:()=>void;total?:number}){
 const {t}=useLanguage()
 const [phone,setPhone]=useState(()=>typeof window!=='undefined'&&!!window.matchMedia?.('(max-width:639px)').matches)
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
   const query=window.matchMedia('(max-width:639px)')
   const check=()=>setPhone(query.matches)
   query.addEventListener('change',check)
   return ()=>query.removeEventListener('change',check)
 },[])
 useEffect(()=>{
   const dialog=ref.current
   if(!phone||!open||!dialog)return
   const previous=document.body.style.overflow
   dialog.showModal()
   document.body.style.overflow='hidden'
   return ()=>{dialog.close();document.body.style.overflow=previous}
 },[phone,open])
 if(!phone)return <div id={id}>{children}</div>
 return <dialog ref={ref} id={id} aria-labelledby={id+'-heading'} onCancel={close}
   className="m-0 w-full max-w-none h-dvh max-h-none bg-white text-ink overflow-hidden">
   {open&&<div className="flex flex-col h-full">
     <header className="flex items-center justify-between border-b border-line px-4 py-2">
       <h2 id={id+'-heading'} className="font-semibold text-lg">{t('Фильтры','Filters')}</h2>
       <button type="button" onClick={close} className="min-h-11 text-brand">{t('Готово','Done')}</button>
     </header>
     <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4 [&_input]:text-base [&_select]:text-base">{children}</div>
     <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center gap-3">
       {reset&&<button type="button" onClick={reset} className="text-brand underline min-h-11">{t('Сбросить','Reset')}</button>}
       <button type="button" onClick={close} className="flex-1 bg-brand text-white rounded-ctl font-semibold min-h-12">
         <span aria-live="polite" aria-atomic="true">{t('К результатам','View results')}{total!==undefined&&' · '+total}</span>
       </button>
     </div>
   </div>}
 </dialog>
}
