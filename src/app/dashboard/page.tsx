import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Headphones,
  Layers3,
  RotateCcw,
  Target,
} from 'lucide-react';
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
import { localStudyDay } from '@/features/study/dates';
import { taskPath } from '@/features/study/notifications';
import { displayDate } from '@/features/learner/dates';
import { LearningArt } from '@/shared/learning-art';

export const metadata = { title: 'Tổng quan' };

const practiceLinks = [
  { href: '/practice', title: 'Luyện theo Part', icon: Headphones },
  { href: '/exams', title: 'Thi thử TOEIC', icon: ClipboardList },
  { href: '/results', title: 'Xem kết quả', icon: Target },
];

export default async function Page() {
  const { account, client } = await requirePage();
  const today = localStudyDay(account.timezone);
  const [vocabulary, tasks, story, news] = await Promise.all([
    vocabularyStats(client),
    studyTasks(client, account.id, 3),
    readingLibrary(client, { kind_filter: 'story' }),
    readingLibrary(client, { kind_filter: 'news' }),
  ]);
  const metrics = [
    {
      label: 'Mục tiêu TOEIC',
      value: account.target_score ?? 'Chưa đặt',
      icon: Target,
      href: '/profile',
    },
    {
      label: 'Từ đã ôn hôm nay',
      value: vocabulary.data?.reviewed_today ?? '—',
      icon: Layers3,
      href: '/vocabulary/notebook',
    },
    {
      label: 'Từ đến hạn ôn',
      value: vocabulary.data?.due ?? '—',
      icon: RotateCcw,
      href: '/vocabulary/review',
    },
  ];
  return (
    <LearnerPage
      title={`Chào ${account.display_name}`}
      description="Theo dõi tiến độ và chọn hoạt động học hôm nay."
    >
      <section className="dashboard-banner" aria-labelledby="dashboard-next">
        <div>
          <p className="section-eyebrow">Từ vựng mỗi ngày</p>
          <h2 id="dashboard-next">Học từ mới, nhớ lâu hơn</h2>
          <p>Dành vài phút ôn flashcard hoặc lưu thêm từ để luyện tập.</p>
          <div className="learner-actions">
            <Link className="primary-link" href="/vocabulary/review">
              Ôn flashcard <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <StudyLink href="/vocabulary">Khám phá từ mới</StudyLink>
          </div>
        </div>
        <LearningArt />
      </section>
      <dl className="dashboard-metrics">
        {metrics.map(({ label, value, icon: Icon, href }) => (
          <div key={label}>
            <span className="metric-icon">
              <Icon size={21} aria-hidden="true" />
            </span>
            <div>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
            <Link href={href} aria-label={`Xem ${label.toLowerCase()}`}>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        ))}
      </dl>
      {(vocabulary.error || !vocabulary.data) && <LoadFailure />}
      <div className="dashboard-columns">
        <Panel
          title="Nhiệm vụ cần thực hiện"
          icon={<CalendarDays size={21} aria-hidden="true" />}
        >
          {tasks.error ? (
            <LoadFailure />
          ) : tasks.data?.length ? (
            <ul className="learner-list dashboard-task-list">
              {tasks.data.map((task) => {
                const path = taskPath(task);
                return (
                  <li key={task.id}>
                    <div>
                      <strong>{task.title}</strong>
                      <p>
                        <time dateTime={task.due_on}>
                          {displayDate(task.due_on)}
                        </time>{' '}
                        · {task.minutes} phút
                        {task.due_on < today && ' · Quá hạn'}
                      </p>
                    </div>
                    {path && (
                      <Link
                        href={path}
                        aria-label={`Mở hoạt động ${task.title}`}
                      >
                        <ArrowRight size={17} aria-hidden="true" />
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="empty-note">Chưa có nhiệm vụ đang chờ.</p>
          )}
          <StudyLink href="/study-plan">Xem kế hoạch học</StudyLink>
        </Panel>
        <Panel
          title="Đọc tiếng Anh"
          icon={<BookOpen size={21} aria-hidden="true" />}
        >
          <ul className="learner-list dashboard-task-list">
            {[
              { name: 'Truyện ngắn', entry: story.data[0], error: story.error },
              { name: 'Tin tức', entry: news.data[0], error: news.error },
            ].map(({ name, entry, error }) => (
              <li key={name}>
                <div>
                  <strong>{name}</strong>
                  {error ? (
                    <p>Không tải được</p>
                  ) : entry ? (
                    <p>
                      <Link href={'/reading/' + entry.version_id}>
                        {entry.is_demo && 'Minh họa · '}
                        {entry.title}
                      </Link>
                      {name === 'Tin tức' && entry.original_published_on && (
                        <>
                          {' '}
                          ·{' '}
                          <time dateTime={entry.original_published_on}>
                            {displayDate(entry.original_published_on)}
                          </time>
                        </>
                      )}
                    </p>
                  ) : (
                    <p>Chưa có bài xuất bản</p>
                  )}
                </div>
                {entry && (
                  <Link
                    href={'/reading/' + entry.version_id}
                    aria-label={`Đọc ${entry.title}`}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {(story.error || news.error) && <LoadFailure />}
          <StudyLink href="/reading">Mở thư viện đọc</StudyLink>
        </Panel>
      </div>
      <Panel title="Luyện TOEIC">
        <nav className="dashboard-practice" aria-label="Luyện TOEIC">
          {practiceLinks.map(({ href, title, icon: Icon }) => (
            <Link key={href} href={href}>
              <Icon size={19} aria-hidden="true" />
              {title}
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </Panel>
    </LearnerPage>
  );
}
