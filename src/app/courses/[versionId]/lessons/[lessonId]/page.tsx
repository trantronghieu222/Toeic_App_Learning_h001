import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { courseLesson, courseOutline } from '@/features/courses/data';
import { CourseLesson } from '@/features/courses/lesson';

import { catalog } from '@/features/vocabulary/data';
import { WordList } from '@/features/vocabulary/display';

export const metadata = { title: 'Bài học' };

export default async function Page({
  params,
}: {
  params: Promise<{ versionId: string; lessonId: string }>;
}) {
  const { client } = await requirePage();
  const { versionId, lessonId } = await params;
  if (!uuid.test(versionId) || !uuid.test(lessonId)) notFound();
  const lesson = await courseLesson(client, versionId, lessonId);
  const course = lesson.data ? null : await courseOutline(client, versionId);
  const words =
    lesson.data && !lesson.data.archived
      ? await catalog(client, { source: { type: 'lesson', id: lessonId } })
      : null;
  if (!lesson.error && !course?.error && !lesson.data && !course?.data)
    notFound();
  if (!lesson.error && !lesson.data && course?.data?.enrolled) notFound();
  return (
    <LearnerPage
      title={lesson.data?.title ?? 'Bài học TOEIC'}
      description={lesson.data?.course ?? 'Ghi danh để truy cập bài học.'}
    >
      <div>
        <StudyLink href={'/courses/' + versionId}>
          Về tổng quan khóa học
        </StudyLink>
      </div>
      {lesson.error || course?.error ? (
        <LoadFailure />
      ) : lesson.data ? (
        <>
          <CourseLesson version={versionId} lesson={lesson.data} />
          {words?.error && (
            <Panel title="Từ vựng trong bài">
              <LoadFailure />
            </Panel>
          )}
          {!!words?.data.length && (
            <Panel title="Từ vựng trong bài">
              <WordList
                words={words.data.slice(0, 6)}
                source={{ type: 'lesson', id: lessonId }}
              />
              {words.data.length > 6 && (
                <StudyLink href={`/vocabulary?source=lesson&from=${lessonId}`}>
                  Xem tất cả từ trong bài
                </StudyLink>
              )}
            </Panel>
          )}
        </>
      ) : (
        <p>Hãy ghi danh từ trang tổng quan để mở nội dung bài.</p>
      )}
    </LearnerPage>
  );
}
