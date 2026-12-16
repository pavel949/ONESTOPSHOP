import type { PlatformRole } from '../types';
import { monthly, niches, type Niche } from './marketHubs';

export const goals = {
  arrival: ['rentals', 'transfers', 'car-rental', 'fast-track'],
  explore: ['tours', 'yachts', 'restaurants', 'shows'],
  settle: ['monthly', 'visas', 'cleaning', 'legal'],
  invest: ['new-developments', 'resale', 'projects', 'developers'],
} as const;
export type Goal = keyof typeof goals;
export type Task = Niche[1] | 'banking' | 'schools' | 'host';
export type Preferences = {
  role: PlatformRole;
  budget?: number;
  withKids: boolean;
  servicesNeeded: string[];
};
export type Visit = { goal: Goal, tasks: Task[], monthlyUsd?: number };
const needs: Record<string, Task> = { visa:'visas', banking:'banking', schools:'schools', escrow:'legal' };

export function makeVisit(goal: Goal): Visit {
  return { goal, tasks:[...goals[goal]] };
}

export function fromQuiz({role, withKids, budget, servicesNeeded}: Preferences): Visit {
  const goal = role === 'investor' ? 'invest' : role === 'tourist' ? 'arrival' : 'settle';
  const first: Task[] = role === 'owner' ? ['host', 'cleaning', 'legal'] : [goals[goal][0]];
  for (const need of servicesNeeded) if (Object.hasOwn(needs,need)) first.push(needs[need]);
  if (withKids && role === 'expat') first.push('schools');
  if (withKids && role === 'tourist') first.push('tours');
  if (role !== 'owner') first.push(...goals[goal]);
  const tasks = [...new Set(first)];
  const monthlyUsd = tasks.includes('monthly') && budget && Number.isFinite(budget) && budget > 0 ? budget : undefined;
  return {goal,tasks,monthlyUsd};
}

export function visitTarget(task: Task) {
  return task === 'monthly' ? monthly : niches.find(n => n[1] === task);
}
