# Resolution reminder job

An optional authenticated Cloud Scheduler trigger runs a private Cloud Run Job every five minutes. It works independently of the storefront's idle lifecycle. The worker shares the assigned-manager validation, notification identifiers and transaction with the in-process fallback. It sends only internal notifications, processes at most 50 due markers per execution and never moves funds. Existing cases without a reminderDue marker require staff to schedule their next update.

## Offline verification

From the reviewed repository root run the following in Bash with dependencies installed. This stages a minimal standalone job source directory. Review the lockfile and package lifecycle scripts before building.

```bash
set -eu
node --import tsx --test tests/resolutionJob.test.ts tests/resolutionReminders.test.ts
stage=$(mktemp -d)
cp package.json package-lock.json "$stage/"
node_modules/.bin/esbuild scripts/resolutionReminderJob.ts --bundle --packages=external --platform=node --format=cjs --define:import.meta.env='{}' --outfile="$stage/reminders.cjs"
cat > "$stage/Dockerfile" <<'IMAGE'
FROM node:22-slim
WORKDIR /worker
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY reminders.cjs ./
USER node
CMD ["node","reminders.cjs","--apply"]
IMAGE
```

## Authorized operator only

The next commands deploy infrastructure and enable real notifications. Perform a controlled staging rehearsal first. Check billing, APIs, selected identities, named database, approved source revision, scheduler service agent and existing resources. Stop if an unrelated job or schedule has the same name. Use dedicated pre-provisioned identities. The runtime needs Firestore transaction access scoped to the named database and firebaseauth.users.get for fallback admin verification. Ensure administrators have explicit active admin records or verified bootstrap identity matching the web service. Use an approved Artifact Registry repository and a build identity authorized to push to it. The separate Scheduler caller needs only invoker on this job. Neither needs a downloadable key. Never grant anonymous access.

```bash
p=gen-lang-client-0840393886
r=asia-southeast1
job=oss-resolution-reminders
runtime="oss-resolution-worker@$p.iam.gserviceaccount.com"
caller="oss-resolution-clock@$p.iam.gserviceaccount.com"
db=$(node -p "require('./firebase-applet-config.json').firestoreDatabaseId")
test "$p" = "$(node -p "require('./firebase-applet-config.json').projectId")"
test -n "$db" && test "$db" != '(default)' && test "$db" != undefined || exit 1
gcloud firestore databases describe --project="$p" --database="$db" --format='value(name)'
repo=cloud-run-source-deploy
gcloud artifacts repositories describe "$repo" --project="$p" --location="$r"
image="$r-docker.pkg.dev/$p/$repo/$job:$(git rev-parse HEAD)"
gcloud builds submit "$stage" --project="$p" --region="$r" --tag="$image"
gcloud run jobs deploy "$job" --project="$p" --region="$r" --image="$image" \
  --service-account="$runtime" --tasks=1 --max-retries=1 --task-timeout=240s \
  --set-env-vars="LEDGER_PROJECT_ID=$p,RESOLUTION_DATABASE=$db"
gcloud run jobs add-iam-policy-binding "$job" --project="$p" --region="$r" \
  --member="serviceAccount:$caller" --role=roles/run.invoker
```

Only after approving delivery of all due reminders, run a controlled execution. Verify the execution exit status and aggregate delivered/failed logs, exactly one manager notification and no duplicate on retry. A successful Scheduler HTTP response only acknowledges job submission.

```bash
gcloud run jobs execute "$job" --project="$p" --region="$r" --wait
gcloud scheduler jobs create http "$job" --project="$p" --location="$r" \
  --schedule='*/5 * * * *' --time-zone=Asia/Bangkok --http-method=POST \
  --uri="https://run.googleapis.com/v2/projects/$p/locations/$r/jobs/$job:run" \
  --message-body='{}' --oauth-service-account-email="$caller"
```

Monitor failed executions, missed runs and increasing overdue backlog. For rollback pause the schedule using `gcloud scheduler jobs pause "$job" --project="$p" --location="$r"`, inspect any in-flight execution and restore the previous reviewed job image. The application fallback still runs. Do not delete notification history or case records.
