import React from 'react'
import {lifestyleArticleUrl,lifestyleRank,type LifestyleArticle} from '../domain/lifestyle'
import {useLanguage} from '../i18n'

type Feed = {key:string; state:'loading'|'ready'|'error'; articles:LifestyleArticle[]}

export function usePublishedArticles(dest:string, limit=8, filters=''){
 const {lang}=useLanguage()
 const key='/api/lifestyle/'+dest+'/articles?'+new URLSearchParams({lang,limit:String(limit)})+(filters?'&'+filters:'')
 const [feed,setFeed]=React.useState<Feed>({key,state:'loading',articles:[]})
 React.useEffect(()=>{
  const controller=new AbortController()
  const load=async()=>{
   try{
    const response=await fetch(key,{signal:controller.signal})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!Array.isArray(data.articles))throw Error()
    const now=Date.now()
    const articles=data.articles.filter((a:LifestyleArticle)=>a?.destination===dest&&a.locale===lang&&a.status==='published'&&
      typeof a.slug==='string'&&/^[a-z0-9-]+$/.test(a.slug)&&typeof a.title==='string'&&typeof a.summary==='string'&&typeof a.body==='string'&&
      (!a.expiresAt||Date.parse(a.expiresAt)>now)&&(!a.publishAt||Date.parse(a.publishAt)<=now)&&!a.eventPast)
    if(!controller.signal.aborted)setFeed({key,state:'ready',articles})
   }catch{
    if(!controller.signal.aborted)setFeed({key,state:'error',articles:[]})
   }
  }
  const timer=window.setTimeout(load,200)
  return ()=>{window.clearTimeout(timer);controller.abort()}
 },[dest,key,lang])
 return feed.key===key?feed:{key,state:'loading' as const,articles:[]}
}

export function LifestyleSuggestions({dest,query,href}:{dest:string;query:string;href:string}){
 const {t}=useLanguage()
 // Match recent stories locally. Only an explicit magazine search sends the query.
 const {articles}=usePublishedArticles(dest,200)
 const matches=articles.map(a=>({article:a,score:lifestyleRank([a.title,a.summary,a.area,a.venue,a.body].join(' '),query)+lifestyleRank(a.title,query)}))
  .filter(item=>item.score>0).sort((a,b)=>b.score-a.score).slice(0,3)
 return <section className="mt-2 bg-white border border-line rounded-ctl px-3 break-words">
 {matches.length>0&&<h2 className="pt-3 font-semibold">Lifestyle</h2>}
 {matches.map(({article:a})=><a key={a.slug} href={lifestyleArticleUrl(a)} className="block min-h-12 py-3 border-b border-line hover:underline">{a.title}</a>)}
 <a href={href} className="block min-h-12 py-3 text-brand font-semibold">{t('Искать в журнале','Search Lifestyle magazine')} · {query} →</a>
 </section>
}
