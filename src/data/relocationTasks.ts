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
      status: 'in_progress',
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
      details: 'Ensure lease includes TM30 filing and escrow deposit protection clauses.',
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
      status: 'completed',
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      details: 'Verify inpatient coverage and local hospital direct-billing network.',
    },
  ];
}
