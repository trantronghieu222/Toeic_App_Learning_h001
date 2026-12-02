import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { courseOutline } from '@/features/courses/data';
import { CourseAction } from '@/features/courses/controls';

export const metadata = { title: 'Tổng quan khóa học' };

export default async function Page({
  params,
}: {
  params: Promise<{ versionId: string }>;
}) {
  const { client } = await requirePage();
  const { versionId } = await params;
  if (!uuid.test(versionId)) notFound();
  const result = await courseOutline(client, versionId);
  if (!result.error && !result.data) notFound();
  const course = result.data;
  return (
    <LearnerPage
      title={course?.title ?? 'Tổng quan khóa học'}
      description={course?.summary ?? 'Xem nội dung khóa học.'}
    >
      <div>
        <StudyLink href="/courses">Về danh mục khóa học</StudyLink>
      </div>
      {course ? (
        <>
          <Panel title="Thông tin khóa học">
            <p>
              {course.is_demo && 'Demo · '}
              {course.level} · Phiên bản {course.revision}
              {course.archived && ' · Đã lưu trữ'}
            </p>
            {course.goal_score && <p>Mục tiêu TOEIC {course.goal_score}</p>}
            {course.duration_minutes && (
              <p>Thời lượng dự kiến {course.duration_minutes} phút</p>
            )}
            {course.enrolled ? (
              course.resume ? (
                <StudyLink
                  href={`/courses/${versionId}/lessons/${course.resume}`}
                >
                  Tiếp tục học
                </StudyLink>
              ) : (
                <p>Đã hoàn thành tất cả bài học.</p>
              )
            ) : (
              <CourseAction
                version={versionId}
                openLesson={
                  course.modules.flatMap((module) => module.lessons)[0]?.id
                }
                label="Ghi danh và vào học"
              />
            )}
          </Panel>
          <Panel title="Nội dung khóa học">
            {course.modules.length ? (
              course.modules.map((module) => (
                <section key={module.id}>
                  <h3>{module.title}</h3>
                  <ol className="learner-list">
                    {module.lessons.map((lesson) => (
                      <li key={lesson.id}>
                        {course.enrolled ? (
                          <StudyLink
                            href={`/courses/${versionId}/lessons/${lesson.id}`}
                          >
                            {lesson.title}
                          </StudyLink>
                        ) : (
                          lesson.title
                        )}
                        {lesson.percent !== null && (
                          <>
                            {' '}
                            ·{' '}
                            {lesson.percent === 100
                              ? 'Hoàn thành'
                              : `${lesson.percent}%`}
                          </>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              ))
            ) : (
              <p>Chưa có nội dung bài học.</p>
            )}
          </Panel>
        </>
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
