export const partTitles = [
  'Mô tả hình ảnh',
  'Hỏi – đáp',
  'Hội thoại',
  'Bài nói',
  'Hoàn thành câu',
  'Hoàn thành đoạn văn',
  'Đọc hiểu',
];

export type Question = {
  id: string;
  revision: number;
  part: number;
  difficulty: number;
  skill: string | null;
  question_type: string | null;
  topic: string;
  tags: string[];
  stem: string;
  title: string;
  stimulus: string | null;
  image_alt: string | null;
  audio: boolean;
  image: boolean;
  publisher: string;
  source: string | null;
  url: string | null;
  attribution: string;
  license: string;
  choices: { id: string; position: number; body: string | null }[];
  solution: {
    explanation: string;
    transcript: string | null;
    correct_choice: string;
  } | null;
};
export type Item = {
  position: number;
  available: boolean;
  question: Question | null;
  answer: { choice: string; correct: boolean } | null;
  words: { id: string; lemma: string; meaning: string }[] | null;
};
export type Session = {
  id: string;
  part: number;
  requested: number;
  items: Item[];
};
export type History = {
  id: string;
  part: number;
  started_at: string;
  answered: number;
  total: number;
};
export type ReviewEntry = {
  id: string;
  title: string | null;
  part: number;
  revision: number;
  session_id: string | null;
  item_position: number | null;
  available: boolean;
};
export type Queue = {
  editor: boolean;
  reviewer: boolean;
  entries: {
    id: string;
    title: string;
    revision: number;
    status: string;
    author_id: string;
    part: number;
    topic: string;
  }[];
};
export type Preview = Question & {
  issues: string[];
  editable_stimulus: string | null;
  passage: string | null;
  expires: string | null;
  audio_asset: string | null;
  image_asset: string | null;
  word_ids: string[];
  rejection: string | null;
};
