export type Course = {
  id: string;
  title: string;
  summary: string;
  level: string;
  goal_score: number | null;
  duration_minutes: number | null;
  is_demo: boolean;
  archived: boolean;
  enrolled: boolean;
};
export type Outline = Course & {
  revision: number;
  resume: string | null;
  modules: {
    id: string;
    title: string;
    lessons: { id: string; title: string; percent: number | null }[];
  }[];
};
export type Activity = {
  id: string;
  kind: 'text' | 'media' | 'content';
  body: string | null;
  required: boolean;
  target: string | null;
  target_kind: 'word' | 'question' | 'news' | 'story' | null;
  title: string | null;
  mime: string | null;
  transcript?: string | null;
  transcriptLanguage?: string | null;
  captionLanguage?: string | null;
  completed: boolean;
  available: boolean;
  stem: string | null;
  choices: { id: string; body: string }[] | null;
};
export type Lesson = {
  id: string;
  title: string;
  body: string;
  course: string;
  percent: number;
  started: boolean;
  archived: boolean;
  next: string | null;
  activities: Activity[];
};
export type DraftActivity = {
  kind: Activity['kind'];
  body?: string;
  target?: string;
  asset?: string;
  required: boolean;
};
export type DraftLesson = {
  title: string;
  body: string;
  activities: DraftActivity[];
};
export type DraftModule = { title: string; lessons: DraftLesson[] };
export type Draft = {
  title: string;
  summary: string;
  level: string;
  goal: number | null;
  minutes: number | null;
  modules: DraftModule[];
  rejection: string | null;
  issues: string[];
};
export type EditorialEntry = {
  id: string;
  root: string;
  title: string;
  revision: number;
  status: string;
  author_id: string | null;
  archived: boolean;
};
export type Editorial = {
  editor: boolean;
  reviewer: boolean;
  admin: boolean;
  entries: EditorialEntry[];
};
