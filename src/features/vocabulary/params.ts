import { uuid } from '@/features/learner/data';
import type { Source } from './types';

export type Search = Record<string, string | string[] | undefined>;

export function value(search: Search, name: string, limit = 100) {
  const entry = search[name];
  return typeof entry === 'string' ? entry.trim().slice(0, limit) : '';
}

export function pageNumber(search: Search) {
  const page = Number(value(search, 'page', 10));
  return Number.isSafeInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

export function wordSource(search: Search): Source | undefined {
  const type = value(search, 'source');
  const id = value(search, 'from');
  if (
    (type === 'lesson' || type === 'question' || type === 'reading') &&
    uuid.test(id)
  )
    return { type, id };
}
