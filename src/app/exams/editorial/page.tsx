import { redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { ExamEditor, ExamWorkflow, HideExam } from '@/features/exams/editor';
import { value, type Search } from '@/features/vocabulary/params';
import type { Draft, DraftKind, Editorial } from '@/features/exams/types';

export const metadata = { title: 'Quản lý đề và bảng quy đổi' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client, account } = await requirePage();
  const id = value(await searchParams, 'draft', 36);
  const [queue, current] = await Promise.all([
    client.rpc('exam_editorial'),
    uuid.test(id) ? client.rpc('exam_draft', { target: id }) : null,
  ]);
  const permissions = queue.data as Editorial | null;
  const draft = current?.data as Draft | null;
  const kinds: DraftKind[] = [];
  if (permissions?.editTest) kinds.push('test');
  if (permissions?.editScale) kinds.push('score_table');
  if (
    !queue.error &&
    !(
      kinds.length ||
      permissions?.admin ||
      permissions?.reviewTest ||
      permissions?.reviewScale
    )
  )
    redirect('/denied');
  const review =
    !!draft &&
    draft.status === 'in_review' &&
    draft.author !== account.id &&
    (draft.kind === 'test'
      ? permissions?.reviewTest
      : permissions?.reviewScale);
  const edit =
    !!draft &&
    draft.status === 'draft' &&
    draft.author === account.id &&
    kinds.includes(draft.kind);
  return (
    <LearnerPage
      title="Quản lý đề và bảng quy đổi"
      description="Tạo phiên bản, gửi duyệt và xuất bản theo phạm vi được cấp."
    >
      <div>
        <StudyLink href="/exams">Về danh mục đề thi</StudyLink>
      </div>
      {queue.error ? (
        <LoadFailure />
      ) : (
        <Panel title="Phiên bản trong phạm vi">
          {permissions?.entries.length ? (
            <ul className="learner-list">
              {permissions.entries.map((entry) => (
                <li key={entry.id}>
                  <StudyLink href={'/exams/editorial?draft=' + entry.id}>
                    {entry.title} · v{entry.revision} · {entry.status}
                  </StudyLink>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có phiên bản.</p>
          )}
        </Panel>
      )}
      {current?.error && <LoadFailure />}
      {draft && (
        <Panel title={draft.title + ' · v' + draft.revision}>
          {draft.note && <p>Lý do trả gần nhất: {draft.note}</p>}
          {!edit && (
            <pre className="lesson-body">
              {JSON.stringify(draft.config, null, 2)}
            </pre>
          )}
          {edit && <ExamEditor kinds={[draft.kind]} draft={draft} id={id} />}
          {(review || edit) && (
            <ExamWorkflow key={id + draft.status} id={id} review={!!review} />
          )}
          {draft.status === 'published' && kinds.includes(draft.kind) && (
            <details>
              <summary>Tạo phiên bản mới</summary>
              <ExamEditor kinds={[draft.kind]} draft={draft} previous={id} />
            </details>
          )}
        </Panel>
      )}
      {!draft && !!kinds.length && (
        <Panel title="Tạo bản nháp">
          <ExamEditor kinds={kinds} />
        </Panel>
      )}
      {permissions?.admin && (
        <Panel title="Ẩn lượt thi">
          <HideExam />
        </Panel>
      )}
    </LearnerPage>
  );
}
