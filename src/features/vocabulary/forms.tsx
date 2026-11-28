'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/shared/ui';
import { changeVocabulary } from './actions';
import type { Source } from './types';

export function SaveWord({ id, source }: { id: string; source?: Source }) {
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              const result = await changeVocabulary({
                kind: 'save',
                id,
                source,
              });
              setMessage(result.error ?? 'Đã lưu vào sổ từ.');
            } catch {
              setMessage('Không thể xác nhận đã lưu. Vui lòng thử lại.');
            }
          })
        }
      >
        {pending ? 'Đang lưu…' : 'Lưu vào sổ từ'}
      </Button>
      <p role="status">{message}</p>
    </>
  );
}

export function NotebookEditor({
  id,
  initialNote,
}: {
  id: string;
  initialNote: string;
}) {
  const [note, setNote] = useState(initialNote);
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  function submit(kind: 'note' | 'remove') {
    start(async () => {
      try {
        const result = await changeVocabulary(
          kind === 'note' ? { kind, id, note } : { kind, id },
        );
        setMessage(
          result.error ?? (kind === 'note' ? 'Đã lưu ghi chú.' : 'Đã bỏ lưu.'),
        );
      } catch {
        setMessage('Không thể xác nhận thay đổi. Vui lòng thử lại.');
      }
    });
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit('note');
      }}
    >
      <label className="vocab-field">
        Ghi chú cá nhân
        <textarea
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
          maxLength={1000}
          rows={2}
        />
      </label>
      <div className="learner-actions">
        <Button type="submit" disabled={pending}>
          Lưu ghi chú
        </Button>
        <Button disabled={pending} onClick={() => submit('remove')}>
          Bỏ lưu
        </Button>
      </div>
      <p role="status">{pending ? 'Đang xử lý…' : message}</p>
    </form>
  );
}

export function Pronunciation({ id }: { id: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <p role="status">
      Không phát được âm thanh. Bạn có thể xem phiên âm IPA ở trên.
    </p>
  ) : (
    <audio
      controls
      preload="none"
      aria-label="Phát âm từ vựng"
      onError={() => setFailed(true)}
      src={`/api/vocabulary/${id}/audio`}
    />
  );
}
