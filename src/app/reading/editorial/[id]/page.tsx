import { notFound, redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { editorialReading } from '@/features/reading/data';
import { DraftForm, ReviewForm } from '@/features/reading/editorial-form';
import { safeReadingLink } from '@/features/reading/safe-link';

export const metadata = { title: 'Duyệt phiên bản bài đọc' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, account } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const result = await editorialReading(client, id);
  if (
    !result.error &&
    !result.data?.editor.length &&
    !result.data?.reviewer.length
  )
    redirect('/denied');
  const entry = result.data?.entries[0];
  if (!result.error && !entry) notFound();
  const canEdit = !!(
    entry &&
    result.data?.editor.includes(entry.kind) &&
    entry.author_id === account.id
  );
  const draft = canEdit && entry?.status === 'draft';
  const canReview = !!(
    entry &&
    result.data?.reviewer.includes(entry.kind) &&
    entry.status === 'in_review' &&
    entry.author_id !== account.id
  );
  const url = safeReadingLink(entry?.original_url);
  return (
    <LearnerPage
      title={entry?.title ?? 'Duyệt bài đọc'}
      description={
        entry ? `Phiên bản ${entry.revision}` : 'Tải nội dung biên tập.'
      }
    >
      <div>
        <StudyLink href="/reading/editorial">Về danh sách biên tập</StudyLink>
      </div>
      {entry ? (
        <>
          {entry.rejection && (
            <Panel title="Lý do trả bản gần nhất">
              <p>{entry.rejection}</p>
            </Panel>
          )}
          <Panel title="Nội dung và giấy phép">
            <p>
              {entry.status === 'published'
                ? 'Đã xuất bản'
                : entry.approved_by
                  ? 'Đã duyệt, chờ xuất bản'
                  : entry.status === 'in_review'
                    ? 'Chờ duyệt'
                    : 'Bản nháp'}
            </p>
            <p>
              {entry.publisher}
              {entry.author && ' · ' + entry.author} · {entry.usage_mode}
            </p>
            <p>
              {entry.rights_code} · {entry.attribution}
            </p>
            {entry.original_published_on && (
              <p>
                Ngày đăng: {entry.original_published_on} · Cập nhật:{' '}
                {entry.original_updated_on ?? '—'}
              </p>
            )}
            {entry.valid_until && <p>Hạn sử dụng: {entry.valid_until}</p>}
            {url && (
              <a href={url} rel="noreferrer">
                Kiểm tra URL gốc
              </a>
            )}
            {entry.sections?.map((text, index) => (
              <p lang="en" className="lesson-body" key={index}>
                {text}
              </p>
            ))}
            {!!entry.marks?.length && (
              <details>
                <summary>Từ đánh dấu ({entry.marks.length})</summary>
                <pre>{JSON.stringify(entry.marks, null, 2)}</pre>
              </details>
            )}
            {!!entry.questions?.length && (
              <details>
                <summary>Câu hỏi liên kết ({entry.questions.length})</summary>
                <pre>{JSON.stringify(entry.questions, null, 2)}</pre>
              </details>
            )}
          </Panel>
          {draft && (
            <Panel title="Chỉnh sửa bản nháp">
              <DraftForm kinds={[entry.kind]} entry={entry} />
            </Panel>
          )}
          {(draft || canReview) && (
            <Panel title="Chuyển trạng thái">
              <ReviewForm
                key={entry.status + '-' + entry.approved_by}
                id={entry.id}
                operations={
                  draft
                    ? ['submit']
                    : entry.approved_by === account.id
                      ? ['publish', 'reject']
                      : entry.approved_by
                        ? ['reject']
                        : ['approve', 'reject']
                }
              />
            </Panel>
          )}
          {entry.status === 'published' &&
            result.data?.editor.includes(entry.kind) && (
              <Panel title="Tạo phiên bản mới">
                <DraftForm kinds={[entry.kind]} previous={entry} />
              </Panel>
            )}
        </>
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
