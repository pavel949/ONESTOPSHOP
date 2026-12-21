import React from 'react';
import { ArrowRight, ArrowUpRight, ChevronRight, MapPin, MessagesSquare, House, Compass, KeyRound, LifeBuoy, CalendarDays, BriefcaseBusiness, Building2 } from 'lucide-react';
import { aboutCopy, aboutHref, isLegal, legalLinks, linkedIn, type AboutId, type AboutLang } from '../domain/about';
import { companyFacts, legalCopy } from '../domain/legalCopy';
import type { AboutTarget } from '../domain/aboutCopy';
import { customerHref, supplierHref } from '../domain/invite';
import { monthly } from '../domain/marketHubs';
import { resortId } from '../domain/resortSearch';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import type { Locale } from '../locales';
import { safetyUrl } from './Safety';

const primary = 'min-h-11 inline-flex items-center justify-center gap-2 rounded-card bg-brand hover:bg-brand-hover px-4 py-3 font-semibold text-white';
const secondary = 'min-h-11 inline-flex items-center justify-center gap-2 rounded-card border border-line bg-white px-4 py-3 font-semibold text-brand hover:border-brand';
const link = 'inline-flex items-center gap-1 text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-current min-h-11 font-semibold';
const section = 'text-2xl tracking-tight font-bold text-ink sm:text-3xl';
const reading = 'text-body leading-relaxed max-w-[69ch]';
const icons = {stays: House, experiences:Compass, monthly:CalendarDays, services:BriefcaseBusiness, investments:KeyRound, relocation:LifeBuoy};

import { HomeTrust } from './HomeTrust';
export { HomeTrust };

// Pure markup. Both the server and the hydrated application expose the same answers and links.
export function AboutContent({page,lang,locale=lang}: {page:AboutId,lang:AboutLang,locale?:Locale}) {
  const c=aboutCopy[lang];
  const {about,how,team,founder,trust,links}=c;
  const item=c[page];
  const ru=lang==='ru';
  const go=(id:AboutId)=>aboutHref(id,locale);
  const browse=(target:AboutTarget)=>target==='relocation' ? '/?'+new URLSearchParams({tab:'relocation',dest:'phuket',lang:locale}) : customerHref('phuket',locale,target==='monthly'?monthly:target);
  const home='/?'+new URLSearchParams({tab:'home',dest:'phuket',lang:locale});
  const contact=buildAdminWhatsAppUrl(ru?'Здравствуйте. Мне нужна помощь команды myUNO на Пхукете.':'Hello, I would like help from the myUNO team in Phuket.');
  const management=buildAdminWhatsAppUrl(ru?'Здравствуйте. Хочу обсудить управление квартирой на Пхукете.':'Hello, I would like to discuss management of a condominium in Phuket.');
  const resort='/?'+new URLSearchParams({tab:'stays',dest:'phuket',view:'projects',project:resortId,lang:locale});
  const crumbs:AboutId[]=page==='founder'?['about','team']:page==='team'||page==='trust'?['about']:[];
  const profile=<a className={link} rel="me noopener noreferrer" target="_blank" href={linkedIn}>{links.linkedin}<ArrowUpRight size={16} aria-hidden/></a>;
  const contactLink=<a className={secondary} href={contact}><MessagesSquare size={18} aria-hidden/>{links.contact}</a>;
  const explore=<a className={primary} href={home}>{links.explore}<ArrowRight aria-hidden size={18}/></a>;
  const tasks=page==='about'?about.opportunities:how.journeys;
  const legal=isLegal(page);
  return <article lang={lang} data-information={page} className="mx-auto max-w-6xl pb-6 text-base text-ink [overflow-wrap:anywhere] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-brand [&_a:focus-visible]:outline-offset-4 [&_[id]]:scroll-mt-32">
    <nav aria-label={ru?'Путь по сайту':'Breadcrumbs'} className="flex items-center flex-wrap gap-x-2 text-sm text-muted mb-3">
      <a href={home} className="min-h-11 inline-flex items-center hover:underline">{links.home}</a>
      {crumbs.map(id=><React.Fragment key={id}><ChevronRight aria-hidden size={14}/><a className="min-h-11 inline-flex items-center hover:underline" href={go(id)}>{c[id].label}</a></React.Fragment>)}
      <ChevronRight aria-hidden size={14}/><span aria-current="page" className="text-brand font-semibold">{item.label}</span>
    </nav>
    <header className="rounded-sheet bg-brand-50 p-5 sm:p-9 lg:p-12 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-center gap-12">
      <div>
        <p className="flex flex-wrap items-center gap-x-2 text-brand font-semibold text-sm mb-4"><MapPin size={16} aria-hidden/>{ru?'Пхукет, Таиланд':'Phuket, Thailand'} · myUNO</p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-[1.1] tracking-tight text-balance">{item.heading}</h1>
        {page==='about'&&<p className="mt-4 text-lg text-brand font-semibold">{about.supporting}</p>}
      </div>
      <div className="mt-5 lg:mt-0">
        <p className={reading+' sm:text-lg'}>{item.intro}</p>
        <div className="mt-5 flex gap-3 flex-wrap text-sm">
          {page==='about'&&<>{explore}<a href={go('how')} className={secondary}>{how.label}</a></>}
          {page==='how'&&<>{explore}<a href={go('trust')} className={secondary}>{trust.label}</a></>}
          {page==='founder'&&profile}
          {page==='team'&&contactLink}
          {page==='trust'&&<>{contactLink}<a href={safetyUrl(locale)} className={secondary}>{links.safety}</a></>}
          {legal&&<p className="text-muted">{links.updated}</p>}
        </div>
      </div>
    </header>
    <div className="mt-8 sm:mt-12 space-y-10 sm:space-y-14">
      {page==='about'&&<>
        <nav className="flex gap-x-6 flex-wrap text-sm" aria-label={ru?'На странице':'On this page'}>
          <a className={link} href="#our-story">{about.storyTitle}</a>
          <a className={link} href="#mission">{about.missionTitle}</a>
          <a className={link} href={go('team')}>{links.team}</a>
          <a className={link} href={go('trust')}>{trust.label}</a>
        </nav>
        <section id="our-story" tabIndex={-1} className="grid md:grid-cols-[1fr_2fr] gap-4"><h2 className={section}>{about.storyTitle}</h2>
          <div className="space-y-4">{about.story.map(p=><p className={reading} key={p}>{p}</p>)}</div>
        </section>
        <section id="mission" tabIndex={-1} className="rounded-card px-6 py-8 bg-brand text-white sm:p-10">
          <h2 className="text-sm font-semibold mb-3">{about.missionTitle}</h2>
          <p className="text-xl sm:text-2xl leading-snug tracking-tight font-medium max-w-[55ch]">{about.mission}</p>
        </section>
        <section><h2 className={section}>{about.principlesTitle}</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-2">{about.principles.map(p=><div key={p.heading} className="border-t border-line pt-4">
            <h3 className="text-lg font-bold mb-2">{p.heading}</h3><p className={reading}>{p.text}</p>
          </div>)}</div>
        </section>
      </>}
      {page==='how'&&<section className="grid md:grid-cols-[1fr_2fr] gap-4">
        <h2 className={section}>{how.label}</h2>
        <ol className="divide-y divide-line">{how.steps.map((text,index)=><li key={text} className="flex gap-4 py-4 first:pt-0">
          <span aria-hidden className="bg-mist text-brand font-bold grid place-items-center rounded-full shrink-0 size-9">{index+1}</span><p className={reading}>{text}</p>
        </li>)}</ol>
      </section>}
      {(page==='about'||page==='how')&&<section className="grid gap-4 md:grid-cols-[1fr_2fr]">
        <h2 className={section}>{page==='about'?about.opportunitiesTitle:how.journeysTitle}</h2>
        <div className="divide-y divide-line">{tasks.map(({target,heading,text})=>{
          const Icon=icons[target];
          return <a key={target} href={browse(target)} className="group flex items-start gap-3 sm:gap-5 py-5 first:pt-0">
            <Icon aria-hidden className="text-brand shrink-0 mt-1" size={21}/>
            <div className="flex-1"><h3 className="font-bold text-lg text-brand group-hover:underline">{heading}</h3><p className={reading}>{text}</p></div>
            <ArrowRight aria-hidden className="text-brand shrink-0 mt-1" size={18}/>
          </a>})}</div>
      </section>}
      {page==='about'&&<section className="border-t border-line pt-7">
        <h2 className={section}>{team.label}</h2>
        <p className={reading+' mt-3'}>{team.intro}</p>
        <div className="grid sm:grid-cols-3 gap-3 mt-5">{team.people.map(p=><a className="block rounded-card bg-mist p-5 hover:bg-wash" key={p.id}
          href={p.id==='pavel'?go('founder'):go('team')+(p.id==='olga'?'#olga':'#resort')}>
          <h3 className="font-bold text-brand">{p.name} <ArrowRight className="inline" aria-hidden size={16}/></h3><p className="mt-2 text-sm text-body">{p.role}</p></a>)}</div>
      </section>}
      {page==='team'&&team.people.map(p=><section key={p.id} id={p.id==='reyaa'?'resort':p.id} tabIndex={-1} className="grid md:grid-cols-[1fr_2fr] gap-4 border-b border-line pb-7">
        <div><h2 className={section}>{p.name}</h2><p className="mt-2 text-brand font-medium">{p.role}</p></div>
        <div><p className={reading}>{p.text} {p.detail}</p><div className="mt-3 flex flex-wrap gap-x-5">
          {p.id==='pavel'?<><a className={link} href={go('founder')}>{links.founder} →</a>{profile}</>:p.id==='olga'?
            <a className={link} href={management}>{links.management} · WhatsApp <ArrowUpRight size={15} aria-hidden/></a>:
            <a className={link} href={resort}>{links.layantara} →</a>}
        </div></div>
      </section>)}
      {page==='founder'&&<section className="mx-auto max-w-[68ch] space-y-5">
        <h2 className={section}>{founder.subheading}</h2>
        {founder.paragraphs.map(p=><p key={p} className={reading}>{p}</p>)}
        <div className="flex flex-wrap gap-3 text-sm pt-1"><a className={primary} href={browse('investments')}>{links.property}<ArrowRight aria-hidden size={18}/></a>{contactLink}</div>
        <a className={link} href={go('team')}>{links.team} →</a>
      </section>}
      {page==='trust'&&<div className="divide-y divide-line">{trust.topics.map(p=><section key={p.heading} className="grid py-6 gap-3 md:grid-cols-[1fr_1.4fr] first:pt-0">
        <h2 className="text-xl font-bold">{p.heading}</h2><p className={reading}>{p.text}</p></section>)}</div>}
      {page==='company'&&<section className="grid gap-4 md:grid-cols-[1fr_2fr]">
        <h2 className={section}>{ru?'Регистрационные данные':'Registration'}</h2>
        <dl className="divide-y divide-line">{companyFacts(lang).map(([term,value])=><div key={term} className="grid gap-1 py-3 first:pt-0 sm:grid-cols-[14rem_1fr]">
          <dt className="text-muted text-sm">{term}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
      </section>}
      {legal&&<div className="divide-y divide-line">{legalCopy[lang][page as typeof legalLinks[number]].map(p=><section key={p.heading} className="grid py-6 gap-3 md:grid-cols-[1fr_2fr] first:pt-0">
        <h2 className="text-xl font-bold">{p.heading}</h2><div className="space-y-3">{p.text.map(t=><p key={t} className={reading}>{t}</p>)}</div></section>)}</div>}
      {page==='about'&&<section className="p-6 bg-mist rounded-card">
        <h2 className={section}>{about.closingTitle}</h2><p className={reading+' mt-3'}>{about.closing}</p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">{explore}{contactLink}</div>
      </section>}
      {(page==='how'||page==='about')&&<section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
        <h2 className="inline-flex gap-2 font-semibold items-center"><Building2 aria-hidden size={21}/>{ru?'Собственникам и управляющим компаниям':'Owners and property managers'}</h2>
        <div className="flex flex-wrap gap-x-5 text-sm">
          <a className={link} href={supplierHref('phuket',locale,'stays')}>{ru?'Разместить жильё':'List a property'} →</a>
          <a className={link} href={supplierHref('phuket',locale,'managed')}>{ru?'Подключить объекты УК':'List a managed portfolio'} →</a>
        </div>
      </section>}
      {page!=='about'&&<nav aria-label="myUNO" className="border-t border-line pt-4 flex flex-wrap gap-x-6 text-sm">
        {(legal?[...legalLinks,'about'] as const:['about','how','team','trust'] as const).filter(id=>id!==page).map(id=><a key={id} href={go(id)} className={link}>{id==='about'?links.about:c[id].label}</a>)}
      </nav>}
    </div>
  </article>
}
