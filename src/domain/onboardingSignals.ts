import { isSupplyLane, supplyTrack } from './supplyIntent';

// Only broad public choices. Never include a customer, draft, listing or referral ID.
const demand = ['stays', 'experiences', 'services', 'investments', 'situations', 'concierge'] as const;
const supply = ['property_owner', 'management_company', 'experience_operator', 'service_provider'] as const;
const kinds = [...demand, ...supply];
const steps = ['intent', 'auth_gate', 'resume', 'blocked'] as const;
export type OnboardingKind = typeof kinds[number];

function includes<T extends string>(values: readonly T[], entry: unknown): entry is T {
  return typeof entry === 'string' && (values as readonly string[]).includes(entry);
}

// Shared by the sender and the ingestion endpoint so accidental extra props never leave the browser.
export function onboardingProps(props: Record<string, unknown>) {
  const { kind, value, destination } = props;
  if (!includes(kinds, kind) || !includes(steps, value)) return;
  if (typeof destination !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(destination)
      || destination.replace(/\D/g, '').length >= 7) return;
  const { channel } = props;
  return {
    kind, value, destination,
    ...(isSupplyLane(channel) && supplyTrack[channel] === kind ? {channel} : {}),
  };
}

export function onboardingSide(kind: OnboardingKind) {
  return includes(supply, kind) ? 'supply' : 'demand';
}
