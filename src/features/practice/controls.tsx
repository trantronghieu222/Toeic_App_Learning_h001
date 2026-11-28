'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import { partTitles, type Item } from './types';

async function post(url: string, body: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Không thể lưu. Hãy thử lại.',
    );
  return data as { id?: string };
}

export function StartPractice() {
  const router = useRouter();
  const last = useRef<{ key: string; requestId: string } | null>(null);
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      className="vocab-filters"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const filters = {
          part: Number(form.get('part')),
          topic: String(form.get('topic') ?? ''),
          difficulty: Number(form.get('difficulty')) || null,
          count: Number(form.get('count')),
        };
        const key = JSON.stringify(filters);
        if (last.current?.key !== key)
          last.current = { key, requestId: crypto.randomUUID() };
        const requestId = last.current.requestId;
        setMessage('');
        start(async () => {
          try {
            const result = await post('/api/practice', {
              ...filters,
              requestId,
            });
            if (result.id) router.push('/practice/' + result.id + '?item=1');
            else setMessage('Không nhận được mã phiên luyện.');
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : 'Không tạo được phiên luyện.',
            );
          }
        });
      }}
    >
      <Select
        id="practice-part"
        name="part"
        label="TOEIC Part"
        defaultValue="5"
      >
        {partTitles.map((title, index) => (
          <option key={title} value={index + 1}>
            Part {index + 1} · {title}
          </option>
        ))}
      </Select>
      <Input
        id="practice-topic"
        name="topic"
        label="Chủ đề (tùy chọn)"
        maxLength={100}
      />
      <Select id="practice-difficulty" name="difficulty" label="Độ khó">
        <option value="">Tất cả</option>
        {[1, 2, 3, 4, 5].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </Select>
      <Input
        id="practice-count"
        name="count"
        label="Số câu"
        type="number"
        min={1}
        max={30}
        defaultValue={10}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang tạo…' : 'Bắt đầu luyện'}
      </Button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}

export function AnswerPractice({
  session,
  item,
}: {
  session: string;
  item: Item;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const [choice, setChoice] = useState('');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!choice || item.answer) return;
        setMessage('');
        start(async () => {
          try {
            await post(`/api/practice/${session}/answers`, {
              position: item.position,
              choice,
            });
            if (search.get('item') === String(item.position)) router.refresh();
            else router.replace(`/practice/${session}?item=${item.position}`);
          } catch (error) {
            setMessage(
              error instanceof Error
                ? error.message
                : 'Không lưu được câu trả lời.',
            );
          }
        });
      }}
    >
      <fieldset disabled={pending || !!item.answer} className="reading-choices">
        <legend>Chọn một đáp án</legend>
        {item.question?.choices.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name={'response-' + item.position}
              value={option.id}
              checked={(item.answer?.choice ?? choice) === option.id}
              onChange={() => setChoice(option.id)}
              required
            />
            <span lang="en">
              {String.fromCharCode(64 + option.position)}
              {option.body && `. ${option.body}`}
            </span>
          </label>
        ))}
      </fieldset>
      {!item.answer && (
        <Button type="submit" disabled={!choice || pending}>
          {pending ? 'Đang lưu…' : 'Nộp câu trả lời'}
        </Button>
      )}
      {message && <p role="alert">{message}</p>}
    </form>
  );
}

export function SavePracticeReview({
  session,
  position,
  word,
}: {
  session: string;
  position: number;
  word?: string;
}) {
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <div className="reading-control">
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              await post(`/api/practice/${session}/review`, { position, word });
              setMessage(
                word ? 'Đã lưu từ vào sổ.' : 'Đã lưu câu vào danh sách ôn.',
              );
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : 'Không lưu được mục ôn.',
              );
            }
          })
        }
      >
        {pending ? 'Đang lưu…' : word ? 'Lưu từ mới' : 'Lưu câu sai'}
      </Button>
      <span role="status">{message}</span>
    </div>
  );
}

export function PracticeAudio({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <p role="alert">Tệp audio hiện không phát được.</p>
  ) : (
    <audio
      controls
      preload="none"
      aria-label="Audio câu hỏi"
      src={src}
      onError={() => setFailed(true)}
    />
  );
}
