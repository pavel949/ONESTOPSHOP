import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import {deflateRawSync} from 'node:zlib'
import {mailLabels, mailScript} from '../src/domain/mailScript'
import {cleanOffer, emptyOffer, offerCategories, offerGaps, offerUpdate, parsedOffer, unitsFor} from '../src/domain/supplierOffer'
import {docxText, docxType, readable} from '../server/offerParser'
import {sender} from '../server/supplierOffers'

type Msg = {id: string, from: string, at: number, files?: [string, number][], draft?: boolean}
/** A mailbox with just the Gmail calls the script uses. */
function mailbox(threads: {id: string, labels: string[], messages: Msg[]}[], answer: (path: string, body: string) => [number, unknown]) {
  const names = new Set<string>(), calls: string[] = [], props: Record<string, string> = {}
  const label = (name: string) => names.has(name) ? {name, getThreads: (a: number, n: number) => threads.filter(t => t.labels.includes(name)).slice(a, n).map(wrap)} : null
  const wrap = (t: typeof threads[number]) => ({
    addLabel: (l: {name: string}) => { if (!t.labels.includes(l.name)) t.labels.push(l.name) },
    removeLabel: (l: {name: string}) => { t.labels = t.labels.filter(x => x !== l.name) },
    getLastMessageDate: () => new Date(Math.max(...t.messages.map(m => m.at))), getPermalink: () => 'https://mail.google.com/mail/?plid=' + t.id,
    getMessages: () => t.messages.map(m => ({isDraft: () => !!m.draft, getFrom: () => m.from, getId: () => m.id, getSubject: () => 'Offer', getDate: () => new Date(m.at), getPlainBody: () => 'text',
      getAttachments: () => (m.files ?? []).map(([name, size]) => ({getName: () => name, getSize: () => size, getBytes: () => [1]}))})),
  })
  const env = vm.createContext({
    GmailApp: {getUserLabelByName: label, createLabel: (n: string) => { names.add(n); return label(n) }},
    ScriptApp: {getProjectTriggers: () => [], newTrigger: () => ({timeBased: () => ({everyMinutes: () => ({create() {}})})})},
    LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock() {}})},
    PropertiesService: {getScriptProperties: () => ({getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v }})},
    Session: {getEffectiveUser: () => ({getEmail: () => 'Me@example.test'})},
    UrlFetchApp: {fetch: (url: string, o: {payload: string, headers: {Authorization: string}}) => {
      assert.equal(o.headers.Authorization, 'Bearer key')
      const path = url.replace('https://site.test/api/intake/mail/', ''), [code, body] = answer(path, o.payload)
      calls.push(path)
      return {getResponseCode: () => code, getContentText: () => JSON.stringify(body)}
    }},
  })
  vm.runInContext(mailScript('https://site.test', 'key'), env)
  return {calls, run: (f = 'collect') => vm.runInContext(f + '()', env), props}
}

test('the mailbox script sends new supplier emails once, notices later replies and skips the owner', () => {
  const done = new Set<string>(), t = {id: 't1', labels: [mailLabels.inbox], messages: [
    {id: 'mine', from: 'Me <me@example.test>', at: 1}, {id: 'a', from: 'Boat <boat@example.test>', at: 2, files: [['deck.pdf', 10], ['film.mov', 3e7]] as [string, number][]}]} as {id: string, labels: string[], messages: Msg[]}
  const other = {id: 't2', labels: [], messages: [{id: 'private', from: 'Bank <bank@example.test>', at: 9}]}
  const offers: Record<string, unknown>[] = []
  const box = mailbox([t, other], (path, body) => {
    if (path === 'check') return [200, {unseen: JSON.parse(body).ids.filter((id: string) => !done.has(id))}]
    if (path === 'offer') { offers.push(JSON.parse(body)); done.add(JSON.parse(body).messageId) }
    return [200, {}]
  })
  box.run('setup')
  assert.deepEqual(box.calls, ['check', 'file?message=a&name=deck.pdf', 'offer'])
  assert.deepEqual(offers[0].skipped, ['film.mov'])
  assert.deepEqual(t.labels, [mailLabels.done])
  t.messages.push({id: 'b', from: 'Boat <boat@example.test>', at: Date.now()})
  box.run()
  assert.equal(offers.length, 2)
  assert.equal(offers[1].messageId, 'b')
  assert.deepEqual(t.labels, [mailLabels.done])
})

test('an email that failed keeps its label; a refused key stops the run', () => {
  const t = {id: 't', labels: [mailLabels.inbox], messages: [{id: 'a', from: 's@example.test', at: 1}, {id: 'b', from: 's@example.test', at: 2}]}
  let code = 502
  const box = mailbox([t], (path, body) => path === 'check' ? [200, {unseen: JSON.parse(body).ids}] : [code, {}])
  box.run('setup')
  assert.deepEqual(box.calls, ['check', 'offer', 'offer'])
  assert.deepEqual(t.labels, [mailLabels.inbox])
  code = 503
  assert.throws(() => box.run(), /myUNO: 503/)
  assert.equal(box.calls.length, 5)
})

const sections = [{id: 'sea', isActive: true, subcategories: ['Yachts']}, {id: 'old', isActive: false, subcategories: ['X']}]
test('an offer keeps only known values, and a net price never becomes the guest price', () => {
  const categories = offerCategories(sections)
  assert.ok(categories.includes('offer:sea:Yachts') && categories.includes('offer:old:X'), 'a draft can wait in a section that is switched off')
  const raw = {category: 'offer:sea:Yachts', title: ' Trip ', supplierPrice: '35,000', supplierCurrency: 'THB', unit: 'per_trip', capacity: 10, bedrooms: 'many', guestPrice: 1}
  assert.deepEqual([parsedOffer({...raw, priceBasis: 'net'}, categories).guestPrice, parsedOffer({...raw, priceBasis: 'retail'}, categories).guestPrice], [null, 35000])
  assert.equal(parsedOffer({...raw, category: 'offer:made:up'}, categories).category, '')
  assert.equal(parsedOffer({...raw, priceBasis: 'retail', supplierCurrency: 'EUR'}, categories).guestPrice, null)
  assert.equal(cleanOffer(raw).bedrooms, null)
  assert.deepEqual(cleanOffer(null), emptyOffer)
  assert.deepEqual(unitsFor('home:rent'), ['per_night', 'monthly'])
})
test('gaps name what is missing and stop contacts in guest text', () => {
  const full = {...emptyOffer, category: 'offer:sea:Yachts', title: 'Trip', area: 'Chalong', description: 'Day at sea', guestPrice: 100, unit: 'per_trip' as const, details: '4 hours', capacity: 8}
  assert.deepEqual(offerGaps(full, 1), [])
  assert.deepEqual(offerGaps({...full, description: 'Call +66 81 234 5678'}, 0), ['photo', 'private'])
  assert.ok(offerGaps({...full, area: 'sales@example.test'}, 1).includes('private'))
  assert.ok(offerGaps({...full, description: 'Commission 15%'}, 1).includes('private'))
  assert.ok(offerGaps({...full, descriptionRu: 'Комиссия 15%'}, 1).includes('private'))
  assert.ok(offerGaps({...full, category: 'home:resale'}, 1).includes('ownership'))
  assert.ok(!offerGaps({...full, category: 'home:rent', unit: 'monthly'}, 1).includes('ownership'))
  assert.deepEqual(offerGaps(full, 1, ['home:rent']), ['category'])
})
test('a later email proposes only commercial terms', () => {
  const now = {...emptyOffer, category: 'charter:yacht', title: 'Mine', supplierPrice: 100, supplierCurrency: 'THB', terms: 'A'}
  assert.equal(offerUpdate(now, {...now, title: 'Rewritten', description: 'New'}), null)
  assert.deepEqual(offerUpdate(now, {...now, supplierPrice: 120, terms: 'B', unit: 'per_trip'}), {supplierPrice: 120, supplierCurrency: 'THB', terms: 'B'})
})
test('Word files are read, unreadable ones are reported', async () => {
  const xml = Buffer.from('<w:p><w:t>Яхта &amp; капитан</w:t></w:p>'), packed = deflateRawSync(xml), name = Buffer.from('word/document.xml')
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(packed.length, 20); central.writeUInt16LE(name.length, 28)
  const end = Buffer.alloc(22), before = local.length + name.length + packed.length
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(before, 16)
  const zip = Buffer.concat([local, name, packed, central, name, end])
  assert.equal(docxText(zip), 'Яхта & капитан')
  const {parts, unread} = await readable([{id: '1', name: 'a.docx', contentType: docxType, bytes: zip}, {id: '2', name: 'bad.docx', contentType: docxType, bytes: Buffer.from('PK')}, {id: '3', name: 'old.doc', contentType: 'application/msword', bytes: zip}])
  assert.equal(parts.length, 1)
  assert.deepEqual(unread, ['bad.docx', 'old.doc'])
})
test('the sender is read from the header', () => {
  assert.deepEqual(sender('"Sea, Co" <Sales@Example.test>'), {name: 'Sea, Co', email: 'sales@example.test'})
  assert.deepEqual(sender('a@b.test'), {name: '', email: 'a@b.test'})
  assert.equal(sender('nobody'), null)
})
