import { useEffect, useRef } from 'react';
import { ArrowRight, ChevronRight, Compass, Home, MapPin, PlaneLanding, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { goals, makeVisit, visitTarget, type Goal, type Visit, type Task } from '../domain/visit';

export function StartVisit({resume, open}: {resume:boolean, open:()=>void}) {
  const {t}=useLanguage();
  return <div className="flex justify-center mt-2">
    <button type="button" data-plan aria-haspopup="dialog" onClick={open} className="text-brand font-semibold text-sm inline-flex gap-2 items-center rounded-full py-2 px-3 min-h-11 hover:bg-mist">
      <Compass size={17}/>{resume ? t('Мой план','My plan') : t('С чего начать? Подобрать варианты','Not sure where to start? Help me choose')}<ChevronRight size={16}/>
    </button>
  </div>;
}

export function VisitPlanner({destination,visit,setVisit,close,pick,quiz,help}:{
  destination:string, visit:Visit|null, setVisit:(v:Visit|null)=>void,
  close:()=>void, pick:(task:Task)=>void, quiz:()=>void, help:()=>void,
}) {
  const {t}=useLanguage();
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const scroll=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{el.close(); document.body.style.overflow=scroll};
  },[]);
  useEffect(()=>{ heading.current?.focus() },[visit]);
  const choices = {
    arrival:[t('Приезжаю на отдых','Arriving for a holiday'),PlaneLanding],
    explore:[t('Ищу, чем заняться','Finding things to do'),Compass],
    settle:[t('Переезжаю или уже живу здесь','Moving or living here'),MapPin],
    invest:[t('Хочу купить жильё','Buying a home'),Home],
  } as const;
  function label(task: Task){
    if(task==='schools')return t('Школы и помощь семьям','Schools and family support');
    if(task==='banking')return t('Помощь с банковскими вопросами','Banking support');
    if(task==='host')return t('Разместить жильё','List a property');
    const n=visitTarget(task)!;
    return t(n[2],n[3]);
  }
  const row='flex gap-3 items-center text-left w-full rounded-xl min-h-14 border border-line px-3 py-3 font-semibold hover:bg-mist hover:border-brand';
  return <dialog ref={dialog} data-visit aria-labelledby="visit-title" onCancel={close} className="m-auto max-h-[90dvh] w-[min(94vw,480px)] bg-white text-ink rounded-3xl shadow-xl p-5 sm:p-6 backdrop:bg-black/45">
    <header className="flex items-center justify-between gap-2 text-brand text-sm font-semibold">
      <span>{destination}</span>
      <button type="button" className="min-h-11 min-w-11 grid place-items-center hover:bg-mist rounded-full" aria-label={t('Закрыть','Close')} onClick={close}><X size={20}/></button>
    </header>
    <h2 className="font-bold text-2xl outline-none" id="visit-title" tabIndex={-1} ref={heading}>
      {visit ? t('С чего начать','Your next steps') : t('Что вы планируете?','What brings you here?')}
    </h2>
    <p className="my-3 text-sm text-muted">{visit
      ? t('Откройте любой раздел. Вернуться к плану можно с главной страницы.','Open any section. Return to your plan from the home page.')
      : t('Выберите цель и сразу посмотрите варианты. Вход не нужен.','Choose a goal to start exploring. No sign-in needed.')}</p>
    <div className="space-y-2">
      {visit ? visit.tasks.map(task=>
        <button type="button" data-step={task} key={task} className={row} onClick={()=>pick(task)}>
          <span>{label(task)}
            {task==='monthly' && visit.monthlyUsd && <span className="block text-sm font-normal text-muted">{t('До','Up to')} {visit.monthlyUsd} USD</span>}
          </span>
          <ChevronRight size={18} className="ml-auto shrink-0 text-brand"/>
        </button>) : (Object.keys(goals) as Goal[]).map(goal=>{
          const [title,Icon]=choices[goal];
          return <button type="button" key={goal} data-goal={goal} className={row} onClick={()=>setVisit(makeVisit(goal))}>
            <Icon size={21} className="text-brand shrink-0"/>{title}<ArrowRight size={18} className="ml-auto text-brand shrink-0"/>
          </button>
        })}
    </div>
    <div className="flex justify-between flex-wrap gap-x-4 text-sm text-brand font-semibold mt-3">
      <button type="button" className="min-h-11 hover:underline text-left" onClick={()=>visit?setVisit(null):quiz()}>
        {visit?t('Выбрать другую цель','Change goal'):t('Составить подробный план','Customize my plan')}
      </button>
      <button type="button" className="min-h-11 hover:underline" onClick={help}>{t('Помощь и безопасность','Help and safety')} →</button>
    </div>
  </dialog>
}
