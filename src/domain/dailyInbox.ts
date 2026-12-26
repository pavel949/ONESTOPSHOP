import type { CustomerEnquiry } from '../types';

export function needsAnswer(row: CustomerEnquiry) {
  // Tables, spa times and events have their own answer card.
  if (row.request) return false;
  return (
    row.status === 'new' ||
    (row.status === 'scheduled' &&
      row.messages?.at(-1)?.senderRole === 'client')
  );
}

// Message dates in legacy records have day precision. Break ties by ID.
export function dailyInbox(
  rows: CustomerEnquiry[],
  region: string,
  query = '',
  urgentOnly = false,
) {
  const text = query.trim().toLocaleLowerCase();
  const number = /^[+\d() -]+$/.test(text) ? text.replace(/\D/g, '') : '';
  return rows
    .filter(
      (row) =>
        row.destinationId === region &&
        needsAnswer(row) &&
        (!urgentOnly || row.urgency === 'urgent') &&
        (!text ||
          [
            row.id,
            row.subjectTitle,
            row.clientName,
            row.clientEmail,
            row.relatedBookingId,
            row.propertyCode,
            row.message,
            row.messages?.at(-1)?.text,
          ].some((value) => value?.toLocaleLowerCase().includes(text)) ||
          (number && row.clientPhone?.replace(/\D/g, '').includes(number))),
    )
    .map((row) => ({
      row,
      day: row.messages?.at(-1)?.sentAtText || row.createdAtText || '',
    }))
    .sort(
      (a, b) =>
        Number(b.row.urgency === 'urgent') -
          Number(a.row.urgency === 'urgent') ||
        a.day.localeCompare(b.day) ||
        a.row.id.localeCompare(b.row.id),
    );
}
