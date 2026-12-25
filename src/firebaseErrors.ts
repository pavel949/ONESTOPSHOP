// Error and identity helpers with no Firebase SDK import: safe for the first-paint graph.
import type { User } from 'firebase/auth';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'pavel@ignatevestate.com';

export function isBootstrappedAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  _path: string | null
): never {
  // SDK messages, document paths and auth provider metadata can contain PII.
  const code = (error as { code?: unknown })?.code;
  const known = ['permission-denied', 'unavailable', 'unauthenticated', 'aborted', 'not-found', 'resource-exhausted'];
  console.error('Firestore', operationType, typeof code === 'string' && known.includes(code) ? code : 'unknown');
  throw new Error(humanizeFirestoreError(error, operationType));
}

function preferRu(): boolean {
  try {
    return (window.localStorage.getItem('osa_lang') || 'ru') !== 'en';
  } catch {
    return true;
  }
}

/** Turns SDK errors into a sentence a guest can act on; technical details stay in the console. */
function humanizeFirestoreError(error: unknown, operationType?: OperationType): string {
  const ru = preferRu();
  const name = (error as Error)?.name;
  const raw = error instanceof Error ? error.message : String(error);
  if (name === 'InventoryUnavailableError') {
    return ru
      ? 'Эти даты уже заняты. Выберите другие дни или другой вариант.'
      : 'These dates are no longer available. Please choose other dates or another unit.';
  }
  if ((error as { code?: unknown })?.code === 'permission-denied' || /permission|PERMISSION_DENIED/i.test(raw)) {
    return operationType === OperationType.CREATE || operationType === OperationType.WRITE
      ? ru
        ? 'Не удалось сохранить: даты могли быть только что заняты или у вас нет доступа. Обновите страницу и попробуйте снова.'
        : 'Could not save: the dates may have just been taken, or you lack access. Refresh and try again.'
      : ru
        ? 'Недостаточно прав для этого действия.'
        : 'You do not have permission for this action.';
  }
  if (/offline|unavailable|network/i.test(raw)) {
    return ru ? 'Нет соединения с интернетом. Проверьте связь и попробуйте ещё раз.' : 'You appear to be offline. Check your connection and retry.';
  }
  return ru ? 'Что-то пошло не так. Попробуйте ещё раз.' : 'Something went wrong. Please try again.';
}
