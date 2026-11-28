import { notFound, redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import {
  courseDraft,
  courseEditorial,
  courseOutline,
} from '@/features/courses/data';
import { CourseEditor, CourseTransition } from '@/features/courses/editor';

export const metadata = { title: 'Biên tập khóa học' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, account } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [queue, draft, outline] = await Promise.all([
    courseEditorial(client, id),
    courseDraft(client, id),
    courseOutline(client, id, true),
  ]);
  if (
    !queue.error &&
    !queue.data?.admin &&
    !queue.data?.editor &&
    !queue.data?.reviewer
  )
    redirect('/denied');
  const entry = queue.data?.entries.find((item) => item.id === id);
  if (!queue.error && !entry) notFound();
  const edit = !!(
    entry &&
    !entry.archived &&
    queue.data?.editor &&
    entry.author_id === account.id
  );
  const review = !!(
    entry &&
    !entry.archived &&
    queue.data?.reviewer &&
    entry.author_id !== account.id &&
    entry.status === 'in_review'
  );
  const operations: ('submit' | 'approve_publish' | 'reject' | 'archive')[] =
    [];
  if (edit && entry?.status === 'draft') operations.push('submit');
  if (review) {
    if (draft.data?.issues.length === 0) operations.push('approve_publish');
    operations.push('reject');
  }
  if (queue.data?.admin && entry && !entry.archived) operations.push('archive');
  return (
    <LearnerPage
      title={entry?.title ?? 'Biên tập khóa học'}
      description={
        entry ? `Phiên bản ${entry.revision}` : 'Tải phiên bản khóa học.'
      }
    >
      <div>
        <StudyLink href="/courses/editorial">Về quản trị khóa học</StudyLink>
      </div>
      {(queue.error || draft.error || outline.error) && <LoadFailure />}
      {draft.data && (
        <Panel title="Kiểm tra trước khi xuất bản">
          {draft.data.rejection && (
            <p>Lý do trả gần nhất: {draft.data.rejection}</p>
          )}
          {draft.data.issues.length ? (
            <ul>
              {draft.data.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : (
            <p>Đã đủ metadata và nội dung khả dụng.</p>
          )}
        </Panel>
      )}
      {outline.data && (
        <Panel title="Xem trước dưới vai trò học viên">
          <p>{outline.data.summary}</p>
          {outline.data.modules.map((module) => (
            <section key={module.id}>
              <h3>{module.title}</h3>
              <ul className="learner-list">
                {module.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <StudyLink
                      href={`/courses/editorial/${id}/preview/${lesson.id}`}
                    >
                      {lesson.title}
                    </StudyLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Panel>
      )}
      {draft.data && edit && entry?.status === 'draft' && (
        <Panel title="Sửa bản nháp">
          <CourseEditor draft={draft.data} id={id} />
        </Panel>
      )}
      {draft.data &&
        queue.data?.editor &&
        entry?.status === 'published' &&
        !entry.archived && (
          <Panel title="Tạo phiên bản mới">
            <CourseEditor draft={draft.data} previous={id} />
          </Panel>
        )}
      {entry && operations.length > 0 && (
        <Panel title="Chuyển trạng thái">
          <CourseTransition
            key={entry.status + '-' + entry.archived}
            id={id}
            root={entry.root}
            operations={operations}
          />
        </Panel>
      )}
    </LearnerPage>
  );
}
