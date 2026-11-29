import { BookOpen } from 'lucide-react';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { Button, Input, Select } from '@/shared/ui';
import { Pagination } from '@/features/vocabulary/display';
import { pageNumber, value, type Search } from '@/features/vocabulary/params';
import { levels } from '@/features/vocabulary/types';
import { readingLibrary, editorialReading } from '@/features/reading/data';
import { pageSize } from '@/features/reading/types';

import { ReadingLabels } from '@/features/reading/labels';

export const metadata = { title: 'Thư viện đọc' };
const states = {
  recent: 'Mới trong 7 ngày',
  unread: 'Chưa đọc xong',
  read: 'Đã đọc xong',
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client, account } = await requirePage();
  const search = await searchParams;
  const page = pageNumber(search);
  const kind = ['story', 'news'].find((v) => v === value(search, 'kind')) ?? '';
  const level = levels.find((v) => v === value(search, 'level')) ?? '';
  const topic = value(search, 'topic');
  const minutes = [3, 5, 10, 15].find(
    (v) => String(v) === value(search, 'minutes'),
  );
  const state =
    Object.keys(states).find((v) => v === value(search, 'state')) ?? '';
  const [entries, editorial] = await Promise.all([
    readingLibrary(client, {
      kind_filter: kind,
      level_filter: level,
      topic_filter: topic,
      max_minutes: minutes,
      state_filter: state,
      page_offset: (page - 1) * pageSize,
    }),
    account.roles.some((role) => role === 'editor' || role === 'reviewer')
      ? editorialReading(client)
      : null,
  ]);
  return (
    <LearnerPage
      title="Thư viện đọc tiếng Anh"
      description="Đọc truyện và tin theo trình độ để học từ trong ngữ cảnh."
    >
      {!!(
        editorial?.data?.editor.length || editorial?.data?.reviewer.length
      ) && (
        <div>
          <StudyLink href="/reading/editorial">Biên tập và duyệt bài</StudyLink>
        </div>
      )}
      <Panel title="Tìm bài đọc">
        <form
          className="vocab-filters"
          action="/reading"
          aria-label="Lọc bài đọc"
        >
          <Select
            id="reading-kind"
            name="kind"
            label="Loại bài"
            defaultValue={kind}
          >
            <option value="">Tất cả</option>
            <option value="story">Truyện ngắn</option>
            <option value="news">Tin tức</option>
          </Select>
          <Select
            id="reading-level"
            name="level"
            label="Trình độ"
            defaultValue={level}
          >
            <option value="">Tất cả</option>
            {levels.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Input
            id="reading-topic"
            name="topic"
            label="Chủ đề"
            defaultValue={topic}
            maxLength={100}
          />
          <Select
            id="reading-minutes"
            name="minutes"
            label="Thời lượng tối đa"
            defaultValue={minutes ?? ''}
          >
            <option value="">Tất cả</option>
            {[3, 5, 10, 15].map((v) => (
              <option key={v} value={v}>
                {v} phút
              </option>
            ))}
          </Select>
          <Select
            id="reading-state"
            name="state"
            label="Trạng thái đọc"
            defaultValue={state}
          >
            <option value="">Tất cả</option>
            {Object.entries(states).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Button type="submit">Áp dụng</Button>
        </form>
      </Panel>
      <Panel title="Bài đọc">
        {entries.error ? (
          <LoadFailure />
        ) : (
          <>
            {entries.data.length ? (
              <ul className="catalog-grid catalog-reading">
                {entries.data.slice(0, pageSize).map((entry) => (
                  <li key={entry.version_id}>
                    <div className="catalog-cover" aria-hidden="true">
                      <BookOpen size={39} strokeWidth={1.5} />
                    </div>
                    <h3>
                      <StudyLink href={`/reading/${entry.version_id}`}>
                        {entry.title}
                      </StudyLink>
                    </h3>
                    <ReadingLabels entry={entry} />
                    {entry.completed_at ? (
                      <p>Đã đọc xong</p>
                    ) : entry.last_section !== null ? (
                      <p>Đang đọc</p>
                    ) : (
                      <p>Chưa đọc xong</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có bài đọc phù hợp.</p>
            )}
            <Pagination
              base="/reading"
              query={{
                kind,
                level,
                topic,
                minutes: String(minutes ?? ''),
                state,
              }}
              page={page}
              hasNext={page < 1000 && entries.data.length > pageSize}
            />
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
