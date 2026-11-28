'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/shared/ui';
import { readingAction } from './actions';
import type { Answer, Question } from './types';

export function ReadingControl({
  id,
  section,
  finish,
  mark,
}: {
  id: string;
  section?: number;
  finish?: boolean;
  mark?: string;
}) {
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      try {
        const result = await readingAction(
          mark
            ? { kind: 'mark', id, mark }
            : {
                kind: 'progress',
                id,
                section: section ?? 0,
                finish: finish ?? false,
              },
        );
        setMessage(
          result.error ??
            (mark
              ? 'Đã lưu từ và câu vào sổ.'
              : finish
                ? 'Đã đánh dấu đọc xong.'
                : 'Đã lưu vị trí đọc.'),
        );
      } catch {
        setMessage('Không thể xác nhận đã lưu. Vui lòng thử lại.');
      }
    });
  return (
    <div className="reading-control">
      <Button onClick={run} disabled={pending}>
        {pending
          ? 'Đang lưu…'
          : mark
            ? 'Lưu từ vào sổ'
            : finish
              ? 'Đánh dấu đọc xong'
              : 'Lưu đến đoạn này'}
      </Button>
      <span role="status">{message}</span>
    </div>
  );
}

export function ReadingQuestion({
  id,
  question,
}: {
  id: string;
  question: Question;
}) {
  const [selected, setSelected] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(question.answer);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!selected || answer) return;
        setError('');
        start(async () => {
          try {
            const result = await readingAction({
              kind: 'answer',
              id,
              question: question.id,
              choice: selected,
            });
            if (result.answer) setAnswer(result.answer);
            else setError(result.error ?? 'Không nhận được kết quả.');
          } catch {
            setError('Không thể xác nhận đáp án. Vui lòng thử lại.');
          }
        });
      }}
    >
      <fieldset disabled={pending || !!answer} className="reading-choices">
        <legend>
          <span>{question.skill === 'main_idea' ? 'Ý chính' : 'Chi tiết'}</span>{' '}
          · <span lang="en">{question.stem}</span>
        </legend>
        {question.choices.map((choice) => (
          <label key={choice.id}>
            <input
              type="radio"
              name={`choice-${question.id}`}
              value={choice.id}
              checked={(answer?.choice ?? selected) === choice.id}
              onChange={() => setSelected(choice.id)}
              required
            />
            <span lang="en">{choice.body}</span>
          </label>
        ))}
      </fieldset>
      {!answer && (
        <Button type="submit" disabled={pending || !selected}>
          {pending ? 'Đang nộp…' : 'Nộp câu trả lời'}
        </Button>
      )}
      {answer && (
        <p role="status">
          <strong>
            {answer.correct ? 'Trả lời đúng' : 'Trả lời chưa đúng'}.
          </strong>{' '}
          {answer.explanation}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
