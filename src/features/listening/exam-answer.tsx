'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Button } from '@/shared/ui';
import type { ListeningItem } from './types';

export function ExamAnswer({
  attempt,
  owner,
  item,
}: {
  attempt: string;
  owner: string;
  item: ListeningItem;
}) {
  const storeKey = `toeic-listening:${owner}:${attempt}:${item.position}`;
  const [choice, setChoice] = useState(item.choice ?? '');
  const [saved, setSaved] = useState(item.choice ?? '');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const revision = useRef(item.revision);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const local = window.sessionStorage.getItem(storeKey);
        if (
          local &&
          item.options?.some((opt) => opt.id === local) &&
          local !== item.choice
        ) {
          setChoice(local);
          setMessage(
            'Có câu trả lời chờ lưu. Bấm Lưu hoặc kết nối lại để đồng bộ.',
          );
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
  }, [item.choice, item.options, storeKey]);

  function persist(value: string) {
    if (!value || pending) return;
    setChoice(value);
    try {
      window.sessionStorage.setItem(storeKey, value);
    } catch {}
    if (!navigator.onLine) {
      setMessage('Mất kết nối. Câu trả lời đang chờ lưu trong thẻ này.');
      return;
    }
    start(async () => {
      try {
        const response = await fetch(`/api/exams/${attempt}/listening`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            position: item.position,
            choice: value,
            revision: revision.current,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || typeof data.revision !== 'number') {
          setMessage(data.error ?? 'Chưa lưu được. Vui lòng thử lại.');
          return;
        }
        revision.current = data.revision;
        setSaved(value);
        try {
          window.sessionStorage.removeItem(storeKey);
        } catch {}
        setMessage('Đã lưu câu trả lời.');
      } catch {
        setMessage(
          'Chưa kết nối được. Câu trả lời đang chờ lưu trong thẻ này.',
        );
      }
    });
  }

  useEffect(() => {
    const online = () => {
      if (choice && choice !== saved) persist(choice);
    };
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  });

  return (
    <div>
      <fieldset className="reading-choices" disabled={pending}>
        <legend lang="en">{item.stem}</legend>
        {item.options?.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name={`listening-${item.position}`}
              checked={choice === option.id}
              onChange={() => persist(option.id)}
            />
            <span lang="en">
              {String.fromCharCode(64 + option.position)}
              {option.body && `. ${option.body}`}
            </span>
          </label>
        ))}
      </fieldset>
      {choice && choice !== saved && !pending && (
        <Button onClick={() => persist(choice)}>Lưu câu trả lời</Button>
      )}
      <p role="status">{pending ? 'Đang lưu…' : message}</p>
    </div>
  );
}
