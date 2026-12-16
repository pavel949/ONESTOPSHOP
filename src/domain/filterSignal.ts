// Compare values locally. Only the count and a fixed event class leave the device.
export function filterSignal(before:URLSearchParams,after:URLSearchParams,keys:readonly string[]){
 const changed=keys.filter(k=>before.get(k)!==after.get(k))
 if(!changed.length)return
 const kind=changed.every(k=>!after.get(k))?'clear':changed.includes('q')?'search':changed.includes('sort')?'sort':'refine'
 return {kind,value:keys.filter(k=>after.get(k)).length}
}
