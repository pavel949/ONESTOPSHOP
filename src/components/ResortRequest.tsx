import { askConfirm } from './ConfirmDialog';
import { resortThread } from '../domain/guestThread';
import {arrivalDraft,prepareArrival} from '../domain/arrivalTransfer'
import { useState } from "react";
import type { CustomerEnquiry } from "../types";
const labels: Record<string, string[]> = {
  requested: ["Новая заявка", "Requested"],
  working: ["В работе", "In progress"],
  review: ["Проверка курортом", "Resort review"],
  offered: ["Предложение", "Offer"],
  accepted: ["Предложение принято", "Accepted"],
  payment: ["Ожидаем предоплату", "Awaiting deposit"],
  confirmed: ["Подтверждено", "Confirmed"],
  cancelling: ["Запрошена отмена", "Cancellation requested"],
  cancelled: ["Отменено", "Cancelled"],
  declined: ["Отклонено", "Declined"],
};
const money = (n: number) => (n == null ? "—" : (n / 100).toFixed(2) + " THB");
export function ResortRequest({
  row,
  admin = false,
  hasTransfer = false,
  t,
}: {
  row: CustomerEnquiry;
  admin?: boolean;
  hasTransfer?: boolean;
  t: (a: string, b: string) => string;
}) {
  const [data, set] = useState<any>(),
    [busy, lock] = useState(false),
    [priceChanged, setPriceChanged]=useState(false),
    [error, warn] = useState(false),
    [options, list] = useState<any[]>(),
    [fields, change] = useState<Record<string, string>>({});
  // A guest without an account cannot open this page: staff record the answer given in a messenger.
  const guest = admin && data?.guestWithoutAccount === true;
  if (!resortThread(row)) return null;
  async function run(step: string) {
    if (busy) return;
    if(step==="withdraw"&&!(await askConfirm(t("Запросить отмену? Если заявка уже в работе, дождитесь ответа курорта. Возврат средств рассматривается отдельно.","Request cancellation? If already in progress, wait for the resort to confirm. Refunds are handled separately."))))return;
    lock(true);
    warn(false);setPriceChanged(false);
    try {
      const headers = await (
        await import("../services/ledgerClient")
      ).authHeaders();
      async function post(step: string) {
        const r = await fetch("/api/layantara/flow", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            id: row.id,
            step,
            revision: data?.revision,
            ...fields,
            note: step === "reject" ? fields.reason : fields.note,
            verified: fields.verified === "yes",
            net: Math.round(Number(fields.net) * 100),
            deposit: step==='deposit'&&data?.agreedDeposit ? data.agreedDeposit : Math.round(Number((fields.deposit||'').replace(',','.')) * 100),
          }),
        });
        if (!r.ok) {
          if(step==='offer'&&r.status===409&&(await r.json().catch(()=>null))?.error==='quote_changed')setPriceChanged(true)
          throw Error()
        }
        return r.json();
      }
      if (step === "check") {
        list((await post(step)).options);
        return;
      }
      if (step !== "view") await post(step);
      set(await post("view"));
      if(step==="retryDelivery")return;
      change({});
      list(undefined);
    } catch {
      warn(true);
    } finally {
      lock(false);
    }
  }
  const action = (step: string, label: string) => (
    <button
      type="button"
      disabled={busy}
      className="rounded-ctl bg-brand px-3 py-2 text-white disabled:opacity-50"
      onClick={() => run(step)}
    >
      {label}
    </button>
  );
  const field = (key: string, title: string) => (
    <label className="block">
      {title}
      <input
        className="block w-full border rounded-ctl p-2"
        value={fields[key] || ""}
        onChange={(e) => change({ ...fields, [key]: e.target.value })}
      />
    </label>
  );
  const s = data?.state,
    l = labels[s];
  const summary =
    data &&
    [
      "Layantara Villa Resort",
      data.category,
      data.units,
      ...((data.allocation??[]).map((r:{code:string;adults:number;children:number})=>r.code+' · '+r.adults+' '+t('взр.','adults')+' · '+r.children+' '+t('дет.','children'))),
      data.from + " → " + data.until,
      t("Гости", "Guests") + " · " + data.guests,
      money(data.price),
      data.terms,
    ]
      .filter(Boolean)
      .join("\n");
  return (
    <details
      className="rounded-card bg-white border border-line p-3 text-sm space-y-2"
      onToggle={(e) => {
        if (e.currentTarget.open) run("view");
      }}
    >
      <summary className="cursor-pointer font-semibold text-brand">
        {t("Управление заявкой", "Booking request")} · Layantara
      </summary>
      {busy && <p>…</p>}
      {priceChanged&&<p role="alert">{t("Тариф изменился. Пересчитайте стоимость и проверьте условия перед отправкой.", "Rates changed. Recalculate and review the terms before sending.")}</p>}
      {error && !priceChanged && (
        <p role="alert">
          {t(
            "Не удалось выполнить действие. Обновите статус, проверьте данные и подтверждение курорта.",
            "Action failed. Refresh and verify details and resort confirmation.",
          )}
        </p>
      )}
      {action("view", t("Обновить", "Refresh"))}
      {data && (
        <>
          <h4 className="font-bold">{l ? t(l[0], l[1]) : s}</h4>
          <p className="whitespace-pre-line">{summary}</p>
          {data.agreedDeposit>0&&!data.deposit&&<p>{t("Предоплата по предложению","Deposit in offer")} · {money(data.agreedDeposit)}</p>}
          {data.deposit > 0 && (
            <p>
              {t("Предоплата", "Deposit")} · {money(data.deposit)}
            </p>
          )}
          {data.voucher && (
            <a
              className="underline"
              download={data.voucher + ".txt"}
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(
                  "myUNO · " +
                    data.voucher +
                    "\n" +
                    row.clientName +
                    "\n" +
                    summary,
                )
              }
            >
              {t("Скачать ваучер", "Download voucher")} · {data.voucher}
            </a>
          )}
          {!admin &&
            s === "offered" &&
            action(
              "accept",
              t("Принимаю предложение и условия", "Accept offer and terms"),
            )}
          {!admin && !hasTransfer && !busy && !error && arrivalDraft(s,data.from,data.guests) && (
            <a href="/phuket/services/transfers" className="block py-3 font-semibold text-brand" onClick={()=>prepareArrival(data.from,data.guests,row.relatedBookingId||`stay_${row.id}`)}>
              {t("Подобрать трансфер из аэропорта к заезду","Plan an airport transfer for check-in")} →
            </a>
          )}
          {!admin && !["cancelled","declined","cancelling"].includes(s) &&
            action("withdraw",s==="requested"?t("Отозвать заявку","Withdraw request"):t("Запросить отмену","Request cancellation"))}
          {s==="cancelling"&&<p>{t("Ждём подтверждения курорта. Возврат средств рассматривается отдельно.","Awaiting resort confirmation. Refunds are handled separately.")}</p>}
          {admin && (
            <div className="space-y-2">
              {guest && <div className="rounded-ctl bg-mist p-3 space-y-1">
                <p className="font-semibold">{t("Гость без аккаунта. Переписка на сайте ему не видна.","Guest without an account. They cannot see this conversation.")}</p>
                <a className="inline-flex min-h-11 items-center text-brand underline" target="_blank" rel="noopener noreferrer"
                  href={"https://wa.me/"+row.clientPhone.replace(/\D/g,"")+"?text="+encodeURIComponent(["myUNO · "+row.clientName,summary].join("\n"))}>
                  {t("Отправить условия в WhatsApp","Send the terms on WhatsApp")} · {row.clientPhone}
                </a>
              </div>}
              {data.manager && <p>{t("Ответственный за бронирование","Reservation manager")} · {data.manager}</p>}
              {data.managedByOther && <p>{t("Для смены ответственного откройте «Передача смены» в CRM.","Use Shift handover in CRM to change the reservation manager.")}</p>}
              <p>
                Нетто {money(data.quote?.netSatang)} · Комиссия{" "}
                {money(data.quote?.commissionSatang)}
              </p>
              <p>
                {data.adults} взр. · {data.children} дет. · {data.ref}{" "}
                {data.paymentRef}
              </p>
              <p role="status">
                {t("Уведомление специалисту","Manager notification")} · {data.bell ? "✓" : t("в очереди","queued")} · Email{" "}
                {data.email ? t("принято провайдером","accepted by provider") : t("не подтверждено","unconfirmed")}
              </p>
              {data.deliveryIssues?.length > 0 && <>
                <p>{data.deliveryIssues.join(" · ")}</p>
                {data.canRetry ? action("retryDelivery",t("Повторить отправку","Retry notifications"))
                  : action("view",t("Обновить статус","Refresh status"))}
              </>}
              {!data.managedByOther && <>
              {s === "requested" && action("claim", "Принять в работу")}
              {["working", "review"].includes(s) && (
                <>
                  {action("check", "Проверить доступность")}
                  {options && (
                    <p>
                      {options
                        .map((o) => o.code + " · " + money(o.total))
                        .join(", ") || "Нет доступных вилл"}
                    </p>
                  )}
                  {field("units", "Новый состав вилл через запятую")}
                  {action("revise", "Заменить виллы и пересчитать")}
                </>
              )}
              {s === "working" && action("review", "Начать сверку с курортом")}
              {s === "review" && (
                <>
                  <label className="block">
                    Скопируйте запрос для Reyaa и получите номер записи
                    <textarea
                      readOnly
                      onFocus={(e) => e.target.select()}
                      className="block w-full border rounded-ctl p-2"
                      value={[
                        "Please verify and reserve",
                        data.units,
                        data.from,
                        data.until,
                        row.clientName,
                        row.clientEmail,
                        row.clientPhone,
                        data.adults + " adults",
                        data.children + " children",
                      ].join(" · ")}
                    />
                  </label>
                  {action("reprice", "Пересчитать тариф перед предложением")}
                  <p>{data.longStay?"Укажите согласованную предоплату за весь срок.":"Предоплата составит 50%, с 17 декабря по 10 января — 100%. Точная сумма войдёт в предложение."}</p>
                  {data.longStay&&field("deposit","Согласованная предоплата в THB")}
                  {field("reference", "Номер Reyaa RES-…")}
                  {!data.price && field("net", "Нетто за весь период в THB")}
                  {field("note", "Условия оплаты и отмены для гостя")}
                  {action("offer", "Отправить предложение гостю")}
                </>
              )}
              {guest && s === "offered" && (
                <>
                  {field("note", t("Где и когда гость согласился", "Where and when the guest agreed"))}
                  {action("accept", t("Гость принял предложение", "Guest accepted the offer"))}
                </>
              )}
              {guest && !["cancelled","declined","cancelling"].includes(s) && (
                <details>
                  <summary>{t("Гость отказался","Guest declined")}</summary>
                  {field("note", t("Где и когда гость сообщил", "Where and when the guest told you"))}
                  {action("withdraw", t("Записать отказ гостя", "Record the guest's decision"))}
                </details>
              )}
              {s === "accepted" && (
                <>
                  {!data.agreedDeposit&&field("deposit", "Предоплата в THB")}
                  {field("note", "Инструкция по оплате")}
                  {action("deposit", "Запросить предоплату")}
                </>
              )}
              {s === "payment" && (
                <>
                  {field("note", "Номер платежа")}
                  <label className="block">
                    <input
                      type="checkbox"
                      checked={fields.verified === "yes"}
                      onChange={(e) =>
                        change({
                          ...fields,
                          verified: e.target.checked ? "yes" : "",
                        })
                      }
                    />{" "}
                    Поступление проверено
                  </label>
                  {action("confirm", "Сверить с Reyaa и подтвердить")}
                </>
              )}
              {s==="cancelling"&&<>
                {field("note","Решение курорта и условия возврата для гостя")}
                <label className="block"><input type="checkbox" checked={fields.verified==="yes"} onChange={e=>change({...fields,verified:e.target.checked?"yes":""})}/> Отмена согласована с курортом, условия расчётов проверены. Это действие не переводит деньги.</label>
                {action("cancel","Сверить с Reyaa и подтвердить отмену")}
              </>}
              {!["confirmed", "declined","cancelling","cancelled"].includes(s) && (
                <details>
                  <summary>Отклонить заявку</summary>
                  <p>Сначала отмените связанную запись у Reyaa.</p>
                  {field("reason", "Причина для гостя")}
                  {action("reject", "Подтвердить отказ")}
                </details>
              )}
              </>}
            </div>
          )}
        </>
      )}
    </details>
  );
}
