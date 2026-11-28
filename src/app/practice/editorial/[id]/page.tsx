import { notFound, redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { questionPreview, questionQueue } from '@/features/practice/data';
import { QuestionEditor, QuestionTransition } from '@/features/practice/editor';
import { QuestionFeedback, QuestionPrompt } from '@/features/practice/question';

export const metadata = { title: 'Xem trước câu hỏi' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, account } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [queue, preview] = await Promise.all([
    questionQueue(client, id),
    questionPreview(client, id),
  ]);
  if (!queue.error && !queue.data?.editor && !queue.data?.reviewer)
    redirect('/denied');
  const entry = queue.data?.entries[0];
  if (!queue.error && !entry) notFound();
  const question = preview.data;
  const canEdit = !!(
    entry?.author_id === account.id &&
    queue.data?.editor &&
    entry.status === 'draft'
  );
  const canReview = !!(
    entry &&
    entry.author_id !== account.id &&
    queue.data?.reviewer &&
    entry.status === 'in_review'
  );
  return (
    <LearnerPage
      title={entry?.title ?? 'Xem trước câu hỏi'}
      description={
        entry
          ? `Phiên bản ${entry.revision}`
          : 'Kiểm tra nội dung và quyền xuất bản.'
      }
    >
      <div>
        <StudyLink href="/practice/editorial">Về ngân hàng</StudyLink>
      </div>
      {queue.error || preview.error || !question ? (
        <LoadFailure />
      ) : (
        <>
          <Panel title="Xem trước và đáp án dành cho biên tập">
            <QuestionPrompt
              question={question}
              media={(purpose) =>
                `/api/practice/${id}/media/0/${purpose}?preview=1`
              }
            />
            <ol type="A" lang="en">
              {question.choices.map((choice) => (
                <li key={choice.id}>{choice.body}</li>
              ))}
            </ol>
            <QuestionFeedback question={question} />
            <p>
              Kỹ năng: {question.skill ?? 'Chưa có'} · Tags:{' '}
              {question.tags.join(', ') || '—'}
            </p>
          </Panel>
          <Panel title="Kiểm tra xuất bản">
            {question.rejection && (
              <p>Lý do trả câu gần nhất: {question.rejection}</p>
            )}
            {question.issues.length ? (
              <ul>
                {question.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            ) : (
              <p>Đã đáp ứng các điều kiện xuất bản.</p>
            )}
          </Panel>
          {canEdit && (
            <Panel title="Sửa bản nháp">
              <QuestionEditor id={id} question={question} />
            </Panel>
          )}
          {entry?.status === 'published' && queue.data?.editor && (
            <Panel title="Tạo phiên bản mới">
              <QuestionEditor previous={id} question={question} />
            </Panel>
          )}
          {(canEdit || canReview) && (
            <Panel title="Chuyển trạng thái">
              <QuestionTransition
                key={entry?.status}
                id={id}
                operations={
                  canEdit
                    ? ['submit']
                    : question.issues.length
                      ? ['reject']
                      : ['publish', 'reject']
                }
              />
            </Panel>
          )}
        </>
      )}
    </LearnerPage>
  );
}
