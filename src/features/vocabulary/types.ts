export const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const parts = [1, 2, 3, 4, 5, 6, 7];
export const ratings = ['Quên', 'Khó nhớ', 'Nhớ', 'Rất dễ'];
export const pageSize = 24;

export type Source = { type: 'lesson' | 'question' | 'reading'; id: string };
export type Word = {
  version_id: string;
  lemma: string;
  meaning_vi: string;
  part_of_speech: string;
  ipa: string | null;
  topic: string;
  level: string | null;
  toeic_part: number | null;
  revision: number;
  attribution: string | null;
  original_url: string | null;
  has_audio: boolean;
};
export type ReviewItem = {
  id: string;
  version_id: string;
  lemma: string | null;
  meaning_vi: string | null;
  note: string | null;
  due_at: string;
  last_rating: number | null;
  due_status: 'due' | 'overdue' | 'upcoming';
};
export type Stats = {
  due: number;
  saved: number;
  remembered: number;
  reviewed_today: number;
};
