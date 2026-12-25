import type { PropertyRateCard } from '../types';
import { setTariffCell, type TariffKey, type TariffRow } from './tariffs';

/** Moves an older dollar card into the tariff table at today's rate. Cells already in baht are left alone. */
export function usdCardToBaht(
  rows: TariffRow[],
  card: PropertyRateCard,
  units: { id: string; usd: number }[],
  thbPerUsd: number,
): TariffRow[] {
  const baht = (usd?: number) => (usd && usd > 0 ? Math.max(1, Math.round((usd * thbPerUsd) / 10) * 10) : undefined);
  let next = rows;
  const put = (id: string | undefined, key: TariffKey, value: number | undefined) => {
    if (value !== undefined && next.find((r) => (r.unitId || undefined) === id)?.[key] === undefined)
      next = setTariffCell(next, id, key, value);
  };
  put(undefined, 'nightly', baht(card.baseNightlyRate));
  put(undefined, 'weekend', baht(card.weekendNightlyRate));
  put(undefined, 'low', baht(card.greenNightlyRate));
  put(undefined, 'high', baht(card.highNightlyRate));
  put(undefined, 'peak', baht(card.peakNightlyRate));
  put(undefined, 'cleaning', baht(card.cleaningFee));
  put(undefined, 'deposit', baht(card.securityDeposit));
  put(undefined, 'extraGuest', baht(card.extraGuestFeePerNight));
  for (const u of units) if (baht(u.usd) !== baht(card.baseNightlyRate)) put(u.id, 'nightly', baht(u.usd));
  return next;
}
