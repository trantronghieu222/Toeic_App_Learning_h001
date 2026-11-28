export type Playback = {
  phase:
    | 'idle'
    | 'loading'
    | 'ready'
    | 'playing'
    | 'paused'
    | 'waiting'
    | 'error'
    | 'ended'
    | 'locked';
  spent: boolean;
};
export type PlaybackEvent =
  | 'request'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'waiting'
  | 'error'
  | 'ended'
  | 'spent'
  | 'locked';

export function playbackState(state: Playback, event: PlaybackEvent): Playback {
  if (state.phase === 'locked') return state;
  if (event === 'spent') return { ...state, spent: true };
  if (event === 'locked') return { phase: 'locked', spent: true };
  if (state.phase === 'ended' && state.spent) return state;
  return { ...state, phase: event === 'request' ? 'loading' : event };
}

export function playbackRequestAllowed(state: Playback, replay: boolean) {
  return (
    state.phase !== 'loading' &&
    state.phase !== 'locked' &&
    (replay || !state.spent)
  );
}

export function freshAudioUrl(source: string, resolution: number) {
  const separator = source.includes('?') ? '&' : '?';
  return resolution ? `${source}${separator}retry=${resolution}` : source;
}
