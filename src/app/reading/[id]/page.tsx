import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { displayDate } from '@/features/learner/dates';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { ReportContentForm } from '@/features/admin/form';
import { ReadingArticle } from '@/features/reading/article';
import { readingLibrary, readingPayload } from '@/features/reading/data';
import { ReadingLabels } from '@/features/reading/labels';
import { safeReadingLink } from '@/features/reading/safe-link';

export const metadata = { title: 'Đọc tiếng Anh' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const [entry, payload] = await Promise.all([
    readingLibrary(client, { target: id }),
    readingPayload(client, id),
  ]);
  if (!entry.error && !entry.data.length) notFound();
  const article = entry.data[0];
  const url = safeReadingLink(article?.original_url);
  return (
    <LearnerPage
      title={article?.title ?? 'Bài đọc'}
      description="Đọc từng đoạn, tra từ trong ngữ cảnh và tự kiểm tra hiểu bài."
    >
      <div>
        <StudyLink href="/reading">Về thư viện đọc</StudyLink>
      </div>
      {article ? (
        <>
          <Panel title="Thông tin nguồn">
            <ReportContentForm target={id} />
            <ReadingLabels entry={article} />
            <p>
              {article.publisher}
              {article.author && <> · {article.author}</>} · Phiên bản{' '}
              {article.revision}
            </p>
            {article.original_updated_on && (
              <p>
                Cập nhật{' '}
                <time dateTime={article.original_updated_on}>
                  {displayDate(article.original_updated_on)}
                </time>
              </p>
            )}
            <p>
              Giấy phép: {article.rights_code} · Ghi công: {article.attribution}
            </p>
            {url && (
              <a href={url} rel="noreferrer">
                Đọc tại nguồn gốc
              </a>
            )}
          </Panel>
          {article.body_available ? (
            payload.error || !payload.data ? (
              <LoadFailure />
            ) : (
              <ReadingArticle entry={article} payload={payload.data} />
            )
          ) : (
            <p>
              {article.usage_mode === 'link_only'
                ? 'Bài này chỉ cung cấp liên kết tới nguồn.'
                : 'Phần thân bài hiện không có quyền hiển thị.'}
            </p>
          )}
        </>
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
