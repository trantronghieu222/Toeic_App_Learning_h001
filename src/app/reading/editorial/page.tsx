import { redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { editorialReading } from '@/features/reading/data';
import { DraftForm } from '@/features/reading/editorial-form';

export const metadata = { title: 'Biên tập bài đọc' };

export default async function Page() {
  const { client } = await requirePage();
  const result = await editorialReading(client);
  if (
    !result.error &&
    !result.data?.editor.length &&
    !result.data?.reviewer.length
  )
    redirect('/denied');
  return (
    <LearnerPage
      title="Biên tập bài đọc"
      description="Tạo bản nháp, gửi duyệt và theo dõi từng phiên bản."
    >
      <div>
        <StudyLink href="/reading">Về thư viện đọc</StudyLink>
      </div>
      {result.error || !result.data ? (
        <LoadFailure />
      ) : (
        <>
          {result.data.editor.length > 0 && (
            <Panel title="Tạo bản nháp">
              <DraftForm kinds={result.data.editor} />
            </Panel>
          )}
          <Panel title="Bài trong phạm vi được cấp">
            {result.data.entries.length ? (
              <ul className="learner-list">
                {result.data.entries.map((entry) => (
                  <li key={entry.id}>
                    <StudyLink href={`/reading/editorial/${entry.id}`}>
                      {entry.title} · v{entry.revision}
                    </StudyLink>
                    <p>
                      {entry.status === 'published'
                        ? 'Đã xuất bản'
                        : entry.approved_by
                          ? 'Đã duyệt, chờ xuất bản'
                          : entry.status === 'in_review'
                            ? 'Chờ duyệt'
                            : 'Bản nháp'}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có bài trong hàng đợi.</p>
            )}
          </Panel>
        </>
      )}
    </LearnerPage>
  );
}
