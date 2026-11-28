export type AudioPolicy = { replay: boolean; seek: boolean; pause: boolean };
export type ExamTrack = AudioPolicy & {
  id: string;
  duration: number | null;
  claimed: boolean;
};
export type ListeningItem = {
  position: number;
  stem: string;
  part: number;
  choice: string | null;
  revision: number;
  marked: boolean;
  options: { id: string; position: number; body: string | null }[] | null;
  audio: ExamTrack | null;
};
export type ListeningAttempt = {
  id: string;
  title: string;
  deadline: string | null;
  items: ListeningItem[];
};
export type AttemptSummary = {
  id: string;
  title: string;
  started_at: string;
  deadline_at: string | null;
};
export type AudioVersion = {
  id: string;
  version: number;
  prior: string | null;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  duration_ms: number;
  publisher: string;
  license: string;
  attribution: string;
  latest: boolean;
};
