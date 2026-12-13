// Older purchase forms inserted a calculated projection between property ID and customer text.
// Hide only that machine-generated segment. Never change the stored customer's notes.
export function purchaseNotes(notes?: string): string {
  return (notes ?? '').split(' · ')
    .filter(segment => !/^Target yield: -?[\d.]+% \([\d.]+% occ @ \$[\d.]+\/nt\)$/i.test(segment))
    .join(' · ');
}
