function known(v){return typeof v==="string"&&v.trim().length>0&&!/^(unknown|unconfirmed|not confirmed|не подтверждено|не получены|запрошено)$/i.test(v.trim())}

function googleMap(v){return typeof v==="string"&&/^https:\/\/(?:maps\.app\.goo\.gl\/|maps\.google\.com(?:\/|\?|$)|(?:www\.)?google\.com\/maps(?:\/|\?|$))[^\s]*$/i.test(v)&&!/[\\\r\n]/.test(v)}

function number(v){return typeof v==="number"&&Number.isFinite(v)}

function assessCatalogueDraft(d,policy){
 const missing=[],check=(ok,k)=>{if(!ok)missing.push(k)};
 check(known(d?.id),"id");check(known(d?.supplierId),"supplierId");check(Number.isSafeInteger(d?.version)&&d.version>0,"version");check(typeof d?.digest==="string"&&/^[a-f0-9]{64}$/.test(d.digest),"digest");
 check(known(d?.category),"category");for(const lang of ["en","ru"]){check(known(d?.title?.[lang]),"title."+lang);check(known(d?.description?.[lang]),"description."+lang)}
 check(known(d?.supplierContact),"supplierContact");check(Array.isArray(d?.evidence)&&d.evidence.length>0&&d.evidence.every(e=>known(e?.field)&&known(e?.sourceId)&&(known(e?.verifiedAt)||known(e?.observedAt))),"evidence");
 check(d?.sourceState!=="observed"&&Array.isArray(d?.evidence)&&d.evidence.every(e=>known(e?.verifiedAt)&&!known(e?.observedAt)),"evidence.verified");
 const l=d?.location;
 if(l?.mode==="fixed"){check(known(l.address),"location.address");check(googleMap(l.mapsUrl),"location.mapsUrl");check((number(l.lat)&&number(l.lng)&&Math.abs(l.lat)<=90&&Math.abs(l.lng)<=180)||known(l.placeId),"location.position");check(l.status==="verified","location.status")}
 else if(l?.mode==="mobile"){check(known(l.serviceArea),"location.serviceArea");check(l.status==="verified","location.status");check(l.address==null&&l.lat==null&&l.lng==null,"location.noInventedAddress")}
 else if(l?.mode==="online")check(l.status==="verified","location.status");else missing.push("location.mode");
 check(Array.isArray(d?.tariffs)&&d.tariffs.length>0,"tariffs");
 const seen=new Set();for(const [i,t] of (Array.isArray(d?.tariffs)?d.tariffs:[]).entries()){const p=`tariffs.${i}.`;check(known(t?.id)&&!seen.has(t.id),p+"id");seen.add(t?.id);check(number(t?.amount)&&t.amount>=0&&(t.amount>0||t.priceKind==="free"),p+"amount");check(typeof t?.currency==="string"&&/^[A-Z]{3}$/.test(t.currency),p+"currency");check(known(t?.unit),p+"unit");check(t?.status==="confirmed",p+"status");check(known(t?.taxes),p+"taxes");check(known(t?.validity),p+"validity")}
 const c=d?.commercial;check(["commission","net","none","not_applicable"].includes(c?.model),"commercial.model");check(c?.status==="confirmed","commercial.status");
 if(c?.model==="commission"){check(number(c.percent)&&c.percent>0&&c.percent<=100,"commercial.percent");check(known(c.base),"commercial.base");check(known(c.settlement),"commercial.settlement")}
 if(c?.model==="net"){check(known(c.netTerms),"commercial.netTerms");check(known(c.settlement),"commercial.settlement")}
 if(c?.model==="none")check(c.percent===0,"commercial.percent");if(c?.model==="not_applicable")check(known(c.reason),"commercial.reason");
 check(["supplier","operator"].includes(c?.paymentRecipient),"commercial.paymentRecipient");check(Array.isArray(c?.paymentMethods)&&c.paymentMethods.length>0&&c.paymentMethods.every(known),"commercial.paymentMethods");
 for(const k of ["deposit","paymentTiming","cancellation","refund","validity"])check(known(c?.[k]),"commercial."+k);
 check(d?.safety?.status==="verified"||(d?.safety?.status==="not_applicable"&&known(d.safety.reason)),"safety");check(known(d?.fulfilment),"fulfilment");
 // Category requirements are provided by the trusted server, not supplier input.
 check(policy?.category===d?.category&&Array.isArray(policy?.requiredFields),"category.schema");
 for(const k of Array.isArray(policy?.requiredFields)?policy.requiredFields:[])check(known(d?.attributes?.[k]),"attributes."+k);
 const channels={};for(const ch of ["oss","myuno"]){const blockers=[...missing],r=d?.rights?.[ch];if(r?.status!=="approved"||!known(r?.sourceId))blockers.push("rights."+ch);if(d?.review?.[ch]?.status!=="approved"||d.review[ch].version!==d.version)blockers.push("review."+ch);channels[ch]={eligibleForSeparatePublicationReview:blockers.length===0,blockers}}
 return {missing,channels};
}

function planCatalogueDraft(d,current,policy){const assessment=assessCatalogueDraft(d,policy);if(assessment.missing.some(k=>["id","supplierId","version","digest","evidence"].includes(k)))return {action:"invalid",assessment};if(current){if(current.id!==d.id||current.supplierId!==d.supplierId)return {action:"conflict",assessment};if(current.version>d.version)return {action:"stale",assessment};if(current.version===d.version)return {action:current.digest===d.digest?"noop":"conflict",assessment};if(current.published===true)return {action:"stage_revision",assessment,publicationAllowed:false}}return {action:"upsert_private_draft",assessment,publicationAllowed:false}}

export { assessCatalogueDraft, planCatalogueDraft };
