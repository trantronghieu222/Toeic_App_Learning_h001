import Image from 'next/image';
import { safeReadingLink } from '@/features/reading/safe-link';
import { ListeningPlayer } from '@/features/listening/player';
import type { Question } from './types';

export function QuestionPrompt({
  question,
  media,
}: {
  question: Question;
  media: (purpose: 'audio' | 'image') => string;
}) {
  return (
    <>
      <p>
        Part {question.part} · {question.topic} · Độ khó {question.difficulty}
        {question.question_type && ` · ${question.question_type}`}
      </p>
      {question.stimulus && (
        <blockquote lang="en" className="lesson-body">
          {question.stimulus}
        </blockquote>
      )}
      {question.image && (
        <Image
          unoptimized
          width={720}
          height={480}
          className="practice-image"
          src={media('image')}
          alt={question.image_alt ?? 'Hình minh họa câu hỏi'}
        />
      )}
      {question.audio && (
        <ListeningPlayer
          key={media('audio')}
          src={media('audio')}
          source={media('audio').includes('preview=1') ? 'preview' : 'practice'}
        />
      )}
      <p lang="en" className="lesson-body">
        <strong>{question.stem}</strong>
      </p>
    </>
  );
}

export function QuestionFeedback({
  question,
  correct,
}: {
  question: Question;
  correct?: boolean;
}) {
  if (!question.solution) return null;
  const answer = question.choices.find(
    (choice) => choice.id === question.solution?.correct_choice,
  );
  const url = safeReadingLink(question.url);
  return (
    <div className="practice-feedback" role="status">
      {correct !== undefined && (
        <p>
          <strong>{correct ? 'Trả lời đúng.' : 'Trả lời chưa đúng.'}</strong>
        </p>
      )}
      {answer && (
        <p>
          Đáp án:{' '}
          <span lang="en">
            {String.fromCharCode(64 + answer.position)}. {answer.body}
          </span>
        </p>
      )}
      <p className="lesson-body">{question.solution.explanation}</p>
      {question.solution.transcript && (
        <details>
          <summary>Xem lời thoại</summary>
          <p lang="en" className="lesson-body">
            {question.solution.transcript}
          </p>
        </details>
      )}
      <p>
        {question.publisher}
        {question.source && ` · ${question.source}`} · {question.license} ·{' '}
        {question.attribution} · v{question.revision}
      </p>
      {url && (
        <a href={url} rel="noreferrer">
          Mở nguồn gốc
        </a>
      )}
    </div>
  );
}
