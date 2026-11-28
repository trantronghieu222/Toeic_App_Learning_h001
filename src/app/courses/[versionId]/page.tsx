import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { published, uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';

export const metadata = { title: 'Tổng quan khóa học' };

export default async function Page({
  params,
}: {
  params: Promise<{ versionId: string }>;
}) {
  const { client } = await requirePage();
  const { versionId } = await params;
  if (!uuid.test(versionId)) notFound();

  const [course, details, modules, lessons] = await Promise.all([
    published(client, 'course').eq('id', versionId).maybeSingle(),
    client
      .from('course_versions')
      .select('summary,level')
      .eq('version_id', versionId)
      .maybeSingle(),
    client
      .from('course_modules')
      .select('id,title')
      .eq('version_id', versionId)
      .order('position'),
    client
      .from('lessons')
      .select('id,module_id,title')
      .eq('version_id', versionId)
      .order('position'),
  ]);
  if (!course.error && !course.data) notFound();

  return (
    <LearnerPage
      title={course.data?.title ?? 'Tổng quan khóa học'}
      description={
        (course.data && details.data?.summary) || 'Xem nội dung và các bài học.'
      }
    >
      <div>
        <StudyLink href="/courses">Về danh mục khóa học</StudyLink>
      </div>
      <Panel title="Nội dung khóa học">
        {course.error || details.error || modules.error || lessons.error ? (
          <LoadFailure />
        ) : (
          <>
            {details.data && <p>Trình độ: {details.data.level}</p>}
            {modules.data.length ? (
              modules.data.map((module) => {
                const items = lessons.data.filter(
                  (lesson) => lesson.module_id === module.id,
                );
                return (
                  <section key={module.id}>
                    <h3>{module.title}</h3>
                    {items.length ? (
                      <ol className="learner-list">
                        {items.map((lesson) => (
                          <li key={lesson.id}>
                            <StudyLink
                              href={`/courses/${versionId}/lessons/${lesson.id}`}
                            >
                              {lesson.title}
                            </StudyLink>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p>Chưa có bài học trong phần này.</p>
                    )}
                  </section>
                );
              })
            ) : (
              <p>Chưa có nội dung bài học.</p>
            )}
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
