import { Panel } from '@/features/learner/view';
import type { Snapshot } from './types';

const sections = { listening: 'Listening', reading: 'Reading' };

export function ExamResultView({ exam }: { exam: Snapshot }) {
  const result = exam.result;
  if (!result)
    return (
      <Panel title="Kết quả">
        <p>Lượt thi đã kết thúc. Chưa có kết quả chấm.</p>
      </Panel>
    );
  return (
    <>
      <Panel
        title={
          exam.status === 'timed_out'
            ? 'Đã chấm khi hết thời gian'
            : 'Đã nộp và chấm bài'
        }
      >
        <p>
          <strong>
            Đây là kết quả luyện tập. Kết quả không phải chứng chỉ hoặc điểm
            chính thức của ETS.
          </strong>
        </p>
        <p>
          Đúng {result.correct} · Sai {result.incorrect} · Bỏ trống{' '}
          {result.omitted}
        </p>
        {result.listening !== null && result.reading !== null ? (
          <p>
            Điểm luyện tập ước tính {result.listening + result.reading} ·
            Listening {result.listening} · Reading {result.reading}
            {result.scale && (
              <>
                {' '}
                · {result.scale} v{result.scaleRevision}
              </>
            )}
          </p>
        ) : (
          <p>
            Điểm thô: {result.correct}/
            {result.correct + result.incorrect + result.omitted}.
          </p>
        )}
      </Panel>
      <Panel title="Phân tích theo phần và Part">
        <div className="exam-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Phần</th>
                <th scope="col">Đúng</th>
                <th scope="col">Sai</th>
                <th scope="col">Bỏ trống</th>
              </tr>
            </thead>
            <tbody>
              {result.breakdown?.map((entry) => (
                <tr key={entry.section + '-' + entry.part}>
                  <th scope="row">
                    {entry.part === null
                      ? sections[entry.section]
                      : `Part ${entry.part}`}
                  </th>
                  <td>{entry.correct}</td>
                  <td>{entry.incorrect}</td>
                  <td>{entry.omitted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {exam.items.some((item) => item.feedback) && (
        <Panel title="Giải thích đáp án">
          <ol className="learner-list">
            {exam.items
              .filter((item) => item.feedback)
              .map((item) => {
                const correct = item.options?.find(
                  (option) => option.id === item.feedback?.correctChoice,
                )?.position;
                return (
                  <li key={item.position} value={item.position}>
                    <details>
                      <summary>
                        Câu {item.position} · Part {item.part}
                      </summary>
                      <p lang="en">{item.stem}</p>
                      <p>
                        Đáp án:{' '}
                        {correct ? String.fromCharCode(64 + correct) : '—'}
                      </p>
                      <p>{item.feedback?.explanation}</p>
                      {item.feedback?.transcript && (
                        <details>
                          <summary>Bản chép lời</summary>
                          <p lang="en" className="lesson-body">
                            {item.feedback.transcript}
                          </p>
                        </details>
                      )}
                    </details>
                  </li>
                );
              })}
          </ol>
        </Panel>
      )}
    </>
  );
}
