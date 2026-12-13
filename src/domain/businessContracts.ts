export const contractSources = {
  properties: 'Недвижимость и проекты',
  stays: 'Аренда жилья',
  investmentProperties: 'Продажа недвижимости',
  charters: 'Яхты и транспорт',
  serviceProviders: 'Услуги',
  catalogOfferings: 'Предложения и впечатления',
};
export const contractModes = {
  owned: 'Собственные операции',
  managed: 'Управление чужим активом',
  partner: 'Партнёрские продажи',
};
export type AssetSource = keyof typeof contractSources;
export type ContractMode = keyof typeof contractModes;
export type ContractDraft = {
  id: string;
  revision: number;
  assetSource: AssetSource;
  assetId: string;
  destinationId: string;
  mode: ContractMode;
  partnerId: string | null;
  counterparty: string;
  start: string;
  end: string;
  rateBps: number;
  reference: string;
  terms: string;
};
export type BusinessContract = ContractDraft & {
  ownerId: string;
  title: string;
  state: 'active' | 'void';
  updatedAt: string;
  updatedBy: string;
  reason: string;
};
export type Option = {
  id: string;
  title: string;
  ownerId: string;
  partnerId: string | null;
};
export function periodStatus(c: BusinessContract, today: string) {
  if (c.state === 'void') return 'Аннулирован';
  if (c.start > today) return 'Ещё не действует';
  if (c.end < today) return 'Истёк';
  if (
    c.end <=
    new Date(Date.parse(today) + 30 * 86400000).toISOString().slice(0, 10)
  )
    return 'Истекает в течение 30 дней';
  return 'Действует';
}
