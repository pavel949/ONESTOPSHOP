import type {ServiceCategorySource} from '../domain/serviceCategoryRegistry';
import { askConfirm } from './ConfirmDialog';
import {CatalogIntake} from './CatalogIntake';
import {catalogCsv} from '../domain/catalogIntake';
import React, { useState } from 'react';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import type { CatalogOffering, CatalogVertical, ServiceProvider } from '../types';
import { availableExperiences, experienceCategories } from '../domain/supplierExperience';
import {
  eligiblePrices, maxPreviewBytes, supplierBatch, maxSupplierRows, planSupplierImport, serviceUnits,
  serviceAreaHeader, supplierHeaders, supplierTemplate, supplierTitle, type ImportMode, type SupplierPlan,
} from '../domain/supplierImport';
import { commitSupplierImport, resumeSupplierImport } from '../services/supplierImport';

interface Props {
  admin:boolean;
  uid: string;
  destinationId: string;
  providers: ServiceProvider[];
  offerings: CatalogOffering[];
  verticals: CatalogVertical[];
  serviceCategoryIds: readonly string[];
  serviceCategoriesSource?: ServiceCategorySource;
  refresh: () => Promise<void>;
}

const button = 'min-h-11 rounded-card border border-line px-4 py-2 font-medium disabled:opacity-50';

export default function SupplierImport(props: Props) {
  return <ImportForm key={JSON.stringify([props.uid,props.destinationId])} {...props}/>;
}

function ImportForm({admin,uid,destinationId,providers,offerings,verticals,serviceCategoryIds,serviceCategoriesSource,refresh}: Props & {key?:string}) {
  const {t,locale} = useLanguage();
  const thai=locale==='th';
  const [mode,setMode] = useState<ImportMode>('service');
  const header = mode === 'service' ? serviceAreaHeader : supplierHeaders[mode];
  const [raw,setRaw] = useState('');
  const [busy,setBusy] = useState(false);
  const [plan,setPlan] = useState<SupplierPlan>();
  const [message,setMessage] = useState('');
  const [receipt,setReceipt] = useState<SupplierPlan['rows']>([]);
  const scope = {uid,destinationId,verticals,serviceCategoryIds,listings:[...providers,...offerings]};
  const modes = {
    service:thai?'เพิ่มบริการ':t('Новые услуги','New services'),
    experience:thai?'เพิ่มกิจกรรม':t('Новые впечатления','New experiences'),
    prices:thai?'แก้ไขราคา':t('Обновить цены','Update prices'),
  };
  const errors = {
    private:thai?'ลบข้อมูลติดต่อ ลิงก์ และเลขเอกสารออกจากช่องสาธารณะ':t('Уберите контакты, ссылки и номера документов из публичных полей. Проверьте кодировку UTF-8.','Remove contacts, links and ID numbers from public fields. Check UTF-8 encoding.'),
    format:thai?'ตรวจสอบชื่อคอลัมน์ จำนวนคอลัมน์ ตัวคั่น และการเข้ารหัส UTF-8':t('Проверьте шапку, разделители и количество столбцов.','Check header, separators and column count.'),
    limits:thai?'สูงสุด 1,000 แถว ขนาด 2 MB ยืนยันครั้งละ 100 รายการ':t('До 1 000 строк и 2 МБ. Каждые 100 изменений подтверждаются отдельно.','Up to 1,000 rows and 2 MB. Confirm each batch of 100 changes separately.'),
    duplicate:thai?'ชื่อหรือรหัสซ้ำ':t('Название или идентификатор уже используется.','Duplicate title or ID.'),
    price:thai?'กรอกราคาเป็นจำนวนเต็มบวกในสกุล USD':t('Укажите положительную целую цену в USD в допустимом диапазоне.','Enter a positive whole USD price within range.'),
    service:thai?'ตรวจสอบชื่อ ประเภท หน่วยราคา และรายละเอียด':t('Проверьте название, категорию, единицу цены и описание.','Check name, category, pricing unit and description.'),
    experience:thai?'ตรวจสอบกิจกรรม หมวดหมู่ พื้นที่ ราคา และจำนวนผู้เข้าร่วม':t('Проверьте программу, категорию, район, цену и вместимость.','Check experience, category, district, price and capacity.'),
    missing:thai?'ข้อมูลเปลี่ยนแปลง กรุณาดาวน์โหลดแม่แบบใหม่':t('Позиция недоступна или изменилась. Получите свежий шаблон.','Listing unavailable or changed. Get a fresh template.'),
    rate:thai?'กรุณาแก้ไขราคานี้ด้วยตนเอง':t('Формат тарифа требует ручного редактирования.','This rate must be edited manually.'),
  };
  function reset(text: string) {
    setRaw(text);
    setMessage('');
    setPlan(undefined);
  }
  async function preview(resume = false) {
    if(mode==='service'&&serviceCategoriesSource==='unavailable'){setMessage(t('Справочник недоступен. Обновите страницу.','Registry unavailable. Refresh the page.'));return;}
    setBusy(true);
    setMessage('');
    setPlan(undefined);
    try {
      setPlan(resume ? await resumeSupplierImport(db,mode,raw,scope) : await planSupplierImport(mode,raw,scope,true));
    } catch {
      setMessage(resume ? t('Не удалось сверить всю таблицу с сервером. Проверьте подключение и права. Изменений нет.',
        'Could not reconcile the full file with the server. Check connection and access. No changes made.') : errors.format);
    }
    finally { setBusy(false); }
  }
  async function apply() {
    if (busy || !plan?.rows.length || plan.errors.length) return;
    setBusy(true);
    try {
      const batch=supplierBatch(plan);
      await commitSupplierImport(db,batch,uid,destinationId);
      if (mode !== 'prices') setReceipt(rows => [...new Map([...rows, ...batch.rows].map(row => [row.listing.id, row])).values()]);
      const remaining=plan.rows.slice(batch.rows.length);
      if(remaining.length) setPlan({...plan,rows:remaining});
      else reset('');
      const done = mode === 'prices'
        ? thai?'แก้ไขราคาแล้ว สถานะไม่เปลี่ยน':t('Цены обновлены. Статусы не изменены.','Prices updated. Statuses unchanged.')
        : thai?'ส่งรายการให้ตรวจสอบแล้ว':t('Предложения отправлены на модерацию.','Listings submitted for review.');
      setMessage(done+' '+t('Подтверждено до строки','Confirmed through row')+' '+batch.rows.at(-1)!.line+'. '+t('Осталось изменений','Changes remaining')+' · '+remaining.length);
      try { await refresh(); }
      catch { setMessage(done+' '+t('Обновите страницу.','Reload this page.')); }
    } catch {
      setPlan(undefined);
      setMessage(t('Импорт не подтверждён. Обновите страницу и проверьте данные перед повтором.',
        'Import not confirmed. Refresh and check the data before retrying.'));
    } finally { setBusy(false); }
  }
  return <details data-supplier-import className="lg:col-span-3 min-w-0 rounded-card bg-white border border-line px-4 py-2 text-sm">
    <summary className="cursor-pointer py-3 font-semibold text-brand">
      {thai?'นำเข้าบริการและกิจกรรมจากตาราง':t('Загрузка услуг и впечатлений из таблицы','Import services and experiences from a spreadsheet')}
    </summary>
    <fieldset disabled={busy} className="space-y-3 min-w-0 pb-3">
      <p>{destinationId} · {t('CSV или вставка из таблицы.','CSV or paste from spreadsheet.')} {errors.limits}</p>
      <p className="rounded-ctl bg-ochre-50 p-3 text-sm">{thai
        ? 'เลือกไฟล์ CSV แบบ UTF-8 หรือวางข้อมูลจาก Google Sheets ใช้ราคาเป็นจำนวนเต็ม USD เท่านั้น (ไม่ใช่บาท) ใช้เลขไทยได้ ห้ามเปลี่ยนหัวตาราง ตรวจสอบข้อมูลก่อนยืนยัน'
        : t('Цены в таблице — целые USD, не баты. Не меняйте заголовки.','Use whole USD amounts, not THB. Keep column headers unchanged.')}</p>
      <details className="rounded-ctl bg-mist px-3">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">{t('Что можно импортировать','What you can import')}</summary>
        <p className="pb-3">{t('Предпросмотр ничего не сохраняет. Добавляйте данные для гостя и подтверждённую розничную цену. Нетто-тариф, SLA, источник и разрешения держите отдельно.',
          'Preview does not save. Include guest-facing information and a confirmed retail price. Keep net rates, SLA, source and permissions separate.')}</p>
      </details>
      <label className="block">{thai?'เลือกการทำรายการ':t('Операция','Action')}
        <select value={mode} className="block w-full mt-1 rounded-ctl border bg-white px-3 min-h-11"
          onChange={e=>{setMode(e.target.value as ImportMode);reset('');}}>
          {Object.entries(modes).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {mode === 'prices' ? <>
        <p>{t('Только свои неопубликованные позиции. В шаблоне меняйте только newUsd.',
          'Only your unpublished listings. Change only newUsd in the template.')}</p>
        <ul className="max-h-36 overflow-auto text-xs break-all">
          {eligiblePrices(scope).map(row=><li key={row.id}>{supplierTitle(row)} · {row.id} · {row.priceAmount} USD</li>)}
        </ul>
      </> : <>
        <p>{t('Новые названия должны быть уникальны. После сохранения нужна модерация.',
          'Use unique titles. New records require review.')}</p>
        {mode === 'service' ? <>
          <p>category · {serviceCategoryIds.join(', ')}</p>
          <p>pricingUnit · {serviceUnits.join(', ')}</p>
          {!serviceCategoryIds.length&&<p role="status">{t('Нет доступных категорий услуг. Обратитесь к администратору.','No available service categories. Contact an administrator.')}</p>}
          {serviceCategoriesSource!=='stored'&&<p>{serviceCategoriesSource==='unavailable'?t('Справочник недоступен. Повторите после обновления.','Registry unavailable. Refresh before retrying.'):t('Справочник не заполнен. Используются базовые коды.','Registry not initialized; base IDs are shown.')}</p>}
        </> : <>
          <p>pricingUnit · per_trip, per_day, per_person, per_hour, per_visit, monthly</p>
          <p>{t('Вместимость от 1 до 500. Доступные направления и подкатегории','Capacity from 1 to 500. Available vertical IDs and subcategories')}</p>
          <ul className="break-words max-h-36 overflow-auto">
            {availableExperiences(verticals).map(v=><li key={v.id}>{v.id} · {experienceCategories(v).join(', ')}</li>)}
          </ul>
          {!availableExperiences(verticals).length && <p>{t('Нет активных категорий. Обратитесь к администратору.','No active categories. Contact an administrator.')}</p>}
        </>}
      </>}
      <div className="flex gap-2 flex-wrap items-center">
        <button type="button" className={button} onClick={()=>reset(supplierTemplate(mode,scope))}>
          {thai?'ใส่แม่แบบ':t('Вставить шаблон','Insert template')}
        </button>
        <button type="button" className={button} onClick={()=>{
          const url=URL.createObjectURL(new Blob(['\uFEFF',supplierTemplate(mode,scope)],{type:'text/csv;charset=utf-8'}));
          const a=document.createElement('a');
          a.href=url;a.download='supplier-'+mode+'-USD.csv';a.click();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
        }}>{thai?'ดาวน์โหลดแม่แบบ CSV':t('Скачать шаблон CSV','Download CSV template')}</button>
        <input type="file" accept=".csv,.tsv,.txt" aria-label={t('Выбрать файл CSV','Choose CSV file')}
          className="max-w-full min-h-11 py-2" onChange={async e=>{
            const file=e.currentTarget.files?.[0];
            e.currentTarget.value='';
            if (!file) return;
            setPlan(undefined);
            if (file.size > maxPreviewBytes) {setMessage(errors.limits);return;}
            setBusy(true);
            try {
              const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
              if (!text.trim()) throw Error('empty');
              if (!raw.trim() || (await askConfirm(t('Заменить текущую таблицу данными из файла?', 'Replace the current table with the file?')))) reset(text);
            } catch {setMessage(errors.format);} finally {setBusy(false);}
          }}/>
      </div>
      {mode!=='prices'&&!busy&&<CatalogIntake key={mode} admin={admin} service={mode==='service'} batch={rows=>reset(header+'\n'+catalogCsv(mode,rows,true))}/>}
      <textarea aria-label={t('Таблица CSV','CSV data')} value={raw} placeholder={header}
        onChange={e=>reset(e.target.value)} rows={5} className="block w-full rounded-ctl border p-3 text-base font-mono"/>
      <button type="button" className={button} onClick={()=>preview()} disabled={!raw.trim()}>{thai?'ตรวจสอบข้อมูลก่อนบันทึก':t('Проверить таблицу','Preview changes')}</button>
      <button type="button" className={button} onClick={()=>preview(true)} disabled={!raw.trim()}>
        {thai?'นำเข้าต่อจากครั้งก่อน':t('Продолжить прерванный импорт','Resume interrupted import')}
      </button>
      <p>{t('Если загрузка прервалась, выберите исходный файл и ту же операцию. Сверим таблицу с сервером, пропустим совпадающие строки и покажем остаток для подтверждения.',
        'Select the original file and operation to resume. We compare with the server, skip matching rows and show remaining changes for review.')}</p>
      {plan && <>
        {!!plan.matched?.length && <p>{t('Уже совпадает, повторно не запишем','Already matched, skipped')} · {plan.matched.length}</p>}
        {plan.errors.length > 0 && <ul role="alert" className="text-danger max-h-40 overflow-auto">
          {plan.errors.map(e=><li key={e.line}>#{e.line} · {errors[e.reason]}</li>)}
        </ul>}
        {!plan.errors.length && !plan.rows.length && <p>{t('Нет изменений','No changes')}</p>}
        {!!plan.rows.length && <p>{t('Перед подтверждением проверьте текущую партию. Уже сохранённые партии не отменяются при выходе.','Review this batch before confirming. Leaving will not roll back saved batches.')}</p>}
        <ul className="max-h-56 overflow-auto divide-y break-words">
          {plan.rows.slice(0,maxSupplierRows).map(({line,listing,previous})=><li key={line} className="py-2">
            #{line} · {supplierTitle(listing)} · {previous && previous.priceAmount+' → '}{listing.priceAmount} USD
            {' · '}{'name' in listing ? listing.category : listing.area+' · '+listing.subcategory+' · '+listing.capacity}
          </li>)}
        </ul>
        <button type="button" className={button+' bg-brand text-white'} disabled={!!plan.errors.length || !plan.rows.length}
          onClick={apply}>{mode==='prices'?thai?'บันทึกราคา':t('Сохранить цены','Save prices'):thai?'ส่งให้ตรวจสอบ':t('На модерацию','Submit for review')} ({Math.min(maxSupplierRows,plan.rows.length)} / {plan.rows.length})</button>
      </>}
    </fieldset>
    <p role="status">{busy?thai?'กำลังดำเนินการ…':t('Подождите…','Working…'):message}</p>
    {!!receipt.length && <details className="mb-3 bg-mist px-3">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">
        {t('Отправлено на модерацию в этой сессии','Submitted for review in this session')} · {receipt.length}
      </summary>
      <p>{t('Регион','Region')}: {destinationId}. {t('Карточки созданы от текущего аккаунта. При сохранении они не показаны гостям. В админке откройте «Модерация услуг и программ» и найдите карточку по ID.',
        'Listings are owned by the current account. They are not visible to guests when saved. In admin, open Service and experience moderation and search by ID.')}</p>
      <ul className="mt-2 max-h-56 overflow-auto divide-y break-words">
        {receipt.map(({line,listing}) => <li key={listing.id} className="py-2">
          #{line} · {supplierTitle(listing)} · {'name' in listing ? t('Услуга','Service') : t('Впечатление','Experience')} · <code className="break-all select-all">{listing.id}</code>
        </li>)}
      </ul>
    </details>}
  </details>;
}
