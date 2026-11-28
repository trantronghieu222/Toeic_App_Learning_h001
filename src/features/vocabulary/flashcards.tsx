'use client';

import { useState, useTransition } from 'react';
import { Button, Select } from '@/shared/ui';
import { StudyLink } from '@/features/learner/view';
import { changeVocabulary } from './actions';
import { ratings } from './types';

type Card = { id: string; version: string; lemma: string; meaning: string };

export function Flashcards({ cards }: { cards: Card[] }) {
  const [session, setSession] = useState<{
    id: string;
    cards: Card[];
    reverse: boolean;
  }>();
  const [scores, setScores] = useState<number[]>([]);
  const [reverse, setReverse] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const [request, setRequest] = useState<{ id: string; grade: number }>();
  const card = session?.cards[scores.length];

  function rate(grade: number) {
    if (!card || !session || pending || (request && request.grade !== grade))
      return;
    const attempt = request ?? { id: crypto.randomUUID(), grade };
    setRequest(attempt);
    setError('');
    start(async () => {
      try {
        const result = await changeVocabulary({
          kind: 'rate',
          id: card.id,
          grade,
          request: attempt.id,
          version: card.version,
          session: session.id,
        });
        if (result.error) {
          setError(result.error);
          return;
        }
        setScores((previous) => [...previous, grade]);
        setRequest(undefined);
        setRevealed(false);
      } catch {
        setError('Không thể xác nhận đánh giá. Chọn lại cùng mức để thử lại.');
      }
    });
  }

  if (!session)
    return cards.length ? (
      <>
        <p>Có {cards.length} thẻ trong phiên ôn này.</p>
        <Select
          id="flash-direction"
          label="Chiều ôn"
          value={reverse ? 'vi' : 'en'}
          onChange={(event) => setReverse(event.currentTarget.value === 'vi')}
        >
          <option value="en">Anh → Việt</option>
          <option value="vi">Việt → Anh</option>
        </Select>
        <Button
          onClick={() =>
            setSession({ id: crypto.randomUUID(), cards, reverse })
          }
        >
          Bắt đầu
        </Button>
      </>
    ) : (
      <p>Chưa có từ đến hạn ôn.</p>
    );

  if (!card)
    return (
      <>
        <p role="status">Đã hoàn thành {scores.length} thẻ.</p>
        <dl className="learner-metrics">
          {ratings.map((label, grade) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{scores.filter((score) => score === grade).length}</dd>
            </div>
          ))}
        </dl>
        <StudyLink href="/vocabulary/notebook">Xem sổ từ</StudyLink>
        <Button onClick={() => window.location.reload()}>
          Tải phiên ôn mới
        </Button>
      </>
    );

  return (
    <>
      <p aria-live="polite">
        Thẻ {scores.length + 1} / {session.cards.length}
      </p>
      <div className="vocab-card" aria-live="polite">
        <p lang={session.reverse ? 'vi' : 'en'}>
          {session.reverse ? card.meaning : card.lemma}
        </p>
        {revealed && (
          <p lang={session.reverse ? 'en' : 'vi'}>
            {session.reverse ? card.lemma : card.meaning}
          </p>
        )}
      </div>
      {!revealed ? (
        <Button onClick={() => setRevealed(true)}>Lật thẻ</Button>
      ) : (
        <div className="learner-actions" role="group" aria-label="Mức độ nhớ">
          {ratings.map((label, grade) => (
            <Button
              key={label}
              type="button"
              disabled={pending || (!!request && request.grade !== grade)}
              onClick={() => rate(grade)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {pending && <p role="status">Đang lưu đánh giá…</p>}
      {error && (
        <>
          <p role="alert">{error}</p>
          <Button onClick={() => window.location.reload()}>
            Tải lại phiên ôn
          </Button>
        </>
      )}
    </>
  );
}
