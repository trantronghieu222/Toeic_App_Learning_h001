import { requirePage } from '@/features/auth/server';
import { displayDate } from '@/features/learner/dates';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import type { AttemptSummary } from '@/features/listening/types';

export const metadata = { title: 'Thi TOEIC' };

export default async function Page() {
  const { client, account } = await requirePage();
  const result = await client.rpc('listening_attempts');
  const attempts = (result.data as AttemptSummary[] | null) ?? [];
  return (
    <LearnerPage
      title="Thi TOEIC"
      description="Tiếp tục phần Listening của lượt thi đang mở."
    >
      <Panel title="Lượt thi Listening đang mở">
        {result.error ? (
          <LoadFailure />
        ) : attempts.length ? (
          <ul className="learner-list">
            {attempts.map((attempt) => (
              <li key={attempt.id}>
                <StudyLink href={'/exams/' + attempt.id}>
                  {attempt.title}
                </StudyLink>
                <p>
                  Bắt đầu {displayDate(attempt.started_at, account.timezone)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p>Bạn chưa có lượt thi Listening đang mở.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
