// Check the original alphabet first. Unicode uppercasing can collapse distinct bank IDs.
export function paymentReference(value: unknown): string {
  if (typeof value !== 'string') return '';
  const normalized = value.trim().replace(/ +/g, ' ');
  return /^[a-zA-Z0-9][a-zA-Z0-9 ./_:-]{3,127}$/.test(normalized) ? normalized.toUpperCase() : '';
}
