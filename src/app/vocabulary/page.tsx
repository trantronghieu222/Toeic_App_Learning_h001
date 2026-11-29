import { requirePage } from '@/features/auth/server';
import { LearnerPage, LoadFailure, Panel } from '@/features/learner/view';
import { Button, Input, Select } from '@/shared/ui';
import {
  Pagination,
  VocabularyNavigation,
  WordList,
} from '@/features/vocabulary/display';
import {
  pageNumber,
  value,
  wordSource,
  type Search,
} from '@/features/vocabulary/params';
import { levels, parts, pageSize } from '@/features/vocabulary/types';

import { DeckModes, TopicDecks } from '@/features/vocabulary/deck-links';
import { topicLabel } from '@/features/vocabulary/decks';
import { catalog } from '@/features/vocabulary/data';

export const metadata = { title: 'Từ vựng' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client } = await requirePage();
  const search = await searchParams;
  const page = pageNumber(search);
  const q = value(search, 'q');
  const topic = value(search, 'topic');
  const level =
    levels.find((option) => option === value(search, 'level')) ?? '';
  const part = parts.find((option) => String(option) === value(search, 'part'));
  const source = wordSource(search);
  const context: Record<string, string> = source
    ? { source: source.type, from: source.id }
    : {};
  const words = await catalog(client, {
    term: q,
    topic_filter: topic,
    level_filter: level,
    part_filter: part,
    source,
    page_offset: (page - 1) * pageSize,
  });
  return (
    <LearnerPage
      title={topic ? topicLabel(topic) : 'Kho từ vựng TOEIC'}
      description="Học toàn bộ kho từ hoặc chọn một bộ từ theo chủ đề."
    >
      <VocabularyNavigation />
      {!source && <DeckModes topic={topic} />}
      {!source && !topic && <TopicDecks />}
      <Panel title={source ? 'Từ vựng theo nội dung' : 'Danh mục từ vựng'}>
        <form
          action="/vocabulary"
          className="vocab-filters"
          aria-label="Lọc từ vựng"
        >
          {source && (
            <>
              <input type="hidden" name="source" value={source.type} />
              <input type="hidden" name="from" value={source.id} />
            </>
          )}
          <Input
            id="word-search"
            name="q"
            label="Tìm từ hoặc nghĩa"
            defaultValue={q}
            maxLength={100}
          />
          <Input
            id="word-topic"
            name="topic"
            label="Chủ đề"
            defaultValue={topic}
            maxLength={100}
          />
          <Select
            id="word-level"
            name="level"
            label="Trình độ"
            defaultValue={level}
          >
            <option value="">Tất cả</option>
            {levels.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </Select>
          <Select
            id="word-part"
            name="part"
            label="TOEIC Part"
            defaultValue={part ?? ''}
          >
            <option value="">Tất cả</option>
            {parts.map((option) => (
              <option key={option} value={option}>
                Part {option}
              </option>
            ))}
          </Select>
          <Button type="submit">Áp dụng</Button>
        </form>
        {words.error ? (
          <LoadFailure />
        ) : (
          <>
            <WordList words={words.data.slice(0, pageSize)} source={source} />
            <Pagination
              base="/vocabulary"
              query={{ q, topic, level, part: String(part ?? ''), ...context }}
              page={page}
              hasNext={page < 1000 && words.data.length > pageSize}
            />
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
