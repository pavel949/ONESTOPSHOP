export const mailLabels = {inbox: 'myUNO', done: 'myUNO · готово'}

/**
 * The Google Apps Script an administrator installs in their own mailbox. It reads only conversations
 * that carry the label, sends new emails to this site and never deletes or answers anything.
 */
export const mailScript = (origin: string, token: string) => `// Приём предложений поставщиков в myUNO.
// Установка: сохраните, выберите функцию setup и нажмите «Выполнить».
var SITE = ${JSON.stringify(origin)};
var KEY = ${JSON.stringify(token)};
var INBOX = ${JSON.stringify(mailLabels.inbox)};
var DONE = ${JSON.stringify(mailLabels.done)};

function setup() {
  label_(INBOX);
  label_(DONE);
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('collect').timeBased().everyMinutes(10).create();
  collect();
}

function label_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function send_(path, options) {
  options.method = 'post';
  options.headers = { Authorization: 'Bearer ' + KEY };
  options.muteHttpExceptions = true;
  var answer = UrlFetchApp.fetch(SITE + '/api/intake/mail/' + path, options);
  var code = answer.getResponseCode();
  if (code !== 200) {
    var error = new Error('myUNO: ' + code);
    error.stop = code === 401 || code === 503 || code === 429;
    throw error;
  }
  return JSON.parse(answer.getContentText());
}

function json_(path, body) {
  return send_(path, { contentType: 'application/json', payload: JSON.stringify(body) });
}

function collect() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var began = Date.now(), inbox = label_(INBOX), done = label_(DONE);
    var store = PropertiesService.getScriptProperties();
    var since = Number(store.getProperty('since')) || began;
    // A supplier may answer again in a conversation that was already read.
    done.getThreads(0, 50).forEach(function (thread) {
      if (thread.getLastMessageDate().getTime() > since - 3600000) thread.addLabel(inbox);
    });
    var threads = inbox.getThreads(0, 30), me = Session.getEffectiveUser().getEmail().toLowerCase();
    if (!threads.length) json_('check', { ids: [] });
    for (var i = 0; i < threads.length; i++) {
      if (Date.now() - began > 200000) return;
      if (readThread_(threads[i], me)) {
        threads[i].addLabel(done);
        threads[i].removeLabel(inbox);
      }
    }
    store.setProperty('since', String(began));
  } finally {
    lock.releaseLock();
  }
}

function readThread_(thread, me) {
  var messages = thread.getMessages().filter(function (m) {
    return !m.isDraft() && m.getFrom().toLowerCase().indexOf(me) < 0;
  });
  if (!messages.length) return true;
  var unseen = json_('check', { ids: messages.map(function (m) { return m.getId(); }).slice(-200) }).unseen;
  var complete = true;
  messages.forEach(function (m) {
    if (unseen.indexOf(m.getId()) < 0) return;
    try {
      readMessage_(thread, m);
    } catch (error) {
      if (error.stop) throw error;
      complete = false;
    }
  });
  return complete;
}

function readMessage_(thread, m) {
  var skipped = [];
  m.getAttachments({ includeInlineImages: true, includeAttachments: true }).slice(0, 30).forEach(function (file) {
    if (file.getSize() > 25000000) { skipped.push(file.getName()); return; }
    var result = send_('file?message=' + encodeURIComponent(m.getId()) + '&name=' + encodeURIComponent(file.getName()), {
      contentType: 'application/octet-stream', payload: file.getBytes()
    });
    if (result.skipped) skipped.push(file.getName());
  });
  json_('offer', {
    messageId: m.getId(), threadUrl: thread.getPermalink(), from: m.getFrom(), subject: m.getSubject(),
    date: m.getDate().getTime(), body: m.getPlainBody().slice(0, 60000), skipped: skipped
  });
}
`
