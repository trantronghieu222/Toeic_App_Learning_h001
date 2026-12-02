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
import { CoursePractice } from '@/features/vocabulary/course-practice';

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
  const examples = words?.data.length
    ? await client
        .from('vocabulary_examples')
        .select('version_id,sentence_en,translation_vi')
        .in(
          'version_id',
          words.data.map((word) => word.version_id),
        )
        .order('position')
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
              {examples?.error ? (
                <LoadFailure />
              ) : (
                <CoursePractice
                  words={words.data.map((word) => ({
                    ...word,
                    example: examples?.data?.find(
                      (row) => row.version_id === word.version_id,
                    ),
                  }))}
                />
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
