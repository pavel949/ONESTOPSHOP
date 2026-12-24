import { planSituation } from '../domain/situations';
import type { RelocationTask } from '../types';

type Translate = (ru: string, en: string) => string;

/** Accounts created before «Мой план» hold four starter steps stored in English, so show them in the reader's language. Steps people add stay as written. */
export function relocationTaskCopy(
  task: Pick<RelocationTask, 'title' | 'details'>,
  t: Translate
): { title: string; details: string } {
  if (task.title.startsWith('Submit visa application for ')) return {
    title: t('Подать заявление на визу', 'Apply for your visa'),
    details: t('Подготовьте подтверждение дохода и уточните список документов в консульстве.', 'Prepare proof of funds and check the document list with the consulate.'),
  };
  if (task.title.startsWith('Verify lease & TM30 address compliance in ')) return {
    title: t('Проверить договор аренды и регистрацию TM30', 'Check your lease and TM30 registration'),
    details: t('В договоре должно быть указано, кто подаёт TM30 и как возвращают залог.', 'The lease should say who files the TM30 and how the deposit is returned.'),
  };
  if (task.title === 'Open local multi-currency bank account') return {
    title: t('Открыть счёт в местном банке', 'Open a local bank account'),
    details: t('Возьмите договор аренды и справку о проживании.', 'Bring your lease and residence certificate.'),
  };
  if (task.title === 'Confirm expat health insurance & clinic access') return {
    title: t('Оформить медицинскую страховку', 'Arrange health insurance'),
    details: t('Проверьте покрытие в стационаре и список клиник, с которыми работает страховая.', 'Check inpatient cover and which hospitals bill the insurer directly.'),
  };
  // Steps added from «Жизнь на острове» keep the situation's id in details.
  return { title: task.title, details: planSituation(task) ? '' : task.details };
}
