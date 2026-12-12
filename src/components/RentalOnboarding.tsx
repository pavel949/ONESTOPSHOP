import { useEffect, useState } from 'react';
import { Check, FileText, Home } from 'lucide-react';
import { useLanguage } from '../i18n';
import { buildListingBody } from '../domain/unitListing';
import { canStartRentalOnboarding, listingInputFromUnit, rentalSteps, techPassportFor } from '../domain/rentalOnboarding';
import { fetchProjectById } from '../services/projectChain';
import { fetchPropertyStructure } from '../services/propertyStructure';
import { fetchMyListings, saveUnitListing, ListingVersionConflict, ListingIdentityConflict } from '../services/unitListings';
import type { Deal, DocumentRecord, PhysicalUnit, PropertyComplex } from '../types';

const inputCls = 'w-full rounded-lg border border-[#14171A]/[0.15] bg-white px-3 py-2 text-sm text-[#14171A]';

/** After handover: three steps from "keys in hand" to a rental listing, reusing the owner-listing flow. */
export default function RentalOnboarding({ deal, uid, projectDocs }: { deal: Deal; uid: string; projectDocs: DocumentRecord[] }) {
  const { t } = useLanguage();
  const [project, setProject] = useState<PropertyComplex | null>(null);
  const [unit, setUnit] = useState<PhysicalUnit | null>(null);
  const [hasListing, setHasListing] = useState(false);
  const [rent, setRent] = useState('');
  const [minStay, setMinStay] = useState('90');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const open = canStartRentalOnboarding(deal.stage);

  useEffect(() => {
    setProject(null);
    setUnit(null);
    setHasListing(false);
    setRent('');
    setMsg('');
    if (!open) return;
    let off = false;
    (async () => {
      try {
        const [p, s, mine] = await Promise.all([fetchProjectById(deal.projectId), fetchPropertyStructure(deal.projectId), fetchMyListings(deal.projectId, uid)]);
        if (off) return;
        setProject(p);
        const selected = s.units.find(u => u.id === deal.unitId);
        setUnit(selected ?? null);
        setHasListing(mine.some(l => l.unitCode === (selected?.unitCode ?? deal.unitName) &&
          (l.buildingId ?? '') === (selected?.buildingId ?? '') && l.offers.some(o => o.mode === 'rent')));
      } catch {
        /* optional card: stays quiet when a read fails */
      }
    })();
    return () => { off = true; };
  }, [open, deal.projectId, deal.unitId, deal.unitName, uid]);

  if (!open) return null;
  const steps = rentalSteps({ deal, docs: projectDocs, hasListing });
  const passport = techPassportFor(projectDocs, deal.unitId);

  const submit = async () => {
    if (!project || !unit || busy || hasListing || project.id !== deal.projectId || unit.id !== deal.unitId) return;
    const input = listingInputFromUnit(unit, { pricePerMonth: Number(rent) || 0, minStayDays: Number(minStay) || 30 });
    const { body, errors } = buildListingBody({ propertyId: project.id, uid, input, propertyClass: project.propertyClass, legal: project.legal });
    if (!body) {
      setMsg(errors.includes('no_offer') ? t('Укажите цену аренды в месяц.', 'Enter the monthly rent.') : t('Проверьте данные объявления.', 'Check the listing details.'));
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      await saveUnitListing(body);
      setHasListing(true);
      setMsg(t('Отправлено на проверку. После одобрения объявление появится в проекте.', 'Sent for review. It appears in the project once approved.'));
    } catch (err) {
      if (err instanceof ListingVersionConflict || err instanceof ListingIdentityConflict) {
        setMsg(t('Этот номер уже используется. Проверьте и измените существующее объявление в карточке комплекса.',
          'This unit code is already in use. Check and edit your existing listing on the project page.'));
        return;
      }
      setMsg(t('Не удалось отправить. Попробуйте ещё раз.', 'Could not submit. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 rounded-xl border border-[#0F4C4C]/20 bg-[#0F4C4C]/5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Home className="h-4 w-4" />{t('Сдать квартиру в аренду', 'Rent out your unit')}</h3>
      <ul className="mt-3 space-y-1.5 text-sm">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={`flex h-4 w-4 items-center justify-center rounded border ${s.done ? 'border-[#0F4C4C] bg-[#0F4C4C] text-white' : 'border-[#14171A]/[0.3]'}`}>{s.done && <Check className="h-3 w-3" />}</span>
            <span className={s.done ? 'text-[#5E666E]' : ''}>{t(s.ru, s.en)}</span>
          </li>
        ))}
      </ul>
      {passport && (
        <a href={passport.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 text-sm text-[#0F4C4C] underline">
          <FileText className="h-4 w-4" />{t('Открыть техпаспорт', 'Open technical passport')}
        </a>
      )}
      {!passport && <p className="mt-2 text-xs text-[#5E666E]">{t('Техпаспорт квартиры добавляет застройщик. Если его ещё нет, напишите нам.', 'The developer adds the unit technical passport. If it is missing, message us.')}</p>}
      {!hasListing && unit && project && (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs text-[#5E666E]">{t('Аренда в месяц, USD', 'Monthly rent, USD')}
            <input type="number" min={0} value={rent} onChange={(e) => setRent(e.target.value)} className={inputCls} />
          </label>
          <label className="text-xs text-[#5E666E]">{t('Минимальный срок, дней', 'Minimum stay, days')}
            <input type="number" min={30} value={minStay} onChange={(e) => setMinStay(e.target.value)} className={inputCls} />
          </label>
          <button type="button" disabled={busy} onClick={() => void submit()} className="self-end rounded-lg bg-[#0F4C4C] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {t('Отправить', 'Submit')}
          </button>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-[#14171A]" role="status">{msg}</p>}
    </div>
  );
}
