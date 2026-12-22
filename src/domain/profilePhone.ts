// Empty is intentional. A malformed number must never be silently cleared.
export function profilePhone(value: string): string | null {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!input) return '';
  if (input.length > 40 || !/^\+[1-9][0-9 ()\u00a0\u202f-]*[0-9]$/.test(input))
    return null;
  if (
    (input.match(/\(/g) || []).length !== (input.match(/\)/g) || []).length ||
    (input.includes('(') && !/^[^(\)]+\([0-9]+\)[^()]+$/.test(input))
  )
    return null;
  const digits = input.replace(/[ ()\u00a0\u202f-]/g, '');
  return /^\+[1-9][0-9]{7,14}$/.test(digits) ? digits : null;
}
