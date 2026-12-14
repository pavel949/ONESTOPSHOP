import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import config from '../firebase-applet-config.json';
test('resolution worker refuses interactive use, wrong database and mixed credentials before connecting',()=>{
  const env={PATH:process.env.PATH,CLOUD_RUN_JOB:'oss-resolution-reminders',CLOUD_RUN_EXECUTION:'fixture',
    LEDGER_PROJECT_ID:config.projectId,RESOLUTION_DATABASE:config.firestoreDatabaseId};
  for(const override of [{CLOUD_RUN_EXECUTION:''},{RESOLUTION_DATABASE:'(default)'},{LEDGER_PROJECT_ID:'other'},
    {FIRESTORE_EMULATOR_HOST:'127.0.0.1:1'},{FIREBASE_SERVICE_ACCOUNT_JSON:'sensitive'}]){
    const run=spawnSync(process.execPath,['--import','tsx','scripts/resolutionReminderJob.ts','--apply'],
      {env:{...env,...override},encoding:'utf8',timeout:20000});
    assert.equal(run.status,1);
    assert.match(run.stderr,/Reminder run refused/);
    assert.doesNotMatch(run.stderr,/sensitive/);
    assert.equal(run.stdout,'');
  }
});
