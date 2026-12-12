set -eu
test "${FIRESTORE_EMULATOR_HOST:-}" = 127.0.0.1:8080
tmp=$(mktemp ./audit-XXXXXX.mts)
trap 'unlink "$tmp"' EXIT
{
sed -n '1,14p' tests/rules.test.ts
echo "import type {QueryConstraint, QueryDocumentSnapshot} from 'firebase/firestore'"
echo 'const env=await initializeTestEnvironment({projectId:"demo-onestop",firestore:{rules:readFileSync("firestore.rules","utf8"),host:"127.0.0.1",port:8080}});try{'
sed -n '/^  const user = (uid: string).*example.com.*firestore();/,$p' tests/rules.test.ts | head -1
sed -n '393,399p' tests/rules.test.ts
cat <<'JS'
const db=env.unauthenticatedContext().firestore()
const project={id:'prop_ext',destinationId:'phuket',title:'Synthetic',propertyClass:'condo',dealModes:['buy_resale'],area:'Kata',ownershipType:'freehold',ownerId:'developer1',approvalStatus:'approved',legal:{rentalLicense:'residential_only'}}
await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'properties','prop_ext'),project)})
const seller=user('seller1'), reviewer=user('developer1')
const read=async()=>console.log('public area', (await getDocs(query(collection(db,'properties','prop_ext','listings'),where('approvalStatus','==','approved')))).docs.map(d=>d.data().areaSqm))
await setDoc(ref(seller),listing()); await read()
for(const area of [40,41]){
if(area===41){await updateDoc(ref(seller),{areaSqm:area,approvalStatus:'pending',updatedAt:serverTimestamp()});await read()}
await updateDoc(ref(reviewer),{approvalStatus:'approved',updatedAt:serverTimestamp()});await read()
}
JS
sed -n '/^const CATALOG_PAGE_SIZE/,/^export async function fetchStays/{/^export async function fetchStays/!p;}' src/services/firestoreService.ts
cat <<'JS'
let n=1
for(const target of [100,1000,2001,10000]){
await env.withSecurityRulesDisabled(async ctx=>{const c=ctx.firestore();while(n<target){let b=writeBatch(c);for(let j=0;j<400&&n<target;j++,n++){const id='sample'+String(n).padStart(5,'0');b.set(doc(c,'properties',id),{...project,id,title:id})}await b.commit()}})
const start=Date.now(), rows=await fetchListed('properties')
assert.equal(rows.length,target)
assert.equal(new Set(rows.map(row=>row.id)).size,target)
assert.ok(rows.some(row=>row.id==='sample'+String(target-1).padStart(5,'0')))
console.log({target,returned:rows.length,ms:Date.now()-start})
}
}finally{await env.cleanup()}
JS
} >"$tmp"
node --import tsx "$tmp"
