import { Panel, StudyLink } from '@/features/learner/view';
import { wordHref } from '@/features/vocabulary/display';
import { Progress } from '@/shared/ui';
import { CourseAction, LessonMedia, LessonQuiz } from './controls';
import type { Activity, Lesson } from './types';

function ActivityBody({
  activity,
  version,
  lesson,
  preview,
  archived,
}: {
  activity: Activity;
  version: string;
  lesson: string;
  preview: boolean;
  archived: boolean;
}) {
  if (!activity.available)
    return <p role="status">Nội dung hoặc tệp của hoạt động chưa khả dụng.</p>;
  if (activity.kind === 'media')
    return <LessonMedia {...{ activity, version, lesson, preview }} />;
  if (activity.target_kind === 'question')
    return <LessonQuiz {...{ activity, version, lesson, preview }} />;
  const target =
    activity.target &&
    (activity.target_kind === 'word'
      ? wordHref(
          activity.target,
          !preview && !archived ? { type: 'lesson', id: lesson } : undefined,
        )
      : '/reading/' + activity.target);
  return (
    <>
      {activity.body && (
        <p className="lesson-body" lang="en">
          {activity.body}
        </p>
      )}
      {target && (
        <StudyLink href={target}>{activity.title ?? 'Mở nội dung'}</StudyLink>
      )}
      {!preview && !activity.completed && (
        <CourseAction
          version={version}
          lesson={lesson}
          activity={activity.id}
          label={
            activity.target_kind === 'word'
              ? 'Xác nhận đã lưu từ'
              : activity.target
                ? 'Xác nhận đã đọc xong'
                : 'Đánh dấu hoàn thành'
          }
        />
      )}
    </>
  );
}

export function CourseLesson({
  version,
  lesson,
  preview = false,
}: {
  version: string;
  lesson: Lesson;
  preview?: boolean;
}) {
  return (
    <>
      <Panel
        title={preview ? 'Xem trước nội dung học viên' : 'Tiến độ bài học'}
      >
        {preview ? (
          <p>Chế độ xem trước không ghi tiến độ.</p>
        ) : (
          <>
            <Progress label="Tiến độ bài học" value={lesson.percent} />
            <p>
              {lesson.percent === 100
                ? 'Đã hoàn thành'
                : `Đã hoàn thành ${lesson.percent}%`}
            </p>
            {lesson.activities.length === 0 && lesson.percent < 100 ? (
              <CourseAction
                version={version}
                lesson={lesson.id}
                label="Đánh dấu đã đọc bài"
              />
            ) : (
              !lesson.started && (
                <CourseAction
                  version={version}
                  lesson={lesson.id}
                  label="Lưu bài này để học tiếp"
                />
              )
            )}
          </>
        )}
        {lesson.body && (
          <p className="lesson-body" lang="en">
            {lesson.body}
          </p>
        )}
      </Panel>
      {lesson.activities.map((activity, index) => {
        const kind =
          activity.kind === 'text'
            ? 'Đọc đoạn văn'
            : activity.kind === 'media'
              ? activity.mime?.startsWith('video/')
                ? 'Video'
                : 'Audio'
              : activity.target_kind === 'question'
                ? 'Quiz'
                : activity.target_kind === 'word'
                  ? 'Từ vựng'
                  : 'Bài đọc';
        return (
          <Panel key={activity.id} title={`${index + 1}. ${kind}`}>
            <p>
              {activity.required ? 'Bắt buộc' : 'Tùy chọn'}
              {activity.completed ? ' · Đã hoàn thành' : ''}
            </p>
            <ActivityBody
              activity={activity}
              version={version}
              lesson={lesson.id}
              preview={preview}
              archived={lesson.archived}
            />
          </Panel>
        );
      })}
      {lesson.next && (
        <div>
          <StudyLink
            href={
              preview
                ? `/courses/editorial/${version}/preview/${lesson.next}`
                : `/courses/${version}/lessons/${lesson.next}`
            }
          >
            Bài học tiếp theo
          </StudyLink>
        </div>
      )}
    </>
  );
}
