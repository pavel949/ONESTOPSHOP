import {categorySales,type SalesScope} from '../domain/categorySales';
import {useLanguage} from '../i18n';
import {label} from '../domain/marketTree';
export function CategorySales(props:SalesScope){
  const {lang,t}=useLanguage();
  const rows=categorySales(props);
  return <details className="rounded-card border p-4 text-sm">
    <summary className="font-semibold cursor-pointer">{t('Спрос и комиссии по категориям','Category demand and commissions')}</summary>
    <p className="my-3 text-xs">{t('По загруженным оплаченным счетам завершённых заказов в регионе. Без прямых оплат поставщику, спорных и несопоставленных счетов. Комиссия указана до расходов. Порядок плиток меняется вручную.','Loaded paid invoices for completed regional orders. Excludes direct, disputed and unmatched records. Commission before expenses. Edit tile order manually.')}</p>
    {!rows.length?t('Недостаточно данных для сравнения','Insufficient data for comparison'):
      <table className="w-full text-left"><thead><tr><th>{t('Категория','Category')}</th><th>{t('Заказы','Orders')}</th><th>{t('Комиссия','Commission')} USD</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.category.id}><td>{label(r.category,lang)}</td><td>{r.orders}</td><td>{(r.cents/100).toFixed(2)}</td></tr>)}</tbody>
      </table>}
  </details>
}
