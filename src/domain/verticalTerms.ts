/** Read the platform fee (percent) and guest-facing response time (minutes) edited on a catalog vertical. */
export function verticalTermsFromForm(commissionPct: string, slaMinutes: string): { commissionRate: number; slaMinutes: number } | null {
  if (!commissionPct.trim() || !slaMinutes.trim()) return null;
  const pct = Number(commissionPct);
  const minutes = Number(slaMinutes);
  if (!Number.isFinite(pct) || pct < 0 || pct > 50) return null;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 10080) return null;
  // Same one-decimal precision the server uses when it applies the rate (server/ledger.ts, server/directOrder.ts).
  return { commissionRate: Math.round(pct * 10) / 1000, slaMinutes: minutes };
}
