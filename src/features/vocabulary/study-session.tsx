'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { StudyLink } from '@/features/learner/view';
import { Button, Progress } from '@/shared/ui';
import { choiceOptions, type StudyMode, type StudyWord } from './decks';
import { Pronunciation, SaveWord } from './forms';
import styles from './study.module.css';

export function StudySession({
  words,
  pool,
  mode,
  next,
}: {
  words: StudyWord[];
  pool: string[];
  mode: StudyMode;
  next?: string;
}) {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [reversed, setReversed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusAfterMove = useRef(false);
  const word = words[index];
  const options =
    word && mode === 'choices' ? choiceOptions(word, pool, index) : [];
  const quiz = options.length > 1;
  const revealAnswer = shown || selected !== null;
  const englishFirst = !reversed || mode !== 'cards';

  useEffect(() => {
    if (focusAfterMove.current) {
      focusAfterMove.current = false;
      heading.current?.focus({ preventScroll: true });
    }
  }, [index]);

  function move(nextIndex: number) {
    focusAfterMove.current = true;
    setIndex(nextIndex);
    setSelected(null);
    setShown(false);
  }

  return (
    <section className={styles.session} aria-label="Phiên học">
      <header className={styles.sessionHeader}>
        <h2 ref={heading} tabIndex={-1}>
          {word
            ? `Thẻ ${index + 1} / ${words.length}`
            : 'Đã hoàn thành nhóm từ'}
        </h2>
        <Progress
          label="Số thẻ đã hoàn thành"
          value={index}
          max={words.length}
        />
      </header>
      {word ? (
        <>
          {mode === 'cards' && (
            <Button
              className={styles.direction}
              aria-pressed={reversed}
              onClick={() => {
                setReversed(!reversed);
                setShown(false);
              }}
            >
              {reversed ? 'Việt → Anh' : 'Anh → Việt'}
            </Button>
          )}
          <div className={styles.card}>
            {mode === 'sentences' && word.example && (
              <p className={styles.sentence} lang="en">
                {word.example.sentence_en}
              </p>
            )}
            <span className={styles.prompt} lang={englishFirst ? 'en' : 'vi'}>
              {englishFirst ? word.lemma : word.meaning_vi}
            </span>
            {englishFirst && word.ipa && (
              <span className={styles.ipa}>{word.ipa}</span>
            )}
            <div aria-live="polite">
              {revealAnswer && (
                <div className={styles.answer}>
                  {selected !== null && (
                    <strong>
                      {selected === word.meaning_vi
                        ? 'Chính xác!'
                        : 'Chưa đúng. Đáp án là'}
                    </strong>
                  )}
                  <span lang={englishFirst ? 'vi' : 'en'}>
                    {englishFirst ? word.meaning_vi : word.lemma}
                  </span>
                  {word.example?.translation_vi && (
                    <p>{word.example.translation_vi}</p>
                  )}
                </div>
              )}
            </div>
          </div>
          {quiz && (
            <div
              className={styles.options}
              role="group"
              aria-label="Chọn nghĩa tiếng Việt"
            >
              {options.map((option, i) => (
                <Button
                  key={option}
                  aria-disabled={selected !== null}
                  data-result={
                    selected === null
                      ? undefined
                      : option === word.meaning_vi
                        ? 'correct'
                        : option === selected
                          ? 'incorrect'
                          : undefined
                  }
                  onClick={() => {
                    if (selected !== null) return;
                    setSelected(option);
                    setAnswered((count) => count + 1);
                    if (option === word.meaning_vi)
                      setCorrect((count) => count + 1);
                  }}
                >
                  <span aria-hidden="true">{i + 1}</span> {option}
                </Button>
              ))}
            </div>
          )}
          {mode === 'choices' && !quiz && (
            <p>
              Chưa có đủ nghĩa khác nhau để tạo câu hỏi. Bạn có thể xem nghĩa
              của từ này.
            </p>
          )}
          <div className={styles.controls}>
            {revealAnswer ? (
              <Button onClick={() => move(index + 1)}>
                {index + 1 === words.length
                  ? 'Xem kết quả nhóm'
                  : 'Thẻ tiếp theo'}{' '}
                <ArrowRight size={17} aria-hidden />
              </Button>
            ) : !quiz ? (
              <Button onClick={() => setShown(true)}>
                {mode === 'sentences' ? 'Xem nghĩa và bản dịch' : 'Lật thẻ'}
              </Button>
            ) : null}
            {(revealAnswer || mode !== 'choices') && (
              <div className={styles.wordActions} key={word.version_id}>
                {word.has_audio && (englishFirst || revealAnswer) && (
                  <Pronunciation id={word.version_id} />
                )}
                <SaveWord id={word.version_id} />
              </div>
            )}
          </div>
        </>
      ) : (
        <div className={styles.finish}>
          <p>
            {answered > 0
              ? `Bạn trả lời đúng ${correct} / ${answered} câu.`
              : `Bạn đã xem ${words.length} thẻ trong phiên này.`}
          </p>
          <div className={styles.controls}>
            {next && <StudyLink href={next}>Học nhóm tiếp theo</StudyLink>}
            <Button
              onClick={() => {
                setCorrect(0);
                setAnswered(0);
                move(0);
              }}
            >
              <RotateCcw size={17} aria-hidden /> Học lại nhóm này
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
