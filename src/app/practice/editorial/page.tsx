import { redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { questionQueue } from '@/features/practice/data';
import { QuestionEditor } from '@/features/practice/editor';
import { Pagination } from '@/features/vocabulary/display';
import { pageNumber, type Search } from '@/features/vocabulary/params';

export const metadata = { title: 'Ngân hàng câu hỏi' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client } = await requirePage();
  const page = pageNumber(await searchParams);
  const queue = await questionQueue(client, undefined, (page - 1) * 24);
  if (!queue.error && !queue.data?.editor && !queue.data?.reviewer)
    redirect('/denied');
  return (
    <LearnerPage
      title="Ngân hàng câu hỏi"
      description="Soạn và kiểm tra câu hỏi luyện tập theo phiên bản."
    >
      <div>
        <StudyLink href="/practice">Về luyện TOEIC</StudyLink>
      </div>
      {queue.error || !queue.data ? (
        <LoadFailure />
      ) : (
        <>
          <Panel title="Câu hỏi được cấp quyền">
            {queue.data.entries.length ? (
              <ul className="learner-list">
                {queue.data.entries.slice(0, 24).map((entry) => (
                  <li key={entry.id}>
                    <StudyLink href={'/practice/editorial/' + entry.id}>
                      Part {entry.part} · {entry.title} · v{entry.revision}
                    </StudyLink>
                    <p>
                      {entry.topic} ·{' '}
                      {entry.status === 'published'
                        ? 'Đã xuất bản'
                        : entry.status === 'in_review'
                          ? 'Chờ duyệt'
                          : 'Bản nháp'}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có câu hỏi trong phạm vi.</p>
            )}
            <Pagination
              base="/practice/editorial"
              query={{}}
              page={page}
              hasNext={page < 1000 && queue.data.entries.length > 24}
            />
          </Panel>
          {queue.data.editor && (
            <Panel title="Tạo câu hỏi">
              <QuestionEditor />
            </Panel>
          )}
        </>
      )}
    </LearnerPage>
  );
}
