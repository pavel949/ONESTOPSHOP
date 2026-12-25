import React, { useEffect, useState } from 'react';
import { deleteDoc, doc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import { readBankAccount, type BankAccount } from '../domain/bankAccount';
import { invalidatePaymentRailsCache } from '../services/paymentRails';
import { askConfirm } from './ConfirmDialog';
import { BankLines } from './PaymentInstructions';

const ref = () => doc(db, 'platformRegistries', 'bankWire');
const blank: BankAccount = { bankName: '', accountName: '', accountNumber: '', swiftCode: '', currency: 'THB' };

/** The platform's account for manual transfers. Guests see it only on an invoice. */
export default function BankAccountForm() {
  const { t } = useLanguage();
  const [saved, setSaved] = useState<BankAccount | null>();
  const [draft, setDraft] = useState(blank);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try {
      const account = readBankAccount((await getDocFromServer(ref())).get('payload'));
      setSaved(account);
      setDraft(account ?? blank);
    } catch { setFailed(true); }
  };
  useEffect(() => { void load(); }, []);
  const ready = readBankAccount(draft);
  const changed = JSON.stringify(ready) !== JSON.stringify(saved);

  async function save() {
    if (!ready || busy) return;
    if (!(await askConfirm(t(`Гости будут переводить деньги на счёт ${ready.accountNumber}, ${ready.accountName}, ${ready.bankName}. Всё верно?`,
      `Guests will send money to account ${ready.accountNumber}, ${ready.accountName}, ${ready.bankName}. Is it correct?`)))) return;
    setBusy(true);
    try {
      await setDoc(ref(), { id: 'bankWire', registryType: 'taxonomies', payload: ready, updatedAt: serverTimestamp() });
      invalidatePaymentRailsCache(true);
      setSaved(ready); setDraft(ready);
      setNote(t('Реквизиты сохранены. Гость увидит их в счёте.', 'Saved. Guests see these details on the invoice.'));
    } catch { setNote(t('Не удалось сохранить. Проверьте подключение и права.', 'Could not save. Check your connection and access.')); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (busy || !(await askConfirm(t('Убрать реквизиты? Оплата переводом станет недоступна.', 'Remove the details? Bank transfer will be unavailable.')))) return;
    setBusy(true);
    try {
      await deleteDoc(ref());
      invalidatePaymentRailsCache(true);
      setSaved(null); setDraft(blank); setNote(t('Реквизиты убраны.', 'Details removed.'));
    } catch { setNote(t('Не удалось сохранить. Проверьте подключение и права.', 'Could not save. Check your connection and access.')); }
    finally { setBusy(false); }
  }
  const field = (key: 'bankName' | 'accountName' | 'accountNumber' | 'swiftCode', label: string, max: number) =>
    <label className="block min-w-0">{label}
      <input className="mt-1 min-h-11 w-full rounded-ctl border border-line bg-white px-3" maxLength={max} autoComplete="off"
        value={draft[key]} onChange={(e) => { setNote(''); setDraft({ ...draft, [key]: e.target.value }); }} /></label>;
  return <section aria-label={t('Реквизиты для оплаты', 'Payment details')} className="space-y-3 rounded-card border border-line bg-white p-4 text-sm text-ink">
    <h3 className="text-subhead font-semibold">{t('Реквизиты для оплаты', 'Payment details')}</h3>
    <p className="text-muted">{t('На этот счёт гости переводят оплату за бронь. Каждое поступление вы подтверждаете ниже, в расчётах через банк и кассу.',
      'Guests pay for bookings to this account. You confirm each transfer below, under offline settlement.')}</p>
    {failed ? <p role="alert">{t('Не удалось загрузить реквизиты.', 'Could not load the details.')} <button type="button" className="min-h-11 underline" onClick={() => void load()}>{t('Повторить', 'Try again')}</button></p>
      : saved === undefined ? <p role="status">{t('Загрузка…', 'Loading…')}</p> : <>
        {!saved && <p role="status" className="rounded-ctl bg-ochre-50 p-3">{t('Счёт не заполнен. Пока гость сможет только запросить счёт у специалиста.', 'No account yet. For now guests can only request an invoice from the team.')}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {field('accountName', t('Получатель', 'Beneficiary'), 120)}
          {field('bankName', t('Банк', 'Bank'), 80)}
          {field('accountNumber', t('Номер счёта', 'Account number'), 40)}
          {field('swiftCode', t('SWIFT, если ждёте переводы из-за границы', 'SWIFT, for transfers from abroad'), 11)}
          <label className="block">{t('Валюта счёта', 'Account currency')}
            <select className="mt-1 min-h-11 w-full rounded-ctl border border-line bg-white px-3" value={draft.currency}
              onChange={(e) => { setNote(''); setDraft({ ...draft, currency: e.target.value as BankAccount['currency'] }); }}>
              <option value="THB">{t('Баты', 'Baht')}</option><option value="USD">{t('Доллары США', 'US dollars')}</option></select></label>
        </div>
        {ready && changed && <div className="rounded-ctl bg-mist p-3"><p className="mb-2 font-semibold">{t('Так увидит гость', 'Guest view')}</p><BankLines bank={ready} /></div>}
        {!ready && Object.values({ ...draft, currency: '' }).some(Boolean) && <p>{t('Заполните получателя, банк и номер счёта. SWIFT состоит из 8 или 11 знаков.', 'Fill in beneficiary, bank and account number. SWIFT has 8 or 11 characters.')}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={!ready || !changed || busy} onClick={() => void save()} className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white disabled:opacity-50">{t('Сохранить реквизиты', 'Save details')}</button>
          {saved && <button type="button" disabled={busy} onClick={() => void remove()} className="min-h-11 px-2 underline">{t('Убрать', 'Remove')}</button>}
        </div>
      </>}
    {note && <p role="status">{note}</p>}
  </section>;
}
