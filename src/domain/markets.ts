// Destination registry rule: which destinations the public selector lists. Phuket is public by default for legacy
// documents that predate the `public` field; any other destination becomes public only when staff set it.
import type { DestinationConfig } from '../types';

export const DEFAULT_PUBLIC_DESTINATIONS: readonly string[] = ['phuket'];
export const isPublicDestination = (d: Pick<DestinationConfig,'id'|'public'>) =>
  d.public === true || DEFAULT_PUBLIC_DESTINATIONS.includes(d.id);
