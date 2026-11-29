import { requirePage } from '@/features/auth/server';
import { displayDate } from '@/features/learner/dates';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { practiceHistory, questionQueue } from '@/features/practice/data';
import { value, type Search } from '@/features/vocabulary/params';
import { StartPractice } from '@/features/practice/controls';

export const metadata = { title: 'Luyện TOEIC theo Part' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const search = await searchParams;
  const topic = value(search, 'topic', 100);
  const requested = Number(value(search, 'part', 1));
  const desired = Number(value(search, 'difficulty', 1));
  const difficulty =
    Number.isInteger(desired) && desired >= 1 && desired <= 5
      ? desired
      : undefined;
  const part =
    Number.isInteger(requested) && requested >= 1 && requested <= 7
      ? requested
      : 5;
  const { client, account } = await requirePage();
  const [history, queue] = await Promise.all([
    practiceHistory(client),
    account.roles.some((role) => role === 'editor' || role === 'reviewer')
      ? questionQueue(client)
      : null,
  ]);
  return (
    <LearnerPage
      title="Luyện TOEIC theo Part"
      description="Luyện Listening & Reading Parts 1–7 với câu hỏi luyện tập."
    >
      <nav className="learner-actions" aria-label="Luyện TOEIC">
        <StudyLink href="/practice/review">Ôn câu sai</StudyLink>
        <StudyLink href="/vocabulary/notebook">Sổ từ của tôi</StudyLink>
        {(queue?.data?.editor || queue?.data?.reviewer) && (
          <StudyLink href="/practice/editorial">Ngân hàng câu hỏi</StudyLink>
        )}
      </nav>
      <Panel title="Tạo phiên luyện">
        <StartPractice part={part} difficulty={difficulty} topic={topic} />
      </Panel>
      <Panel title="Tiếp tục phiên gần đây">
        {history.error ? (
          <LoadFailure />
        ) : history.data.length ? (
          <ul className="learner-list">
            {history.data.map((row) => (
              <li key={row.id}>
                <StudyLink href={'/practice/' + row.id}>
                  Part {row.part} ·{' '}
                  {displayDate(row.started_at, account.timezone)} ·{' '}
                  {row.answered}/{row.total} câu
                </StudyLink>
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có phiên luyện.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
