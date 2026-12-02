'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui';
import { courseActivity } from './actions';
import type { Activity } from './types';

export function CourseAction({
  version,
  lesson,
  activity,
  label,
  disabled = false,
  openLesson,
}: {
  version: string;
  lesson?: string;
  activity?: string;
  label: string;
  disabled?: boolean;
  openLesson?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  return (
    <div className="reading-control">
      <Button
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            try {
              const result = await courseActivity({
                version,
                lesson,
                activity,
              });
              setMessage(result.error ?? 'Đã lưu.');
              if (!result.error && openLesson)
                router.push(`/courses/${version}/lessons/${openLesson}`);
            } catch {
              setMessage('Không thể xác nhận đã lưu. Vui lòng thử lại.');
            }
          })
        }
      >
        {pending ? 'Đang lưu…' : label}
      </Button>
      <span role="status">{message}</span>
    </div>
  );
}

export function LessonMedia({
  version,
  lesson,
  activity,
  preview,
}: {
  version: string;
  lesson: string;
  activity: Activity;
  preview: boolean;
}) {
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const src = `/api/courses/${version}/media/${activity.id}${preview ? '?preview=1' : ''}`;
  const props = {
    src,
    controls: true,
    preload: 'metadata',
    onEnded: () => setEnded(true),
    onError: () => setFailed(true),
  };
  return (
    <>
      {failed ? (
        <div className="media-retry">
          <p role="alert">Không thể phát tệp.</p>
          <Button onClick={() => setFailed(false)}>Thử phát lại</Button>
        </div>
      ) : activity.mime?.startsWith('video/') ? (
        <video {...props} aria-label="Video bài học">
          {activity.captionLanguage && (
            <track
              kind="captions"
              src={src + (preview ? '&' : '?') + 'captions=1'}
              srcLang={activity.captionLanguage}
              label={
                activity.captionLanguage === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'
              }
            />
          )}
        </video>
      ) : (
        <audio {...props} aria-label="Âm thanh bài học" />
      )}
      {activity.transcript && (
        <details>
          <summary>Bản chép lời</summary>
          <p
            lang={activity.transcriptLanguage ?? undefined}
            className="lesson-body"
          >
            {activity.transcript}
          </p>
        </details>
      )}
      {!preview && !activity.completed && (
        <CourseAction
          version={version}
          lesson={lesson}
          activity={activity.id}
          label={ended ? 'Lưu hoàn thành' : 'Phát hết nội dung để hoàn thành'}
          disabled={!ended}
        />
      )}
    </>
  );
}

export function LessonQuiz({
  version,
  lesson,
  activity,
  preview,
}: {
  version: string;
  lesson: string;
  activity: Activity;
  preview: boolean;
}) {
  const [choice, setChoice] = useState('');
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!choice || preview || activity.completed) return;
        start(async () => {
          try {
            const result = await courseActivity({
              version,
              lesson,
              activity: activity.id,
              choice,
            });
            setMessage(
              result.error ??
                (result.correct ? 'Trả lời đúng.' : 'Chưa đúng, hãy thử lại.'),
            );
          } catch {
            setMessage('Không thể xác nhận đáp án.');
          }
        });
      }}
    >
      <fieldset
        disabled={preview || pending || activity.completed}
        className="reading-choices"
      >
        <legend lang="en">{activity.stem}</legend>
        {activity.choices?.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              required
              name={'quiz-' + activity.id}
              value={option.id}
              checked={choice === option.id}
              onChange={() => setChoice(option.id)}
            />
            <span lang="en">{option.body}</span>
          </label>
        ))}
      </fieldset>
      {!preview && !activity.completed && (
        <Button type="submit" disabled={pending || !choice}>
          Nộp câu trả lời
        </Button>
      )}
      <p role="status">{message}</p>
    </form>
  );
}
