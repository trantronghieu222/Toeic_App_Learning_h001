import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { LearnerPage, LoadFailure, StudyLink } from '@/features/learner/view';
import { courseLesson } from '@/features/courses/data';
import { CourseLesson } from '@/features/courses/lesson';

export const metadata = { title: 'Preview bài học' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; lessonId: string }>;
}) {
  const { client } = await requirePage();
  const { id, lessonId } = await params;
  if (!uuid.test(id) || !uuid.test(lessonId)) notFound();
  const result = await courseLesson(client, id, lessonId, true);
  if (!result.error && !result.data) notFound();
  return (
    <LearnerPage
      title={result.data?.title ?? 'Preview bài học'}
      description="Giao diện học viên của phiên bản đang biên tập."
    >
      <div>
        <StudyLink href={'/courses/editorial/' + id}>
          Về phiên bản khóa
        </StudyLink>
      </div>
      {result.data ? (
        <CourseLesson version={id} lesson={result.data} preview />
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
