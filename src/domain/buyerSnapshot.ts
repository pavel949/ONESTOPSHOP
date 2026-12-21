/** A purchase switch must invalidate outstanding reads, even on A → B → A. */
export function watchPurchase<T>(read:()=>Promise<T>,success:(value:T)=>void,fail:()=>void){
  let current=true
  void read().then(value=>{if(current)success(value)},()=>{if(current)fail()})
  return ()=>{current=false}
}
