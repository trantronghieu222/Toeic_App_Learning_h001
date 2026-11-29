export type Search = { q: string; page: number };
export type Hit = {
  id: string;
  version_id: string;
  kind: 'word';
  title: string;
  description: string;
  part: number | null;
  demo: boolean;
};
export type Results = { hits: Hit[]; more: boolean };
export const pageSize = 12;
export const pageLimit = 1001;
export function parseSearch(
  get: (key: string) => string | null | undefined,
): Search {
  const page = Number(get('page'));
  return {
    q: (get('q') ?? '').trim().slice(0, 100),
    page: Number.isInteger(page) && page >= 1 && page <= pageLimit ? page : 1,
  };
}

export function searchQuery({ q, page }: Search) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? '?' + query : '';
}

export function hitHref(hit: Hit) {
  return '/vocabulary/' + hit.id;
}
