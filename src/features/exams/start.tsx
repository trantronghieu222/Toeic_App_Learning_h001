'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui';

export function StartExam({ form }: { form: string }) {
  const router = useRouter();
  const request = useRef('');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              request.current ||= crypto.randomUUID();
              const response = await fetch('/api/exams', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ form, requestId: request.current }),
              });
              const data = await response.json();
              if (!response.ok || !data.id) {
                setMessage(data.error ?? 'Không bắt đầu được lượt thi.');
                return;
              }
              router.push('/exams/' + data.id);
            } catch {
              setMessage('Mất kết nối. Bấm lại để kiểm tra lượt thi.');
            }
          })
        }
      >
        {pending ? 'Đang bắt đầu…' : 'Bắt đầu làm bài'}
      </Button>
      <p role="status">{message}</p>
    </>
  );
}
