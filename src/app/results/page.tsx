import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { displayDate } from '@/features/learner/dates';

export const metadata = { title: 'Kết quả học tập' };
const modes: Record<string, string> = {
  practice: 'Luyện tập',
  mock: 'Thi thử',
  placement: 'Đánh giá đầu vào',
  mini: 'Bài thi ngắn',
};

export default async function Page() {
  const { account, client } = await requirePage();
  const attempts = await client
    .from('my_attempts')
    .select('id,mode,closed_at')
    .eq('profile_id', account.id)
    .not('closed_at', 'is', null)
    .order('closed_at', { ascending: false })
    .order('id')
    .limit(20);
  const scores = attempts.data?.length
    ? await client
        .from('attempt_results')
        .select(
          'attempt_id,correct_count,incorrect_count,omitted_count,estimated_listening,estimated_reading',
        )
        .in(
          'attempt_id',
          attempts.data.map(({ id }) => id),
        )
    : null;
  const byAttempt = new Map(scores?.data?.map((row) => [row.attempt_id, row]));

  return (
    <LearnerPage
      title="Kết quả học tập"
      description="Xem các lượt làm bài đã kết thúc và điểm TOEIC ước tính."
    >
      <Panel title="Lượt làm bài gần đây">
        <p>
          Kết quả luyện tập, không phải chứng chỉ hoặc điểm chính thức của ETS.
        </p>
        {attempts.error ? (
          <LoadFailure />
        ) : attempts.data.length ? (
          <>
            {scores?.error && <LoadFailure />}
            <ul className="learner-list">
              {attempts.data.map((attempt) => {
                const result = byAttempt.get(attempt.id);
                return (
                  <li key={attempt.id}>
                    <h3>{modes[attempt.mode] ?? 'Lượt làm bài'}</h3>
                    {['mini', 'mock'].includes(attempt.mode) && (
                      <StudyLink href={'/exams/' + attempt.id}>
                        Xem phân tích lượt thi
                      </StudyLink>
                    )}
                    <time dateTime={attempt.closed_at}>
                      {displayDate(attempt.closed_at, account.timezone)}
                    </time>
                    {result ? (
                      <>
                        <p>
                          Đúng {result.correct_count} · Sai{' '}
                          {result.incorrect_count} · Bỏ qua{' '}
                          {result.omitted_count}
                        </p>
                        {result.estimated_listening !== null &&
                          result.estimated_reading !== null && (
                            <p>
                              Điểm ước tính: Listening{' '}
                              {result.estimated_listening ?? '—'} · Reading{' '}
                              {result.estimated_reading}
                            </p>
                          )}
                      </>
                    ) : (
                      <p>
                        {scores?.error
                          ? 'Không tải được điểm.'
                          : 'Chưa có kết quả chấm điểm.'}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            <p>Chưa có lượt làm bài đã kết thúc.</p>
            <StudyLink href="/practice">Đến khu vực luyện tập</StudyLink>
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
