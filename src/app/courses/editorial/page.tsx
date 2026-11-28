import { redirect } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { courseEditorial } from '@/features/courses/data';
import { Pagination } from '@/features/vocabulary/display';
import { pageNumber, type Search } from '@/features/vocabulary/params';
import { CourseEditor } from '@/features/courses/editor';

export const metadata = { title: 'Quản trị khóa học' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const page = pageNumber(await searchParams);
  const { client } = await requirePage();
  const result = await courseEditorial(client, undefined, (page - 1) * 24);
  if (
    !result.error &&
    !result.data?.editor &&
    !result.data?.reviewer &&
    !result.data?.admin
  )
    redirect('/denied');
  return (
    <LearnerPage
      title="Quản trị khóa học"
      description="Soạn nội dung, xem trước và duyệt từng phiên bản."
    >
      <div>
        <StudyLink href="/courses">Về danh mục khóa học</StudyLink>
      </div>
      {result.error || !result.data ? (
        <LoadFailure />
      ) : (
        <>
          <Panel title="Các phiên bản trong phạm vi được cấp">
            {result.data.entries.length ? (
              <ul className="learner-list">
                {result.data.entries.slice(0, 24).map((entry) => (
                  <li key={entry.id}>
                    <StudyLink href={'/courses/editorial/' + entry.id}>
                      {entry.title} · v{entry.revision}
                    </StudyLink>
                    <p>
                      {entry.archived
                        ? 'Đã lưu trữ'
                        : entry.status === 'published'
                          ? 'Đã xuất bản'
                          : entry.status === 'in_review'
                            ? 'Chờ duyệt'
                            : 'Bản nháp'}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có khóa học để quản lý.</p>
            )}
            <Pagination
              base="/courses/editorial"
              query={{}}
              page={page}
              hasNext={page < 1000 && result.data.entries.length > 24}
            />
          </Panel>
          {result.data.editor && (
            <Panel title="Tạo khóa học">
              <CourseEditor />
            </Panel>
          )}
        </>
      )}
    </LearnerPage>
  );
}
