import React from 'react'
import {lifestyleArticleUrl,lifestyleRank,type LifestyleArticle} from '../domain/lifestyle'
import {useLanguage} from '../i18n'

export function usePublishedArticles(dest:string){
 const {lang,t}=useLanguage()
 const locale=lang==='ru'?'ru':'en'
 const [articles,setArticles]=React.useState<LifestyleArticle[]>([])
 React.useEffect(()=>{
  const controller=new AbortController()
  // A single public feed per market, with local matching as the visitor types.
  const timer=window.setTimeout(async()=>{
   try{
    const response=await fetch('/api/lifestyle/'+dest+'/articles',{signal:controller.signal})
    if(!response.ok)return
    const data=await response.json()
    if(!Array.isArray(data.articles)||controller.signal.aborted)return
    setArticles(data.articles.filter((a:LifestyleArticle)=>a?.destination===dest&&a.locale===locale&&a.status==='published'&&
      typeof a.slug==='string'&&/^[a-z0-9-]+$/.test(a.slug)&&typeof a.title==='string'&&typeof a.summary==='string'&&typeof a.body==='string'))
   }catch{/* The magazine link stays available when its feed is offline. */}
  },200)
  return ()=>{window.clearTimeout(timer);controller.abort()}
 },[dest,locale])
 return articles.filter(a=>a.destination===dest&&a.locale===locale)
}

export function LifestyleSuggestions({dest,query,href}:{dest:string;query:string;href:string}){
 const {t}=useLanguage()
 const articles=usePublishedArticles(dest)
 const matches=articles.filter(a=>lifestyleRank(a.title+' '+a.summary+' '+a.body,query)>0)
  .sort((a,b)=>lifestyleRank(b.title,query)-lifestyleRank(a.title,query)).slice(0,3)
 return <section className="mt-2 bg-white border border-line rounded-xl px-3 break-words">
 {matches.length>0&&<h2 className="pt-3 font-semibold">Lifestyle</h2>}
 {matches.map(a=><a key={a.slug} href={lifestyleArticleUrl(a)} className="block min-h-12 py-3 border-b border-line hover:underline">{a.title}</a>)}
 <a href={href} className="block min-h-12 py-3 text-brand font-semibold">{t('Искать в журнале Lifestyle','Search Lifestyle magazine')} · {query} →</a>
 </section>
}
