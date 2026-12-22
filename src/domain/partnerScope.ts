import type {PartnerTrack} from '../types'

// Catalogue groups come from catalogVerticals, never from an applicant's draft.
export function catalogTrack(group:unknown):PartnerTrack|undefined {
  if(group==='experiences'||group==='custom')return 'experience_operator';
  if(group==='services'||group==='mobility')return 'service_provider';
}

export function charterTrack(category:unknown):PartnerTrack|undefined {
  if(category==='yacht')return 'experience_operator';
  if(category==='car')return 'service_provider';
}
