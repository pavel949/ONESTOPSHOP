// No credentials or network. Reads an exported, complete Firestore ListBackups response on stdin.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function freshBackup(response, target, maxHours, now = Date.now()) {
  if (!Number.isInteger(maxHours) || maxHours < 1 || maxHours > 8760 ||
      !/^projects\/[\w-]+\/databases\/[\w-]+$/.test(target) ||
      response?.nextPageToken || response?.unreachable?.length ||
      !Array.isArray(response?.backups)) return false;
  return response.backups.some(b => {
    if (b?.database !== target || b.state !== 'READY') return false;
    const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,19) === value.slice(0,19)
      ? Date.parse(value) : NaN;
    const age = now - time(b.snapshotTime);
    return age >= 0 && age <= maxHours * 3600000 && time(b.expireTime) > now;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let healthy = false;
  try {
    const { projectId, firestoreDatabaseId } = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url)));
    healthy = freshBackup(JSON.parse(readFileSync(0, 'utf8')),
      'projects/' + projectId + '/databases/' + firestoreDatabaseId, Number(process.argv[2]));
  } catch { /* Never include upstream data in logs. */ }
  console.log(healthy ? 'PASS backup freshness' : 'BLOCKED backup freshness');
  process.exitCode = healthy ? 0 : 1;
}
