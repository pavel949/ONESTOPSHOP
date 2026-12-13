import {BrushCleaning,Wrench,CarFront,PlaneLanding,BookOpenCheck,Scale,GraduationCap,BriefcaseBusiness,Sailboat,Drama,Utensils,Flower2,MountainSnow,FlagTriangleRight,Waves,Palmtree,Compass,type LucideIcon} from 'lucide-react';
const glyphs:Record<string,LucideIcon>={home:BrushCleaning,repairs:Wrench,cars:CarFront,travel:PlaneLanding,visas:BookOpenCheck,law:Scale,family:GraduationCap,business:BriefcaseBusiness,sea_programs:Sailboat,shows_events:Drama,food_culture:Utensils,wellness_nature:Flower2,nature:MountainSnow,golf:FlagTriangleRight,diving:Waves,islands:Palmtree};
const palette=[['#E1F1EA','#13534E','#94CDBA'],['#FAE9D8','#863D28','#F2B492'],['#E3EBF9','#25426E','#93AFDE'],['#F5E8F2','#643F67','#D4AACA']];
export function CategoryArt({id}:{id:string}){
  const Glyph=glyphs[id]??Compass;
  const [sky,ink,hill]=palette[Array.from(id).reduce((n,ch)=>n+ch.charCodeAt(0),0)%palette.length];
  return <span aria-hidden className="relative mb-2 grid h-16 place-items-center overflow-hidden rounded-xl" style={{backgroundColor:sky,color:ink}}>
    <svg viewBox="0 0 116 64" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice">
      <circle cx="84" cy="17" r="10" fill="#fff" opacity=".82"/>
      <path d="M0 46Q26 27 58 48T116 35V64H0Z" fill={hill} opacity=".6"/>
      <path d="M0 54Q35 68 69 50T116 52V64H0Z" fill={hill}/>
      <path d="M22 13v10m-5-5h10M93 36v6m-3-3h6" stroke={ink} opacity=".55" strokeLinecap="round"/>
    </svg>
    <Glyph className="relative" size={34} strokeWidth={1.7} fill="none"/>
  </span>
}
