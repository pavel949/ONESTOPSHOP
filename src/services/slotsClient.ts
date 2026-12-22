import {attribution} from '../domain/attribution';
import { authHeaders } from './ledgerClient';

export async function slotCall<T>(action: string, body: object): Promise<T> {
  const response = await fetch('/api/slots/' + action, {
    method: 'POST',
    cache: 'no-store',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(action==='reserve'?{...body,...attribution()}:body),
  });
  if (!response.ok)
    throw Object.assign(new Error('Slot request failed'), {
      status: response.status,
    });
  return await response.json();
}
