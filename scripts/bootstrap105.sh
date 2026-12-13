#!/usr/bin/env bash
# Run from a trusted checkout in Google Cloud Shell. No changes by default.
set -euo pipefail
cd "$(dirname "$0")/.."
project=gen-lang-client-0840393886
repo=pavel949/ONESTOPSHOP
service=onestopshop
pool=oss-actions
db=$(node -p 'require("./firebase-applet-config.json").firestoreDatabaseId')
node -e 'const f=require("./firebase-applet-config.json");if(f.projectId!==process.argv[1]||f.firestoreDatabaseId!==require("./firebase.target.json").firestore.database)process.exit(1)' "$project"
echo "Project $project / Firestore $db / Cloud Run $service / GitHub $repo"
if [[ ${1:-} == --plan ]]; then
  echo 'Plan only: verify database, configure federation, isolated identities, signing secret and private initial service.'
  exit 0
fi
cloud(){ gcloud --project="$project" "$@"; }
number=$(cloud projects describe "$project" --format='value(projectNumber)')
location=$(cloud firestore databases describe --database="$db" --format='value(locationId)')
services=$(cloud run services list)
echo "Firestore location $location"
echo "$services"
[[ ${1:-} == --apply ]] || exit 0
region=${2:?Specify the confirmed Cloud Run region}
[[ $region =~ ^[a-z]+-[a-z]+[0-9]+$ && -n $number && -n $location ]]
[[ $(gh api "repos/$repo" --jq .id) == 1491377609 ]]
[[ $(gh api "repos/$repo/actions/variables/OSS_AUTO_RELEASE" --jq .value 2>/dev/null || true) != true ]]
gh api "repos/$repo/actions/variables" --silent
[[ $(gh api "repos/$repo/commits/main" --jq .sha) == "$(git rev-parse HEAD)" ]]
[[ -z $(git status --porcelain --untracked-files=no) ]]
[[ -z $(cloud run services list --format='value(metadata.name)') ]] || { echo 'Existing service found. Inspect before proceeding.'; exit 1; }
npm install --no-audit --no-fund
npm run lint
npm run build
node scripts/launch85.mjs --template
node --test tests/release.test.mjs
cloud services enable cloudbuild.googleapis.com artifactregistry.googleapis.com firebaserules.googleapis.com iamcredentials.googleapis.com sts.googleapis.com secretmanager.googleapis.com iam.googleapis.com
runtime=oss-runtime@$project.iam.gserviceaccount.com
publisher=oss-release@$project.iam.gserviceaccount.com
for account in oss-runtime oss-release; do
  cloud iam service-accounts describe "$account@$project.iam.gserviceaccount.com" >/dev/null 2>&1 || cloud iam service-accounts create "$account"
done
grant(){ cloud projects add-iam-policy-binding "$project" --member="serviceAccount:$1" --role="roles/$2" --condition=None --quiet >/dev/null; }
grant "$runtime" datastore.user
grant "$publisher" run.sourceDeveloper
grant "$publisher" serviceusage.serviceUsageConsumer
role=ossRulesRelease
permissions=firebaserules.releases.get,firebaserules.releases.update,firebaserules.rulesets.create,firebaserules.rulesets.get
if ! cloud iam roles describe "$role" >/dev/null 2>&1; then
  cloud iam roles create "$role" --title="OneStopShop rules release" --permissions="$permissions" --stage=GA
fi
cloud projects add-iam-policy-binding "$project" --member="serviceAccount:$publisher" --role="projects/$project/roles/$role" --condition=None --quiet >/dev/null
builder=$(cloud builds get-default-service-account --region="$region" | tail -1)
builder=${builder##*/}
[[ $builder == *@*.gserviceaccount.com || $builder == "$number@cloudbuild.gserviceaccount.com" ]]
grant "$builder" run.builder
cloud iam service-accounts add-iam-policy-binding "$runtime" --member="serviceAccount:$publisher" --role=roles/iam.serviceAccountUser >/dev/null
if ! cloud secrets describe oss-signing >/dev/null 2>&1; then
  openssl rand -hex 48 | tr -d '\n' | cloud secrets create oss-signing --data-file=- --replication-policy=automatic
fi
cloud secrets add-iam-policy-binding oss-signing --member="serviceAccount:$runtime" --role=roles/secretmanager.secretAccessor >/dev/null
cloud iam workload-identity-pools describe "$pool" --location=global >/dev/null 2>&1 || cloud iam workload-identity-pools create "$pool" --location=global
provider="projects/$number/locations/global/workloadIdentityPools/$pool"
condition="assertion.repository_id=='1491377609' && assertion.repository=='$repo' && assertion.ref=='refs/heads/main' && assertion.sub=='repo:$repo:environment:production' && assertion.workflow_ref=='$repo/.github/workflows/release104.yml@refs/heads/main'"
if ! cloud iam workload-identity-pools providers describe github --location=global --workload-identity-pool="$pool" >/dev/null 2>&1; then
  cloud iam workload-identity-pools providers create-oidc github --location=global --workload-identity-pool="$pool" --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping=google.subject=assertion.sub --attribute-condition="$condition"
fi
[[ $(cloud iam workload-identity-pools providers describe github --location=global --workload-identity-pool="$pool" --format='value(attributeCondition)') == "$condition" ]]
[[ $(cloud iam workload-identity-pools providers list --location=global --workload-identity-pool="$pool" --format='value(name)' | wc -l) == 1 ]]
cloud iam service-accounts add-iam-policy-binding "$publisher" --role=roles/iam.workloadIdentityUser --member="principal://iam.googleapis.com/$provider/subject/repo:$repo:environment:production" >/dev/null
if ! gh api "repos/$repo/environments/production" --silent; then
  gh api --method PUT "repos/$repo/environments/production" --silent --input - <<<'{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
  gh api --method POST "repos/$repo/environments/production/deployment-branch-policies" -f name=main -f type=branch --silent
fi
setting(){ gh variable set "$1" --repo "$repo" --env production --body "$2"; }
setting GCP_PROJECT "$project"
setting RUN_REGION "$region"
setting RUN_SERVICE "$service"
setting GCP_WIF_PROVIDER "$provider/providers/github"
setting GCP_DEPLOY_ACCOUNT "$publisher"
dir=$(mktemp -d)
OSS_STAGE="$dir" node scripts/publish104.mjs --check
cloud run deploy "$service" --region="$region" --source="$dir" --service-account="$runtime" --no-allow-unauthenticated --min-instances=0 --max-instances=5 --memory=1Gi --update-secrets=PAYMENT_SIGNING_SECRET=oss-signing:latest
url=$(cloud run services describe "$service" --region="$region" --format='value(status.url)')
cloud run services update "$service" --region="$region" --update-env-vars="APP_URL=$url"
echo "Private service ready: $url. Public access and automatic releases remain disabled."
