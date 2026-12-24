import { authHeaders } from './ledgerClient';

export type InquiryImportResult = { created: number; existing: number; verified: number; conflicts: string[] };

/** An explicit administrator action; no Firestore client-write permission is needed. */
export async function importInquiryReferences(): Promise<InquiryImportResult> {
  const headers = await authHeaders();
  if (!headers.Authorization) throw Error('admin-required');
  const response = await fetch('/api/admin/inquiry-references/materialize', {
    method: 'POST', headers, cache: 'no-store',
  });
  if (!response.ok) throw Error('inquiry-materialization-failed');
  const result = await response.json() as InquiryImportResult;
  if (!Number.isInteger(result.created) || !Number.isInteger(result.existing) ||
      !Number.isInteger(result.verified) || !Array.isArray(result.conflicts)) throw Error('invalid-result');
  return result;
}
