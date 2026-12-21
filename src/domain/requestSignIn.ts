// A draft stays in its mounted form. This boundary carries no contact details,
// selections, quotes or free text. Only this form's sign-in can resume it.
export type RequestSession = {
  member: string | null;
  phase: 'draft' | 'signing-in' | 'review';
  generation: number;
};

export function requestSession(member: string | null): RequestSession {
  return { member, phase: 'draft', generation: 0 };
}

export function syncRequestSession(session: RequestSession, member: string | null, open: boolean): RequestSession {
  if (member !== session.member) {
    const resume = open && session.phase === 'signing-in' && !session.member && !!member;
    return { member, phase: resume ? 'review' : 'draft', generation: session.generation + (resume ? 0 : 1) };
  }
  if (!open && session.phase !== 'draft') return { ...session, phase: 'draft' };
  return session;
}
