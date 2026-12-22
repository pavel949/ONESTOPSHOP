// Both search surfaces resolve this independently managed resort to the same calendar.
export const resortId = 'layantara-villa-resort';
const normalize = (value:string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const names = ['layantara','layan tara','лаянтара','лоянтара','лайантара','лайянтара','лаентара','лаян тара','лайентара'];
const areas = ['bang tao','bangtao','layan','thep krasattri','thalang','банг тао','бангтао','лаян','таланг'];
export function resortMatch(value:string) {
  const q=normalize(value);
  if(q.length<2)return 0;
  if(names.some(n=>n.startsWith(q)))return 3;
  const words=q.split(' ');
  const aliases=names.join(' ')+' '+areas.join(' ')+' villa villas resort hotel pool вилла виллы виллу отель курорт резорт бассейн';
  if(!words.every(w=>aliases.split(' ').some(a=>a.startsWith(w))))return 0;
  return names.some(n=>(' '+q+' ').includes(' '+n+' '))?3:1;
}
