import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { published, uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';

import { WordList } from '@/features/vocabulary/display';
import { catalog } from '@/features/vocabulary/data';

export const metadata = { title: 'Tổng quan bài học' };

export default async function Page({
  params,
}: {
  params: Promise<{ versionId: string; lessonId: string }>;
}) {
  const { client } = await requirePage();
  const { versionId, lessonId } = await params;
  if (!uuid.test(versionId) || !uuid.test(lessonId)) notFound();

  const [course, lesson, words] = await Promise.all([
    published(client, 'course').eq('id', versionId).maybeSingle(),
    client
      .from('lessons')
      .select('title,body')
      .eq('version_id', versionId)
      .eq('id', lessonId)
      .maybeSingle(),
    catalog(client, { source: { type: 'lesson', id: lessonId } }),
  ]);
  if ((!course.error && !course.data) || (!lesson.error && !lesson.data))
    notFound();

  return (
    <LearnerPage
      title={
        course.data && lesson.data ? lesson.data.title : 'Tổng quan bài học'
      }
      description={course.data?.title ?? 'Nội dung bài học TOEIC'}
    >
      <div>
        <StudyLink href={`/courses/${versionId}`}>
          Về tổng quan khóa học
        </StudyLink>
      </div>
      <Panel title="Bài học">
        {course.error || lesson.error ? (
          <LoadFailure />
        ) : (
          <p className="lesson-body">
            {lesson.data?.body.trim() || 'Chưa có nội dung bài học.'}
          </p>
        )}
      </Panel>
      {course.data && lesson.data && (
        <Panel title="Từ vựng trong bài">
          {words.error ? (
            <LoadFailure />
          ) : (
            <>
              <WordList
                words={words.data.slice(0, 6)}
                source={{ type: 'lesson', id: lessonId }}
              />
              {words.data.length > 6 && (
                <StudyLink href={`/vocabulary?source=lesson&from=${lessonId}`}>
                  Xem tất cả từ trong bài
                </StudyLink>
              )}
            </>
          )}
        </Panel>
      )}
    </LearnerPage>
  );
}
