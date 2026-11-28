import { requirePage } from '@/features/auth/server';
import { displayTimeZone } from '@/features/learner/dates';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import {
  Pagination,
  VocabularyNavigation,
  wordHref,
} from '@/features/vocabulary/display';
import { NotebookEditor } from '@/features/vocabulary/forms';
import { pageNumber, value, type Search } from '@/features/vocabulary/params';
import { pageSize, ratings } from '@/features/vocabulary/types';

import { notebook, vocabularyStats } from '@/features/vocabulary/data';

export const metadata = { title: 'Sổ từ cá nhân' };
const modes = {
  all: 'Tất cả',
  due: 'Đến hạn',
  overdue: 'Quá hạn',
  forgotten: 'Chưa nhớ',
};
const statuses = { due: 'Đến hạn', overdue: 'Quá hạn', upcoming: 'Sắp tới' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client, account } = await requirePage();
  const dueDate = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: displayTimeZone(account.timezone),
  });
  const search = await searchParams;
  const page = pageNumber(search);
  const selected = value(search, 'mode');
  const mode = Object.hasOwn(modes, selected)
    ? (selected as keyof typeof modes)
    : 'all';
  const [items, stats] = await Promise.all([
    notebook(client, mode, (page - 1) * pageSize),
    vocabularyStats(client),
  ]);
  const sourceResult = items.data.length
    ? await client.rpc('my_reading_word_sources', {
        items: items.data.slice(0, pageSize).map((item) => item.id),
      })
    : null;
  const sources =
    (sourceResult?.data as
      | {
          item_id: string;
          version_id: string;
          title: string;
          mark_id: string;
          sentence: string;
        }[]
      | null) ?? [];
  return (
    <LearnerPage
      title="Sổ từ cá nhân"
      description="Xem lịch ôn, các từ chưa nhớ và ghi chú của bạn."
    >
      <VocabularyNavigation />
      <Panel title="Tiến độ">
        {stats.error || !stats.data ? (
          <LoadFailure />
        ) : (
          <dl className="learner-metrics">
            <div>
              <dt>Đã lưu</dt>
              <dd>{stats.data.saved}</dd>
            </div>
            <div>
              <dt>Đã ôn hôm nay</dt>
              <dd>{stats.data.reviewed_today}</dd>
            </div>
            <div>
              <dt>Đã nhớ theo lần đánh giá gần nhất</dt>
              <dd>{stats.data.remembered}</dd>
            </div>
            <div>
              <dt>Đến hạn ôn</dt>
              <dd>{stats.data.due}</dd>
            </div>
          </dl>
        )}
      </Panel>
      <Panel title={modes[mode]}>
        {sourceResult?.error && <LoadFailure />}
        <nav className="learner-actions" aria-label="Lọc sổ từ">
          {Object.entries(modes).map(([key, label]) => (
            <a
              key={key}
              className="learner-link"
              href={`/vocabulary/notebook?mode=${key}`}
              aria-current={mode === key ? 'page' : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        {items.error ? (
          <LoadFailure />
        ) : items.data.length ? (
          <>
            <ul className="learner-list">
              {items.data.slice(0, pageSize).map((item) => (
                <li key={item.id}>
                  {item.lemma ? (
                    <StudyLink href={wordHref(item.version_id)}>
                      <span lang="en">{item.lemma}</span>
                    </StudyLink>
                  ) : (
                    <strong>Từ không còn khả dụng</strong>
                  )}
                  {item.meaning_vi && <p>{item.meaning_vi}</p>}
                  <p>
                    {statuses[item.due_status]} ·{' '}
                    <time dateTime={item.due_at}>
                      {dueDate.format(new Date(item.due_at))}
                    </time>
                    {item.last_rating !== null &&
                      ` · Lần gần nhất: ${ratings[item.last_rating]}`}
                  </p>
                  {sources
                    .filter((source) => source.item_id === item.id)
                    .map((source) => (
                      <blockquote key={source.mark_id}>
                        <p lang="en">{source.sentence}</p>
                        <StudyLink
                          href={`/reading/${source.version_id}#word-${source.mark_id}`}
                        >
                          {source.title}
                        </StudyLink>
                      </blockquote>
                    ))}
                  <NotebookEditor id={item.id} initialNote={item.note ?? ''} />
                </li>
              ))}
            </ul>
            <Pagination
              base="/vocabulary/notebook"
              query={{ mode }}
              page={page}
              hasNext={page < 1000 && items.data.length > pageSize}
            />
          </>
        ) : (
          <>
            <p>Chưa có từ trong bộ lọc này.</p>
            <Pagination
              base="/vocabulary/notebook"
              query={{ mode }}
              page={page}
              hasNext={false}
            />
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
