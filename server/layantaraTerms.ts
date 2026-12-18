import type {Firestore} from 'firebase-admin/firestore'
import {LAYANTARA_TERMS_ID,readLayantaraTerms,type LayantaraTerms,type Markup} from '../src/domain/layantaraTerms'

// The markup and the rate windows are operator data in commercialTerms (see src/domain/layantaraTerms.ts).
// Without valid terms the markup is null and every guest price is "price on request"; no built-in markup is used.
let cached:{at:number;terms?:LayantaraTerms}|undefined

export async function loadLayantaraTerms(db:Firestore|null,now=Date.now()):Promise<LayantaraTerms|undefined>{
 if(cached&&now-cached.at<60000)return cached.terms
 let terms:LayantaraTerms|undefined
 try{
  const snap=db?await db.collection('commercialTerms').doc(LAYANTARA_TERMS_ID).get():undefined
  terms=snap?.exists?readLayantaraTerms(snap.get('terms')):undefined
 }catch(error){
  console.warn('Layantara terms unavailable:',(error as Error).message)
  terms=undefined
 }
 cached={at:now,terms}
 return terms
}
export function forgetLayantaraTerms(){cached=undefined}

/** Guest markup for quoting: null means price on request. */
export async function layantaraMarkup(db:Firestore|null):Promise<Markup>{
 return (await loadLayantaraTerms(db))?.markupPercent??null
}
