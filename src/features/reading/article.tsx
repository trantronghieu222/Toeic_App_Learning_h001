import Link from 'next/link';
import type { ReactNode } from 'react';
import { Panel } from '@/features/learner/view';
import { Pronunciation } from '@/features/vocabulary/forms';
import { ReadingControl, ReadingQuestion } from './controls';
import type { Entry, Mark, Payload } from './types';

function Paragraph({ text, marks }: { text: string; marks: Mark[] }) {
  const placements = marks
    .flatMap((mark) => {
      const sentenceStart = text.indexOf(mark.sentence);
      const termStart = mark.sentence.indexOf(mark.term);
      return sentenceStart < 0 || termStart < 0
        ? []
        : [{ start: sentenceStart + termStart, mark }];
    })
    .sort((a, b) => a.start - b.start);
  let cursor = 0;
  const segments: ReactNode[] = [];
  for (const { start, mark } of placements) {
    if (start < cursor) continue;
    segments.push(
      text.slice(cursor, start),
      <Link key={mark.id} href={`#word-${mark.id}`} className="reading-mark">
        <mark>{mark.term}</mark>
      </Link>,
    );
    cursor = start + mark.term.length;
  }
  return (
    <p className="lesson-body" lang="en">
      {segments}
      {text.slice(cursor)}
    </p>
  );
}

export function ReadingArticle({
  entry,
  payload,
}: {
  entry: Entry;
  payload: Payload;
}) {
  const id = entry.version_id;
  const completed = payload.sections.filter(
    (section) => section.position <= (entry.last_section ?? 0),
  ).length;
  const correct = payload.questions.filter(
    (question) => question.answer?.correct,
  ).length;
  const answered = payload.questions.filter(
    (question) => question.answer,
  ).length;
  return (
    <>
      <Panel title="Tiến độ đọc">
        <p>
          {entry.completed_at
            ? 'Đã đọc xong'
            : `Đã lưu ${completed}/${payload.sections.length} đoạn`}
        </p>
        {!!payload.sections.length && (
          <progress
            aria-label="Số đoạn đã lưu"
            value={completed}
            max={payload.sections.length}
          />
        )}
        {entry.last_section !== null && (
          <Link href={`#section-${entry.last_section}`}>Đến đoạn đã lưu</Link>
        )}
      </Panel>
      <div className="reader-view">
        <fieldset className="reader-tools">
          <legend>Cỡ chữ bài đọc</legend>
          <label>
            <input type="radio" name="reader-size" defaultChecked /> Chuẩn
          </label>
          <label>
            <input id="reader-large" type="radio" name="reader-size" /> Lớn
          </label>
          <label>
            <input id="reader-extra" type="radio" name="reader-size" /> Rất lớn
          </label>
        </fieldset>
        <article aria-label="Nội dung tiếng Anh" className="reading-article">
          {payload.sections.map(({ position, body }, index) => (
            <section key={position} id={`section-${position}`} tabIndex={-1}>
              <h2>Đoạn {index + 1}</h2>
              <Paragraph
                text={body}
                marks={payload.marks.filter(
                  (mark) => mark.position === position,
                )}
              />
              <ReadingControl id={id} section={position} />
              {index === payload.sections.length - 1 && !entry.completed_at && (
                <ReadingControl id={id} section={position} finish />
              )}
            </section>
          ))}
        </article>
      </div>
      {!!payload.marks.length && (
        <Panel title="Từ trong ngữ cảnh">
          <ul className="learner-list">
            {payload.marks.map((mark) => (
              <li key={mark.id} id={`word-${mark.id}`} tabIndex={-1}>
                <h3>
                  <span lang="en">{mark.lemma}</span> · {mark.meaning}
                </h3>
                <p lang="en">{mark.sentence}</p>
                <p>{mark.ipa ?? 'Chưa có IPA.'}</p>
                {mark.audio && <Pronunciation id={mark.word} />}
                {mark.examples.map((example, index) => (
                  <div key={index}>
                    <p lang="en">{example.english}</p>
                    {example.translation && <p>{example.translation}</p>}
                  </div>
                ))}
                <ReadingControl id={id} mark={mark.id} />
                <Link href={`#section-${mark.position}`}>Về đoạn chứa từ</Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Kiểm tra đọc hiểu">
        {payload.questions.length ? (
          <>
            <p aria-live="polite">
              Đã trả lời {answered}/{payload.questions.length} · Đúng {correct}
            </p>
            {payload.questions.map((question) => (
              <ReadingQuestion key={question.id} id={id} question={question} />
            ))}
          </>
        ) : (
          <p>Bài này chưa có câu hỏi đọc hiểu.</p>
        )}
      </Panel>
    </>
  );
}
