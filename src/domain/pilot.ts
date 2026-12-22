// Pilot storefront: Layantara stays and the airport transfer only. Staff switch it in the admin.
export const PILOT_PROJECT = 'layantara-villa-resort'
export const PILOT_SERVICE = 'transfer'
export const PILOT_SERVICE_PATH = '/phuket/services/transfers'

const always = ['home', 'about', 'sos', 'situations', 'crm-profile', 'become-partner', 'consoles', 'destination-config', 'drive']
/** Whether this page stays reachable during the pilot, including by a direct link. */
export function pilotAllows(page: {tab: string; project?: string | null; service?: string}): boolean {
  if (page.tab === 'stays') return page.project === PILOT_PROJECT
  if (page.tab === 'services') return page.service === PILOT_SERVICE
  return always.includes(page.tab)
}
