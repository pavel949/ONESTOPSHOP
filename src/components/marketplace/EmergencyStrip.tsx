import {Phone} from 'lucide-react'
import {useLanguage} from '../../i18n'
import './shell.css'

/**
 * Deliberate exception to the unified shell: on Help & Safety the emergency
 * numbers sit above search, dial directly and never require an account.
 */
export function EmergencyStrip({numbers, onAll}:{numbers:{number:string;label:string}[]; onAll:()=>void}){
  const {t}=useLanguage()
  return <aside className="mk-sos" aria-label={t('Экстренные номера','Emergency numbers')} data-emergency-strip>
    <strong>{t('В экстренной ситуации','In an emergency')}</strong>
    {numbers.map(n=><a key={n.number} href={'tel:'+n.number}><Phone aria-hidden size={16}/>{n.label} {n.number}</a>)}
    <button type="button" onClick={onAll}>{t('Все номера SOS','All SOS numbers')}</button>
  </aside>
}
