import type { ExamTrack } from '@/features/listening/types';

export type Section = {
  name: 'listening' | 'reading';
  opens: string;
  closes: string;
  active: boolean;
};
export type ExamItem = {
  position: number;
  section: Section['name'];
  part: number;
  choice: string | null;
  revision: number;
  stem: string | null;
  stimulus: string | null;
  imageAlt: string | null;
  audio: ExamTrack | null;
  options: { id: string; position: number; body: string | null }[] | null;
  feedback: {
    explanation: string;
    correctChoice: string;
    transcript?: string | null;
  } | null;
};
export type Breakdown = {
  section: Section['name'];
  part: number | null;
  correct: number;
  incorrect: number;
  omitted: number;
};
export type ExamResult = {
  correct: number;
  incorrect: number;
  omitted: number;
  listening: number | null;
  reading: number | null;
  scale: string | null;
  scaleRevision: number | null;
  breakdown: Breakdown[];
};
export type Snapshot = {
  id: string;
  title: string;
  mode: string;
  status: string;
  started: string;
  deadline: string | null;
  managed: boolean;
  serverTime: string;
  resumeGrace: number | null;
  sections: Section[];
  items: ExamItem[];
  result: ExamResult | null;
};
export type Catalog = {
  id: string;
  title: string;
  revision: number;
  mode: string;
  duration_seconds: number;
  item_count: number;
};
export type History = {
  id: string;
  title: string;
  mode: string;
  status: string;
  started_at: string;
  closed_at: string | null;
};
export type DraftKind = 'test' | 'score_table';
export type Draft = {
  kind: DraftKind;
  title: string;
  revision: number;
  status: string;
  author: string;
  note: string | null;
  config: object;
};
export type Editorial = {
  editTest: boolean;
  editScale: boolean;
  reviewTest: boolean;
  reviewScale: boolean;
  admin: boolean;
  entries: {
    id: string;
    title: string;
    kind: DraftKind;
    revision: number;
    status: string;
    author_id: string;
  }[];
};
