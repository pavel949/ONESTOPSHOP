#!/usr/bin/env bash
set -Eeuo pipefail
trap 'echo "Stopped at line $LINENO. Check the error above. Do not share credentials." >&2' ERR
cd "$(dirname "${BASH_SOURCE[0]}")/.."
p=gen-lang-client-0840393886
r=asia-southeast1
svc=onestopshop
job=layantara-import
clock=layantara-every-15m
sa=oss-runtime@$p.iam.gserviceaccount.com
reader=layantara-sheets@$p.iam.gserviceaccount.com
timer=layantara-clock@$p.iam.gserviceaccount.com
g(){ gcloud --quiet --project="$p" "$@"; }
run(){ g run "$@" --region="$r"; }
stop(){ echo "$*" >&2; exit 1; }
release=63cb95723981aad943437a1e404c7b97cdba71c5
if ! git cat-file -e "$release^{commit}" 2>/dev/null; then
  git fetch --no-tags https://github.com/pavel949/ONESTOPSHOP.git "$release"
fi
git cat-file -e "$release^{commit}" || stop 'Missing release'
git diff --quiet HEAD -- || stop 'Local changes found.'
[[ $(g projects describe "$p" --format='value(projectNumber)') == 393591625742 ]] || stop 'Wrong project'
db=$(node -p 'require("./firebase.target.json").firestore.database')
[[ $(g firestore databases describe --database="$db" --format='value(locationId)') == "$r" ]] || stop 'Wrong database region'
g iam service-accounts describe "$reader" >/dev/null
installerDir=$PWD/scripts
work=$(mktemp -d)
git archive "$release" | tar -x -C "$work"
cd "$work"
storageLocation=''
if [[ ${1:-} == --create-storage=asia-southeast1 ]]; then
  [[ ${2:-} == --finish ]] || stop 'Use --create-storage=asia-southeast1 only with --finish --public'
  storageLocation=asia-southeast1
  shift
fi
finish=false
resume=false
if [[ ${1:-} == --finish ]]; then
  [[ $# == 2 && $2 == --public ]] || stop 'Expected --finish --public'
  finish=true
  resume=true
  shift
fi
if [[ ${1:-} == --resume ]]; then resume=true; shift; fi
if [[ $# -gt 1 || ( $# -eq 1 && $1 != --public ) ]]; then stop 'Usage: [--resume] [--public]'; fi
if $resume; then
  echo 'Resuming with the deployed service. Skipping build and IAM setup.'
  opts=()
else
echo '1/5 Building a clean local copy'
npm ci --no-audit --no-fund
npm run build
stage=$(mktemp -d)
OSS_STAGE="$stage" node scripts/publish104.mjs --check
node_modules/.bin/esbuild scripts/syncLayantara.ts --bundle --packages=external --platform=node --format=cjs --define:import.meta.env='{}' --outfile="$stage/dist/sync.cjs"
echo '2/5 Configuring Cloud Run and keyless access'
g services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com iamcredentials.googleapis.com sheets.googleapis.com cloudscheduler.googleapis.com iam.googleapis.com
for account in oss-runtime layantara-clock; do
  g iam service-accounts describe "$account@$p.iam.gserviceaccount.com" >/dev/null 2>&1 || g iam service-accounts create "$account"
done
grant(){ g projects add-iam-policy-binding "$p" --member="serviceAccount:$1" --role="roles/$2" --condition=None >/dev/null; }
builder=$(g builds get-default-service-account --region="$r" | tail -1)
builder=${builder##*/}
[[ $builder == *@*.gserviceaccount.com ]] || stop 'Unknown build account'
grant "$builder" run.builder
grant "$sa" datastore.user
g services enable identitytoolkit.googleapis.com secretmanager.googleapis.com
role=ossResortAuthLookup
if ! g iam roles describe "$role" >/dev/null 2>&1; then
  g iam roles create "$role" --title="OSS resort account lookup" --permissions=firebaseauth.users.get --stage=GA
fi
[[ $(g iam roles describe "$role" --format='value(includedPermissions)') == firebaseauth.users.get ]] || stop "Check runtime role"
g projects add-iam-policy-binding "$p" --member="serviceAccount:$sa" --role="projects/$p/roles/$role" --condition=None >/dev/null
bindings=()
for key in BREVO_API_KEY RESORT_MAIL_FROM RESORT_TELEGRAM_TOKEN RESORT_TELEGRAM_CHAT; do
  if g secrets versions describe latest --secret="$key" --format='value(state)' 2>/dev/null | grep -qx ENABLED; then
    g secrets add-iam-policy-binding "$key" --member="serviceAccount:$sa" --role=roles/secretmanager.secretAccessor >/dev/null
    bindings+=("$key=$key:latest")
    echo "Using Secret Manager: $key"
  else
    echo "Not configured: $key"
  fi
done
opts=()
if (( ${#bindings[@]} )); then opts=("--update-secrets=$(IFS=,;echo "${bindings[*]}")"); fi
g iam service-accounts add-iam-policy-binding "$reader" --member="serviceAccount:$sa" --role=roles/iam.serviceAccountTokenCreator >/dev/null
fi
services=$(run services list --format=json)
if jq -e --arg s "$svc" 'any(.[]; .metadata.name==$s)' <<<"$services" >/dev/null; then
  jq -e --arg s "$svc" 'any(.[]; .metadata.name==$s and .metadata.labels.layantara=="direct")' <<<"$services" >/dev/null || stop 'Unmanaged service exists'
fi
jobs=$(run jobs list --format=json)
jq -e --arg j "$job" 'all(.[]; .metadata.name!=$j or .metadata.labels.layantara=="direct")' <<<"$jobs" >/dev/null || stop 'Unmanaged job exists'
if $resume; then
  run services describe "$svc" --format=json | jq -e --arg sa "$sa" '.metadata.labels.layantara=="direct" and .spec.template.spec.serviceAccountName==$sa' >/dev/null || stop "Missing managed service or unexpected runtime identity"
  url=$(run services describe "$svc" --format='value(status.url)')
  [[ $url =~ ^https://[a-z0-9.-]+\.run\.app$ ]] || stop 'Missing service URL'
  # Reuse only notification secret bindings already configured for this service.
  bindings=$(run services describe "$svc" --format=json | jq -r '[.spec.template.spec.containers[0].env[]? | select(.name=="BREVO_API_KEY" or .name=="RESORT_MAIL_FROM" or .name=="RESORT_TELEGRAM_TOKEN" or .name=="RESORT_TELEGRAM_CHAT") | select(.valueFrom.secretKeyRef.name==.name) | .name+"="+.name+":"+.valueFrom.secretKeyRef.key] | join(",")')
  if [[ -n $bindings ]]; then opts=("--update-secrets=$bindings"); fi
else
echo '3/5 Deploying private service'
envs="LAYANTARA_READER=$reader,LAYANTARA_ENABLED=true,LAYANTARA_CRM_SYNC=false,ALLOW_SIMULATED_PAYMENTS=false"
run deploy "$svc" "${opts[@]}" --source="$stage" --service-account="$sa" --no-allow-unauthenticated --min-instances=1 --max-instances=5 --memory=1Gi --update-labels=layantara=direct --update-env-vars="$envs"
url=$(run services describe "$svc" --format='value(status.url)')
[[ $url =~ ^https://[a-z0-9.-]+\.run\.app$ ]] || stop 'Missing service URL'
run services update "$svc" --update-env-vars="APP_URL=$url"
fi
image=$(run revisions describe "$(run services describe "$svc" --format='value(status.latestReadyRevisionName)')" --format='value(status.imageDigest)')
[[ $image == *@sha256:* ]] || stop 'Missing image digest'
echo '4/5 Verifying private calendar and rate lookup'
token=$(gcloud auth print-identity-token)
api(){ printf 'X-Serverless-Authorization: Bearer %s\n' "$token" | curl -fsS -H @- --max-time 75 -H 'Content-Type: application/json' -d "$2" "$url/api/layantara/$1"; }
api calendar '{}' > "$work/calendar.json"
jq -e '(.units|length)==39 and (.dates|length)>=5 and any(.units[].nights[];type=="number" and .>0)' calendar.json >/dev/null || stop 'Calendar check failed'
api search "$(jq -c '{from:.dates[0],until:.dates[4]}' calendar.json)" | jq -e '.options|type=="array"' >/dev/null
unset token
if $finish; then
  [[ $(g scheduler jobs describe "$clock" --location="$r" --format='value(state)') == ENABLED ]] || stop 'Scheduler is not enabled'
else
echo '5/5 First import and 15-minute schedule'
run jobs deploy "$job" "${opts[@]}" --image="$image" --service-account="$sa" --command=node --args=dist/sync.cjs,--apply --set-env-vars="LAYANTARA_ENABLED=true,LAYANTARA_READER=$reader,LAYANTARA_CRM_SYNC=true" --labels=layantara=direct --tasks=1 --max-retries=0 --task-timeout=540s --memory=1Gi
run jobs execute "$job" --wait
run jobs add-iam-policy-binding "$job" --member="serviceAccount:$timer" --role=roles/run.invoker >/dev/null
uri="https://run.googleapis.com/v2/projects/$p/locations/$r/jobs/$job:run"
mode=create
if existing=$(g scheduler jobs describe "$clock" --location="$r" --format='value(httpTarget.uri)' 2>/dev/null); then
  [[ $existing == "$uri" ]] || stop 'Different scheduled task already exists'
  mode=update
fi
g scheduler jobs "$mode" http "$clock" --location="$r" --schedule='*/15 * * * *' --time-zone=Asia/Bangkok --uri="$uri" --http-method=POST --message-body='{}' --oauth-service-account-email="$timer" >/dev/null
[[ $(g scheduler jobs describe "$clock" --location="$r" --format='value(state)') == ENABLED ]] || stop 'Scheduler not enabled'
echo "LAYANTARA OK | 39 villas | first CRM import completed | every 15 minutes | private $url"
fi
if [[ ${1:-} == --public ]]; then
  g services enable firebaserules.googleapis.com
  if $finish; then
    cp "$installerDir/finish-layantara.mjs" scripts/
    g services enable firebasestorage.googleapis.com
    STORAGE_LOCATION="$storageLocation" CLOUD_URL="$url" node scripts/finish-layantara.mjs
  fi
  CLOUD_URL="$url" node --input-type=module <<'NODE'
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const config=JSON.parse(readFileSync('firebase-applet-config.json','utf8'));
const base='projects/'+config.projectId;
assert.equal(config.projectId,'gen-lang-client-0840393886');
const headers={Authorization:'Bearer '+execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim()};
async function api(path) {
  assert.ok(path.startsWith(base+'/'));
  const response=await fetch('https://firebaserules.googleapis.com/v1/'+path,{headers});
  if(!response.ok)throw Error('Cannot check '+path+' ('+response.status+')');
  return response.json();
}
for(const [name,file] of [['cloud.firestore/'+config.firestoreDatabaseId,'firestore.rules'],['firebase.storage/'+config.storageBucket,'storage.rules']]){
  const {rulesetName}=await api(base+'/releases/'+name);
  const {source}=await api(rulesetName);
  if(source.files.length!==1||source.files[0].content!==readFileSync(file,'utf8'))throw Error('Review and publish matching '+file+' before opening public access');
}
const auth=await fetch('https://identitytoolkit.googleapis.com/admin/v2/'+base+'/config',{headers:{...headers,'X-Goog-User-Project':config.projectId},redirect:'error'});
if(!auth.ok)throw Error('Cannot check Firebase Authentication configuration');
const host=new URL(process.env.CLOUD_URL).hostname;
if(!(await auth.json()).authorizedDomains?.includes(host))throw Error('Add '+host+' to Firebase Authentication authorized domains before publication');
NODE
  run services add-iam-policy-binding "$svc" --member=allUsers --role=roles/run.invoker >/dev/null
  if ! curl -fsS --max-time 75 -H 'Content-Type: application/json' -d '{}' "$url/api/layantara/calendar" | jq -e '(.units|length)==39' >/dev/null; then
    run services remove-iam-policy-binding "$svc" --member=allUsers --role=roles/run.invoker >/dev/null
    stop 'Public calendar failed; removed public binding.'
  fi
  echo "Layantara | $url/?tab=stays&project=layantara-villa-resort&lang=ru"
fi
