import {attribution} from '../domain/attribution';
import { authHeaders } from './ledgerClient';
import type { DirectCommand, DirectInput, DirectOrder, DirectRole } from '../domain/direct';

async function request<T>(suffix: string, body?: unknown): Promise<T> {
  const r = await fetch('/api/ledger/direct' + suffix, {
    method: body ? 'POST' : 'GET',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(String(r.status));
  return await r.json();
}
export const createDirect = (input: DirectInput) => request<{ id: string; duplicate: boolean }>('/create', {...input,...attribution()});
export const directRows = (role: DirectRole) => request<DirectOrder[]>('?role=' + role);
export const directAction = (command: DirectCommand) =>
  request<{ ok: true; duplicate: boolean }>('/action', command);
