import {photos,photoCodes} from '../data/photos';
import {BrushCleaning,Wrench,PlaneLanding,BookOpenCheck,Scale,GraduationCap,BriefcaseBusiness,Drama,Utensils,Flower2,MountainSnow,FlagTriangleRight,Waves,Compass,HeartPulse,Gift,KeyRound,HardHat,Building2,MapPinned,Boxes,Plane,ShieldCheck,type LucideIcon} from 'lucide-react';

const glyphs:Record<string,LucideIcon>={home:BrushCleaning,repairs:Wrench,travel:PlaneLanding,visas:BookOpenCheck,law:Scale,family:GraduationCap,business:BriefcaseBusiness,shows_events:Drama,food_culture:Utensils,wellness_nature:Flower2,nature:MountainSnow,golf:FlagTriangleRight,diving:Waves,developers:HardHat,resale:KeyRound,new_builds:Building2,all:Boxes,arrival_everyday:Plane,family_kids:GraduationCap,events_celebrations:Gift,relocation_pmzh:MapPinned,health_safety:HeartPulse,legal_property_protection:ShieldCheck,business_finance:BriefcaseBusiness,};
const tones=[
  ['#d6f3eb','#14635b','#80c9b3','#ffac56'],
  ['#ffe9d1','#8e402a','#f2ad83','#e66448'],
  ['#dfeafd','#27497c','#94bce6','#ed8652'],
  ['#efe5fb','#5b4488','#c0a6df','#ffac63'],
];
const colors:Record<string,number>={cars:2,bikes:1,travel:0,visas:3,home:2,law:1,sea_programs:2,islands:0};
export const artwork=[...photoCodes,'flowers','cars','bikes','islands','sea_programs','rent_short','rent_long','buy',...Object.keys(glyphs)];

function Illustration({id,accent,shade}:{id:string;accent:string;shade:string}){
  const wheel=(x:number)=><g><circle cx={x} cy="40" r="6" fill="currentColor"/><circle cx={x} cy="40" r="3" fill="white"/></g>;
  switch(id){
    case 'cars':return <>
      <path d="M7 38v-6q0-4 5-5l6-10q2-3 6-3h14q3 0 5 3l7 10 7 2q3 1 3 5v6H7Z" fill={accent}/>
      <path d="M17 27l6-9h8v9zm18 0v-9h5l6 9z" fill="white"/>
      <path d="M8 33h5m41 0h5m-29-2h2" stroke="white" strokeWidth="3"/>
      {wheel(19)}{wheel(48)}</>;
    case 'bikes':return <>
      {wheel(14)}{wheel(51)}
      <path d="M7 36q3-12 17-11l5 9h9l6-11-3-8h6l6 16q-7-1-10 9H26Q23 30 7 36Z" fill={accent}/>
      <path d="M8 25q1-5 5-5l14 1v5z" fill="currentColor"/>
      <path d="M43 15l-5-5h-5m10 7h7" fill="none"/><circle cx="50" cy="17" r="4" fill="white"/></>;
    case 'sea_programs':return <>
      <path d="M31 5L11 33h20zm5 6v22h15z" fill="white"/><path d="M36 11v22h15zM6 36h52l-11 9H15z" fill={accent}/>
      <path d="M6 47q6-4 12 0t12 0t12 0t12 0" fill="none"/></>;
    case 'rent_short':case 'islands':return <>
      <path d="M5 44q24-12 54 0" fill={accent}/><path d="M21 41q11-14 5-25" strokeWidth="4" fill="none"/>
      <path d="M26 17Q10 7 6 24l14-5-8 12q10-1 15-11l11 11-5-12 15 4Q44 10 30 14L38 6Q27 3 26 17Z" fill={shade}/>
      <path d="M35 38h18m-12-5h14" stroke="white"/></>;
    case 'rent_long':case 'buy':return <>
      <path d="M13 24v20h38V24L32 9Z" fill="white"/><path d="M7 24L32 5l25 19-4 5-21-16-21 16Z" fill={accent}/>
      <path d="M21 44V29h10v15m6-14h8v7h-8z" fill={shade}/></>;
    default:{
      const Glyph=Object.hasOwn(glyphs,id)?glyphs[id]:Compass;
      return <><circle cx="32" cy="27" r="20" fill="white" stroke="none"/><Glyph x="16" y="11" width="32" height="32" strokeWidth={1.6}/></>;
    }
  }
}
export function CategoryArt({id,small=false,drawn=false}:{id:string;small?:boolean;drawn?:boolean}){
  const photo=drawn?null:photoCodes.includes(id)?id:Object.hasOwn(photos,id)?photos[id]:null;
  if(photo)return <span aria-hidden className={small?'inline-block shrink-0 w-10 h-9 rounded-ctl overflow-hidden align-middle mr-1':'block w-full mb-1.5 aspect-[3/2] rounded-card overflow-hidden'}><img src={'/demo/'+photo+'.webp'} loading="lazy" alt="" className="w-full h-full object-cover"/></span>;
  const [sky,ink,shade,accent]=tones[Object.hasOwn(colors,id)?colors[id]:Array.from(id).reduce((n,ch)=>n+ch.charCodeAt(0),0)%4];
  return <span aria-hidden className={small?'inline-block shrink-0 w-10 h-9 rounded-ctl overflow-hidden':'block w-full mb-1.5 aspect-[3/2] rounded-card overflow-hidden'} style={{backgroundColor:sky,color:ink}}>
    <svg viewBox="0 0 100 60" preserveAspectRatio={drawn?'xMidYMid slice':undefined} className="block h-full w-full" fill="none">
      <circle cx="73" cy="17" r="10" fill="#fff" opacity=".82"/>
      <path d="M-80 46Q0 22 45 45T180 21V64H-80Z" fill={shade} opacity=".55"/>
      <path d="M-80 60Q25 69 69 48T180 52V65H-80Z" fill={shade}/>
      <ellipse cx="50" cy="51" rx="25" ry="3" fill={ink} opacity=".15"/>
      <path d="M15 12v8m-4-4h8M86 32v6m-3-3h6" stroke={ink} opacity=".55" strokeLinecap="round"/>
      <g transform="translate(18 3)" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><Illustration id={id} accent={accent} shade={shade}/></g>
    </svg>
  </span>
}
