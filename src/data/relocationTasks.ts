import type { RelocationTask } from '../types';

export function buildDefaultRelocationTasks(
  destinationId: string,
  destinationName: string
): Omit<RelocationTask, 'userId'>[] {
  return [
    {
      id: `rel_${destinationId}_1`,
      destinationId,
      title: `Submit visa application for ${destinationName}`,
      category: 'visa',
      status: 'pending',
      dueDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      details: 'Prepare financial proof and coordinate filing with a vetted immigration partner.',
    },
    {
      id: `rel_${destinationId}_2`,
      destinationId,
      title: `Verify lease & TM30 address compliance in ${destinationName}`,
      category: 'housing',
      status: 'pending',
      dueDate: new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0],
      details: 'Ensure the lease covers TM30 filing and clear deposit return terms.',
    },
    {
      id: `rel_${destinationId}_3`,
      destinationId,
      title: 'Open local multi-currency bank account',
      category: 'banking',
      status: 'pending',
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      details: 'Bring long-term lease contract and immigration residency certificate.',
    },
    {
      id: `rel_${destinationId}_4`,
      destinationId,
      title: 'Confirm expat health insurance & clinic access',
      category: 'healthcare',
      status: 'pending',
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      details: 'Verify inpatient coverage and local hospital direct-billing network.',
    },
  ];
}

type Translate = (ru: string, en: string) => string;

/** Starter steps are stored in English, so show them in the reader's language. Steps people add stay as written. */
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
  return { title: task.title, details: task.details };
}
