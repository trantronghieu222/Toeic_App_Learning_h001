'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { Button } from '@/shared/ui';
import {
  freshAudioUrl,
  playbackRequestAllowed,
  playbackState,
} from './playback';
import type { AudioPolicy } from './types';

const unrestricted: AudioPolicy = { replay: true, seek: true, pause: true };
type Source = 'practice' | 'exam' | 'preview';
type Code =
  | 'started'
  | 'network'
  | 'media'
  | 'play_blocked'
  | 'download_failed'
  | 'unavailable';

export function ListeningPlayer({
  src,
  source,
  policy = unrestricted,
  claimed = false,
}: {
  src: string;
  source: Source;
  policy?: AudioPolicy;
  claimed?: boolean;
}) {
  const [state, dispatch] = useReducer(playbackState, {
    phase: claimed && !policy.replay ? 'locked' : 'idle',
    spent: claimed && !policy.replay,
  });
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  const [clock, setClock] = useState(0);
  const [duration, setDuration] = useState(0);
  const player = useRef<HTMLAudioElement>(null);
  const objectUrl = useRef('');
  const download = useRef<AbortController | null>(null);
  const retry = useRef(0);
  const playhead = useRef(0);
  const restore = useRef(0);
  const finished = useRef(false);
  const reported = useRef<Set<Code>>(new Set());
  useEffect(
    () => () => {
      download.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  useEffect(() => {
    if (!policy.replay || state.phase !== 'loading') return;
    const timeout = window.setTimeout(() => {
      dispatch('error');
      setMessage('Đang tải quá lâu. Kiểm tra mạng rồi thử lại.');
    }, 12000);
    return () => window.clearTimeout(timeout);
  }, [policy.replay, state.phase, url]);

  function report(code: Code) {
    if (reported.current.has(code)) return;
    reported.current.add(code);
    void fetch('/api/audio-events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source, code }),
      keepalive: true,
      referrerPolicy: 'no-referrer',
    }).catch(() => undefined);
  }

  async function prepare() {
    if (!playbackRequestAllowed(state, policy.replay)) return;
    if (!navigator.onLine) {
      setMessage('Mất kết nối. Kết nối lại rồi thử tải audio.');
      dispatch('error');
      report('network');
      return;
    }
    setMessage('');
    dispatch('request');
    if (policy.replay) {
      // Restore the last position after refreshing an expired or failed signed URL.
      restore.current = policy.seek ? playhead.current : 0;
      setUrl(freshAudioUrl(src, retry.current++));
      return;
    }
    const controller = new AbortController();
    download.current = controller;
    try {
      const response = await fetch(src, {
        method: 'POST',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (response.status === 409) {
        dispatch('locked');
        setMessage('Lượt phát của đoạn này đã được cấp.');
        return;
      }
      if (!response.ok) throw new Error('Download failed');
      dispatch('spent');
      const blob = await response.blob();
      if (!blob.size) throw new Error('Download failed');
      objectUrl.current = URL.createObjectURL(blob);
      setUrl(objectUrl.current);
    } catch {
      if (controller.signal.aborted) return;
      dispatch('error');
      setMessage(
        'Không tải được đoạn audio. Nếu hệ thống đã cấp lượt phát, bạn vẫn có thể lưu câu trả lời.',
      );
      report(navigator.onLine ? 'download_failed' : 'network');
    } finally {
      download.current = null;
    }
  }

  async function play() {
    if (!player.current || (!policy.replay && finished.current)) return;
    try {
      if (policy.replay && player.current.ended && policy.seek)
        player.current.currentTime = 0;
      await player.current.play();
      setMessage('');
    } catch {
      setMessage(
        'Trình duyệt chưa phát được. Hãy bấm Phát khi audio đã sẵn sàng.',
      );
      report('play_blocked');
    }
  }

  const active = state.phase === 'playing' || state.phase === 'waiting';
  const time = (seconds: number) =>
    Math.floor(seconds / 60) +
    ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0');
  const showStart = !url || state.phase === 'error';
  return (
    <div className="listening-player">
      {!policy.replay && (
        <p>Đoạn này chỉ được phát một lần, không có nút tạm dừng hoặc tua.</p>
      )}
      {url && (
        <audio
          key={url}
          ref={player}
          aria-label="Âm thanh Listening"
          src={url}
          preload="auto"
          onLoadedMetadata={(event) => {
            const audio = event.currentTarget;
            audio.setAttribute('disableremoteplayback', '');
            setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
            if (
              policy.seek &&
              restore.current > 0 &&
              restore.current < audio.duration
            )
              audio.currentTime = restore.current;
          }}
          onCanPlay={() => {
            if (state.phase === 'loading') dispatch('ready');
          }}
          onPlaying={(event) => {
            if (!policy.replay && finished.current) event.currentTarget.pause();
            else {
              finished.current = false;
              dispatch('playing');
              report('started');
            }
          }}
          onPause={() => {
            if (!finished.current) dispatch('paused');
          }}
          onStalled={() => {
            if (state.phase === 'playing') dispatch('waiting');
          }}
          onWaiting={() => {
            if (state.phase === 'playing') dispatch('waiting');
          }}
          onTimeUpdate={(event) => {
            const audio = event.currentTarget;
            if (!audio.seeking) {
              playhead.current = audio.currentTime;
              setClock(audio.currentTime);
            }
          }}
          onSeeking={(event) => {
            const audio = event.currentTarget;
            if (
              !policy.seek &&
              Math.abs(audio.currentTime - playhead.current) > 0.35
            )
              audio.currentTime = playhead.current;
          }}
          onEnded={() => {
            finished.current = true;
            if (policy.replay) playhead.current = 0;
            dispatch('ended');
          }}
          onError={() => {
            dispatch('error');
            setMessage('Audio không tải được hoặc liên kết đã hết hạn.');
            report(navigator.onLine ? 'media' : 'network');
          }}
        />
      )}
      <div className="learner-actions">
        {showStart && playbackRequestAllowed(state, policy.replay) && (
          <Button onClick={() => void prepare()}>
            {state.phase === 'error' ? 'Thử tải lại audio' : 'Tải audio'}
          </Button>
        )}
        {!showStart &&
          !active &&
          state.phase !== 'loading' &&
          state.phase !== 'locked' &&
          (policy.replay || state.phase !== 'ended') && (
            <Button onClick={() => void play()}>
              {state.phase === 'paused'
                ? 'Tiếp tục'
                : state.phase === 'ended'
                  ? 'Nghe lại'
                  : 'Phát'}
            </Button>
          )}
        {state.phase === 'waiting' && policy.replay && (
          <Button onClick={() => void prepare()}>Tải lại audio</Button>
        )}
        {active && policy.pause && (
          <Button onClick={() => player.current?.pause()}>Tạm dừng</Button>
        )}
      </div>
      {!!duration && (
        <div className="listening-time">
          {policy.seek && state.phase !== 'error' ? (
            <label className="vocab-field">
              Vị trí phát
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={Math.min(clock, duration)}
                aria-valuetext={time(clock)}
                onChange={(event) => {
                  if (player.current)
                    player.current.currentTime = Number(event.target.value);
                }}
              />
            </label>
          ) : (
            <progress
              aria-label="Thời gian đã phát"
              value={Math.min(clock, duration)}
              max={duration}
            />
          )}
          <span>
            {time(clock)} / {time(duration)}
          </span>
        </div>
      )}
      <p role="status">
        {message ||
          (state.phase === 'loading'
            ? 'Đang tải audio…'
            : state.phase === 'waiting'
              ? 'Đang đệm audio…'
              : state.phase === 'locked'
                ? 'Đã dùng lượt phát của đoạn này.'
                : state.phase === 'ended'
                  ? 'Đã phát xong.'
                  : '')}
      </p>
    </div>
  );
}
