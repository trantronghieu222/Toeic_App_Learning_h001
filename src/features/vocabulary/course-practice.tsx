'use client';

import { useState } from 'react';
import { Button, Input } from '@/shared/ui';
import { StudySession } from './study-session';
import type { StudyWord } from './decks';

const labels = {
  cards: 'Thẻ từ',
  choices: 'Chọn nghĩa',
  match: 'Ghép nghĩa',
  fill: 'Điền từ còn thiếu',
};
type Mode = keyof typeof labels;

export function CoursePractice({ words }: { words: StudyWord[] }) {
  const [mode, setMode] = useState<Mode>('cards');
  return (
    <section aria-label="Luyện từ trong bài">
      <div className="learner-actions">
        {(Object.keys(labels) as Mode[]).map((id) => (
          <Button
            key={id}
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            {labels[id]}
          </Button>
        ))}
      </div>
      {mode === 'match' || mode === 'fill' ? (
        <Exercise key={mode} mode={mode} words={words} />
      ) : (
        <StudySession
          key={mode}
          mode={mode}
          words={words}
          pool={words.map((w) => w.meaning_vi)}
        />
      )}
    </section>
  );
}

function Exercise({
  words,
  mode,
}: {
  words: StudyWord[];
  mode: 'match' | 'fill';
}) {
  const [done, setDone] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const remaining = words.filter((w) => !done.includes(w.version_id));
  const current =
    mode === 'fill'
      ? remaining[0]
      : remaining.find((w) => w.version_id === selected);
  function check(value: string) {
    if (!current) return;
    const expected = mode === 'fill' ? current.lemma : current.meaning_vi;
    if (
      value.trim().normalize().toLowerCase() !==
      expected.trim().normalize().toLowerCase()
    ) {
      setFeedback('Chưa đúng, hãy thử lại.');
      return;
    }
    setDone([...done, current.version_id]);
    setSelected('');
    setAnswer('');
    setFeedback('Chính xác!');
  }
  return (
    <div>
      <p>
        {done.length} / {words.length} từ đã hoàn thành
      </p>
      {!remaining.length ? (
        <Button
          onClick={() => {
            setDone([]);
            setFeedback('');
          }}
        >
          Luyện lại
        </Button>
      ) : mode === 'match' ? (
        <>
          <p>Chọn từ tiếng Anh rồi chọn nghĩa tương ứng.</p>
          <div className="learner-actions">
            {remaining.map((w) => (
              <Button
                key={w.version_id}
                aria-pressed={selected === w.version_id}
                onClick={() => {
                  setSelected(w.version_id);
                  setFeedback('');
                }}
              >
                {w.lemma}
              </Button>
            ))}
          </div>
          <div className="learner-actions">
            {Array.from(new Set(remaining.map((w) => w.meaning_vi)))
              .sort((a, b) => a.localeCompare(b, 'vi'))
              .map((m) => (
                <Button key={m} disabled={!selected} onClick={() => check(m)}>
                  {m}
                </Button>
              ))}
          </div>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            check(answer);
          }}
        >
          <p>
            {current?.example?.sentence_en &&
            current.example.sentence_en
              .toLowerCase()
              .includes(current.lemma.toLowerCase())
              ? current.example.sentence_en.replaceAll(
                  new RegExp(
                    current.lemma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                    'gi',
                  ),
                  '_____',
                )
              : '_____'}{' '}
            · {current?.meaning_vi}
          </p>
          <Input
            id="missing-word"
            label="Điền từ tiếng Anh"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            autoComplete="off"
          />
          <Button type="submit">Kiểm tra</Button>
        </form>
      )}
      <p role="status">{feedback}</p>
    </div>
  );
}
