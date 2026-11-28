import { requirePage } from '@/features/auth/server';
import { studyTasks } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { readingLibrary } from '@/features/reading/data';
import { vocabularyStats } from '@/features/vocabulary/data';
import { displayDate, displayTimeZone } from '@/features/learner/dates';

export const metadata = { title: 'Tổng quan' };

export default async function Page() {
  const { account, client } = await requirePage();
  const now = new Date();
  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: displayTimeZone(account.timezone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const datePart = (type: string) =>
    todayParts.find((part) => part.type === type)?.value;
  const today = `${datePart('year')}-${datePart('month')}-${datePart('day')}`;
  const [vocabulary, tasks, story, news] = await Promise.all([
    vocabularyStats(client),
    studyTasks(client, account.id, 3, today),
    readingLibrary(client, { kind_filter: 'story' }),
    readingLibrary(client, { kind_filter: 'news' }),
  ]);
  const storyEntry = story.data[0];
  const newsEntry = news.data[0];
  return (
    <LearnerPage
      title={`Chào ${account.display_name}`}
      description="Học từ mới, ôn từ đến hạn và đọc tiếng Anh mỗi ngày."
    >
      <div className="learner-grid">
        <Panel title="Học và ôn từ vựng">
          <dl className="learner-metrics">
            <div>
              <dt>Mục tiêu từ mới</dt>
              <dd>Chưa thiết lập</dd>
            </div>
            <div>
              <dt>Từ đã ôn hôm nay</dt>
              <dd>{vocabulary.data?.reviewed_today ?? '—'}</dd>
            </div>
            <div>
              <dt>Từ đến hạn ôn</dt>
              <dd>{vocabulary.data?.due ?? '—'}</dd>
            </div>
          </dl>
          {(vocabulary.error || !vocabulary.data) && <LoadFailure />}
          <div className="learner-actions">
            <StudyLink href="/vocabulary">Khám phá từ mới</StudyLink>
            <StudyLink href="/vocabulary/review">Ôn flashcard</StudyLink>
          </div>
        </Panel>
        <Panel title="Lịch học sắp tới">
          {tasks.error ? (
            <LoadFailure />
          ) : tasks.data?.length ? (
            <ul className="learner-list">
              {tasks.data.map((task) => (
                <li key={task.id}>
                  <strong>{task.title}</strong>
                  <br />
                  <time dateTime={task.due_on}>
                    {displayDate(task.due_on)}
                  </time>{' '}
                  · {task.minutes} phút
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có nhiệm vụ sắp tới.</p>
          )}
          <StudyLink href="/study-plan">Xem kế hoạch học</StudyLink>
        </Panel>
        <Panel title="Đọc tiếng Anh">
          <dl className="learner-metrics">
            <div>
              <dt>Truyện ngắn</dt>
              <dd>
                {story.error ? (
                  'Không tải được'
                ) : storyEntry ? (
                  <StudyLink href={'/reading/' + storyEntry.version_id}>
                    {storyEntry.is_demo && 'Demo · '}
                    {storyEntry.title}
                  </StudyLink>
                ) : (
                  'Chưa có truyện xuất bản'
                )}
              </dd>
            </div>
            <div>
              <dt>Tin tức</dt>
              <dd>
                {news.error ? (
                  'Không tải được'
                ) : newsEntry ? (
                  <StudyLink href={'/reading/' + newsEntry.version_id}>
                    {newsEntry.is_demo && 'Demo · '}
                    {newsEntry.title}
                    {newsEntry.original_published_on &&
                      ' · ' + displayDate(newsEntry.original_published_on)}
                  </StudyLink>
                ) : (
                  'Chưa có tin xuất bản'
                )}
              </dd>
            </div>
          </dl>
          {(story.error || news.error) && <LoadFailure />}
          <StudyLink href="/reading">Mở khu vực đọc</StudyLink>
        </Panel>
        <Panel title="Luyện TOEIC">
          <div className="learner-actions">
            <StudyLink href="/practice">Luyện theo Part</StudyLink>
            <StudyLink href="/exams">Thi thử</StudyLink>
            <StudyLink href="/results">Xem kết quả</StudyLink>
          </div>
        </Panel>
      </div>
    </LearnerPage>
  );
}
