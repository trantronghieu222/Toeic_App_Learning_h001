export const categories = {
  word: 'Từ vựng',
  course: 'Khóa học',
  lesson: 'Bài học',
  story: 'Truyện',
  news: 'Tin tức',
  question: 'Luyện theo chủ đề',
  test: 'Đề thi',
} as const;
export type Category = keyof typeof categories;
export type Search = { q: string; kind: Category | ''; page: number };
export type Hit = {
  id: string;
  version_id: string;
  kind: Category;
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
  const kind = get('kind') ?? '';
  const page = Number(get('page'));
  return {
    q: (get('q') ?? '').trim().slice(0, 100),
    kind: Object.hasOwn(categories, kind) ? (kind as Category) : '',
    page: Number.isInteger(page) && page >= 1 && page <= pageLimit ? page : 1,
  };
}

export function searchQuery({ q, kind, page }: Search) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (kind) params.set('kind', kind);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? '?' + query : '';
}

export function hitHref(hit: Hit) {
  switch (hit.kind) {
    case 'word':
      return '/vocabulary/' + hit.id;
    case 'course':
      return '/courses/' + hit.id;
    case 'lesson':
      return `/courses/${hit.version_id}/lessons/${hit.id}`;
    case 'story':
    case 'news':
      return '/reading/' + hit.id;
    case 'question':
      return (
        '/practice?' +
        new URLSearchParams({ part: String(hit.part), topic: hit.description })
      );
    case 'test':
      return '/exams?' + new URLSearchParams({ form: hit.id });
  }
}
