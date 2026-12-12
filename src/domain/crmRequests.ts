import type { EmergencyRequest } from '../types';

export function activeAssistanceRequests<T extends Pick<EmergencyRequest, 'userId' | 'status'>>(
  requests: readonly T[],
  userId: string,
): T[] {
  return requests.filter(
    (request) =>
      request.userId === userId &&
      (request.status === 'new' || request.status === 'dispatched' || request.status === 'on_site'),
  );
}
