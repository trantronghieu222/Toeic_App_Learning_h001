export const channels = { in_app: 'Trong ứng dụng', email: 'Email' };
export const topics = {
  study_reminder: 'Nhắc học hôm nay',
  overdue_tasks: 'Nhắc nhiệm vụ quá hạn',
};
export type Channel = keyof typeof channels;
export type Topic = keyof typeof topics;
export type NoticeSettings = {
  channels: Partial<Record<Channel, boolean>>;
  topics: Record<string, boolean>;
};

export const weekdays = [
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
  'Chủ nhật',
];

export type Task = {
  id: string;
  title: string;
  reason: string;
  due_on: string;
  minutes: number;
  status: 'pending' | 'done' | 'skipped';
  revision: number;
  lane: 'vocabulary' | 'lesson' | 'reading' | 'practice' | null;
  content_version_id: string | null;
  lesson_id: string | null;
  practice_part: number | null;
  practice_difficulty: number | null;
};
export type StudySettings = { days: number[]; reminder: string };

export function taskPath(task: Task) {
  switch (task.lane) {
    case 'vocabulary':
      return task.title === 'Ôn từ đến hạn'
        ? '/vocabulary/review'
        : '/vocabulary';
    case 'lesson':
      return task.content_version_id && task.lesson_id
        ? `/courses/${task.content_version_id}/lessons/${task.lesson_id}`
        : '/courses?mine=1';
    case 'reading':
      return task.content_version_id
        ? `/reading/${task.content_version_id}`
        : '/reading';
    case 'practice':
      return task.practice_part
        ? `/practice?part=${task.practice_part}${task.practice_difficulty ? '&difficulty=' + task.practice_difficulty : ''}`
        : '/practice';
    default:
      return null;
  }
}
