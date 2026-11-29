import Link from 'next/link';
import { StudyLink } from '@/features/learner/view';
import { topicLabel } from './decks';
import type { Source, Word } from './types';

export function VocabularyNavigation() {
  return (
    <nav className="learner-actions" aria-label="Từ vựng">
      <StudyLink href="/vocabulary">Danh mục từ</StudyLink>
      <StudyLink href="/vocabulary/notebook">Sổ từ của tôi</StudyLink>
      <StudyLink href="/vocabulary/review">Bắt đầu ôn</StudyLink>
    </nav>
  );
}

export function wordHref(id: string, source?: Source) {
  const query = source
    ? '?' + new URLSearchParams({ source: source.type, from: source.id })
    : '';
  return `/vocabulary/${id}${query}`;
}

export function WordList({
  words,
  source,
}: {
  words: Word[];
  source?: Source;
}) {
  if (!words.length) return <p>Không tìm thấy từ phù hợp.</p>;
  return (
    <ul className="word-grid">
      {words.map((word) => (
        <li key={word.version_id}>
          <Link href={wordHref(word.version_id, source)}>
            <strong lang="en">{word.lemma}</strong>
          </Link>
          {word.ipa && <span className="word-ipa">{word.ipa}</span>}
          <p>
            {word.meaning_vi} · {word.part_of_speech}
          </p>
          <p>
            {[
              topicLabel(word.topic),
              word.level,
              word.toeic_part && `Part ${word.toeic_part}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Pagination({
  base,
  query,
  page,
  hasNext,
}: {
  base: string;
  query: Record<string, string>;
  page: number;
  hasNext: boolean;
}) {
  const url = (number: number) =>
    base + '?' + new URLSearchParams({ ...query, page: String(number) });
  return (
    <div className="learner-actions">
      {page > 1 && <StudyLink href={url(page - 1)}>Trang trước</StudyLink>}
      {hasNext && <StudyLink href={url(page + 1)}>Trang sau</StudyLink>}
    </div>
  );
}
