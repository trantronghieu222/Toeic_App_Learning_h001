'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/shared/ui';
import { Panel } from '@/features/learner/view';
import { ListeningPlayer } from '@/features/listening/player';
import { ExamResultView } from './result';
import type { Snapshot } from './types';

type Pending = { choice: string | null; sequence: number };
type Confirmed = { choice: string | null; revision: number };

export function ExamRunner({
  initial,
  owner,
}: {
  initial: Snapshot;
  owner: string;
}) {
  const router = useRouter();
  const [exam, setExam] = useState(initial);
  const [position, setPosition] = useState(0);
  const [message, setMessage] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, Pending>>({});
  const [confirmed, setConfirmed] = useState<Record<number, Confirmed>>({});
  const [submitting, setSubmitting] = useState(false);
  const [removed, setRemoved] = useState(false);
  const storageKey = `toeic-exam:${owner}:${initial.id}`;
  const endpoint = '/api/exams/' + initial.id;
  const storage = useRef<Record<number, Pending>>({});
  const known = useRef<Record<number, Confirmed>>({});
  const requests = useRef(new Set<number>());
  const anchor = useRef<{ server: number; local: number } | null>(null);
  const syncing = useRef<Promise<void> | null>(null);
  const active = exam.sections.find((section) => section.active);
  const show = exam.items.filter((item) => item.section === active?.name);
  const current = show.find((item) => item.position === position) ?? show[0];
  const open = exam.status === 'in_progress' && !removed;

  const remember = useCallback(
    (next: Record<number, Pending>) => {
      storage.current = next;
      setDrafts(next);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
    },
    [storageKey],
  );

  const send = useCallback(
    async (number: number, payload: Pending) => {
      if (!navigator.onLine || requests.current.has(number)) return;
      requests.current.add(number);
      let current: Pending | undefined = payload;
      try {
        while (current && navigator.onLine) {
          const sending: Pending = current;
          try {
            const response = await fetch(endpoint + '/answer', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ position: number, ...sending }),
            });
            const data = await response.json();
            if (typeof data.revision === 'number') {
              const server = {
                choice: data.choice ?? null,
                revision: data.revision,
              };
              if ((known.current[number]?.revision ?? 0) <= server.revision) {
                known.current = { ...known.current, [number]: server };
                setConfirmed(known.current);
              }
            }
            if (
              storage.current[number]?.sequence === sending.sequence &&
              (response.ok || response.status === 409)
            ) {
              const next = { ...storage.current };
              delete next[number];
              remember(next);
            }
            if (!response.ok)
              setMessage(
                data.error ??
                  (data.reason === 'stale'
                    ? 'Lựa chọn đã thay đổi ở phiên khác.'
                    : 'Câu này đã khóa hoặc chưa mở.'),
              );
          } catch {
            setMessage('Mất kết nối. Đáp án chưa xác nhận đang chờ gửi lại.');
          }
          const newer = storage.current[number];
          current =
            newer && newer.sequence > sending.sequence ? newer : undefined;
        }
      } finally {
        requests.current.delete(number);
      }
    },
    [endpoint, remember],
  );

  const sync = useCallback(
    async (operation: 'resume' | 'submit' | 'expire') => {
      if (syncing.current) {
        if (operation === 'resume') return;
        await syncing.current;
      }
      const task = (async () => {
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operation }),
          });
          const data = await response.json();
          if (!response.ok) {
            if (response.status === 404) {
              setRemoved(true);
              remember({});
            }
            setMessage(data.error ?? 'Không đồng bộ được lượt thi.');
            return;
          }
          const snapshot = data as Snapshot;
          anchor.current = {
            server: Date.parse(snapshot.serverTime),
            local: performance.now(),
          };
          setExam(snapshot);
          if (snapshot.status !== 'in_progress') remember({});
        } catch {
          setMessage('Chưa kết nối được máy chủ. Hệ thống vẫn tính giờ.');
        }
      })();
      syncing.current = task;
      try {
        await task;
      } finally {
        if (syncing.current === task) syncing.current = null;
      }
    },
    [endpoint, remember],
  );

  useEffect(() => {
    anchor.current = {
      server: Date.parse(initial.serverTime),
      local: performance.now(),
    };
    const timer = window.setTimeout(() => {
      if (initial.status !== 'in_progress') return;
      try {
        const local = JSON.parse(
          sessionStorage.getItem(storageKey) ?? '{}',
        ) as Record<number, Pending>;
        const queue: Record<number, Pending> = {};
        for (const item of initial.items) {
          const value = local[item.position];
          if (
            value &&
            Number.isSafeInteger(value.sequence) &&
            value.sequence > item.revision &&
            (value.choice === null ||
              item.options?.some((option) => option.id === value.choice))
          )
            queue[item.position] = value;
        }
        remember(queue);
        for (const [number, answer] of Object.entries(queue))
          void send(Number(number), answer);
      } catch {}
      void sync('resume');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initial, remember, send, storageKey, sync]);

  useEffect(() => {
    if (!open) return;
    const online = () => {
      for (const [number, draft] of Object.entries(storage.current))
        void send(Number(number), draft);
      void sync('resume');
    };
    window.addEventListener('online', online);
    const heartbeat = window.setInterval(
      () => void sync('resume'),
      Math.min(30000, (exam.resumeGrace ?? 60) * 500),
    );
    const before = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const leaving = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (
        !link ||
        link.target === '_blank' ||
        link.origin !== location.origin ||
        link.pathname === location.pathname
      )
        return;
      if (!window.confirm('Rời lượt thi? Đồng hồ server vẫn tiếp tục.')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', leaving, true);
    window.addEventListener('beforeunload', before);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('beforeunload', before);
      document.removeEventListener('click', leaving, true);
      window.clearInterval(heartbeat);
    };
  }, [exam.resumeGrace, open, send, sync]);

  useEffect(() => {
    if (!open) return;
    let checked = false;
    const deadline = exam.deadline ? Date.parse(exam.deadline) : Infinity;
    const cutoff = active ? Date.parse(active.closes) : deadline;
    function tick() {
      const clock = anchor.current;
      if (!clock) return;
      const now = clock.server + performance.now() - clock.local;
      setSeconds(
        Number.isFinite(cutoff)
          ? Math.max(0, Math.ceil((cutoff - now) / 1000))
          : 0,
      );
      if (!checked && now >= cutoff) {
        checked = true;
        void sync(now >= deadline ? 'expire' : 'resume');
      }
    }
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [active, exam.deadline, open, sync]);

  function pick(number: number, choice: string | null) {
    const item = exam.items.find((row) => row.position === number);
    if (!item) return;
    const sequence =
      Math.max(
        item.revision,
        known.current[number]?.revision ?? 0,
        storage.current[number]?.sequence ?? 0,
      ) + 1;
    const draft = { sequence, choice };
    remember({ ...storage.current, [number]: draft });
    void send(number, draft);
  }

  async function submit() {
    if (
      !window.confirm(
        Object.keys(storage.current).length
          ? 'Có đáp án chưa được xác nhận. Nộp ngay chỉ chấm đáp án server đã nhận. Tiếp tục?'
          : 'Nộp bài ngay? Bạn sẽ không thể sửa đáp án sau khi nộp.',
      )
    )
      return;
    setSubmitting(true);
    try {
      await sync('submit');
    } finally {
      setSubmitting(false);
    }
  }

  if (removed)
    return (
      <Panel title="Lượt thi không còn khả dụng">
        <p role="status">{message}</p>
        <Button onClick={() => router.push('/exams')}>Về danh sách đề</Button>
      </Panel>
    );
  if (!open) return <ExamResultView exam={exam} />;
  const answer = current
    ? drafts[current.position]
      ? drafts[current.position].choice
      : confirmed[current.position] &&
          confirmed[current.position].revision >= current.revision
        ? confirmed[current.position].choice
        : current.choice
    : null;
  const audioFirst = current?.audio
    ? show.find((item) => item.audio?.id === current.audio?.id)?.position
    : null;
  return (
    <div className="exam-workspace">
      <Panel title="Thời gian làm bài">
        <p>Phần đang mở: {active?.name ?? 'Đang đồng bộ'}</p>
        <p>
          Thời gian còn lại của phần:{' '}
          <strong role="timer" aria-live="off">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </strong>
        </p>
        <p role="status">{message}</p>
        <p>{Object.keys(drafts).length} đáp án chờ xác nhận</p>
        {!!Object.keys(drafts).length && (
          <Button
            onClick={() => {
              for (const [index, draft] of Object.entries(storage.current))
                void send(Number(index), draft);
            }}
          >
            Thử lưu lại
          </Button>
        )}
        <div className="learner-actions">
          <Button disabled={submitting} onClick={() => void submit()}>
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </Button>
          <Button onClick={() => void sync('resume')}>Đồng bộ thời gian</Button>
          <Button
            onClick={() => {
              if (window.confirm('Rời lượt thi? Đồng hồ server vẫn tiếp tục.'))
                router.push('/exams');
            }}
          >
            Rời lượt thi
          </Button>
        </div>
      </Panel>
      {current && (
        <Panel title={`Câu ${current.position} · Part ${current.part}`}>
          <nav className="exam-question-nav" aria-label="Chọn câu">
            {show.map((item) => (
              <Button
                key={item.position}
                aria-current={
                  item.position === current.position ? 'step' : undefined
                }
                aria-label={`Câu ${item.position}`}
                onClick={() => setPosition(item.position)}
              >
                {item.position}
              </Button>
            ))}
          </nav>
          {current.audio && audioFirst && (
            <ListeningPlayer
              key={current.audio.id}
              src={`${endpoint}/listening/${audioFirst}`}
              source="exam"
              policy={current.audio}
              claimed={current.audio.claimed}
            />
          )}
          {current.imageAlt && (
            <Image
              unoptimized
              width={720}
              height={480}
              className="practice-image"
              src={`${endpoint}/image/${current.position}`}
              alt={current.imageAlt}
            />
          )}
          {current.stimulus && (
            <blockquote className="lesson-body" lang="en">
              {current.stimulus}
            </blockquote>
          )}
          {current.options ? (
            <fieldset
              className="reading-choices"
              disabled={!seconds || submitting}
            >
              <legend lang="en">{current.stem}</legend>
              {current.options.map((option) => (
                <label key={option.id}>
                  <input
                    type="radio"
                    name={`exam-${current.position}`}
                    checked={answer === option.id}
                    onChange={() => pick(current.position, option.id)}
                  />
                  <span lang="en">
                    {String.fromCharCode(64 + option.position)}
                    {option.body && `. ${option.body}`}
                  </span>
                </label>
              ))}
              <Button
                disabled={answer === null}
                onClick={() => pick(current.position, null)}
              >
                Bỏ chọn
              </Button>
              <p role="status">
                {drafts[current.position]
                  ? 'Chờ xác nhận'
                  : answer
                    ? 'Đã lưu'
                    : 'Chưa trả lời'}
              </p>
            </fieldset>
          ) : (
            <p>Câu hỏi hiện không khả dụng.</p>
          )}
        </Panel>
      )}
    </div>
  );
}
