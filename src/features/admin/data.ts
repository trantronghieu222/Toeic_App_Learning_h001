export const kinds = {
  all: 'Tất cả nội dung',
  course: 'Khóa học',
  word: 'Từ vựng',
  story: 'Truyện',
  news: 'Tin tức',
  question: 'Luyện Part',
  test: 'Bài thi',
} as const;

export type Query = Record<string, string | string[] | undefined>;
export function value(query: Query, name: string) {
  return typeof query[name] === 'string' ? query[name] : '';
}

export function filters(query: Query) {
  const days = Number(value(query, 'days'));
  const bucket = value(query, 'bucket');
  const kind = value(query, 'kind');
  return {
    days: [7, 30, 90].includes(days) ? days : 30,
    bucket: ['day', 'week', 'month'].includes(bucket) ? bucket : 'day',
    kind_filter: Object.hasOwn(kinds, kind)
      ? (kind as keyof typeof kinds)
      : 'all',
  };
}

export type Metrics = {
  asOf: string;
  threshold: number;
  from: string;
  to: string;
  totalUsers: number | null;
  newUsers: number | null;
  activeUsers: number | null;
  plannedMinutes: number | null;
  learnedWords: number | null;
  reviewedWords: number | null;
  courseCompletion: number | null;
  activity: { kind: string; count: number }[] | null;
  trend: { day: string; count: number; learners: number }[] | null;
  courses: { label: string; count: number; complete: number }[] | null;
  parts: { label: string; count: number; complete: number }[] | null;
};

export const labels: Record<string, string> = {
  totalUsers: 'Tổng tài khoản',
  newUsers: 'Đăng ký mới',
  activeUsers: 'Học viên hoạt động',
  plannedMinutes: 'Phút theo kế hoạch đã hoàn thành',
  learnedWords: 'Từ mới đã học',
  reviewedWords: 'Lượt ôn lại từ',
  task: 'Hoạt động theo kế hoạch đã hoàn thành',
  courseCompletion: 'Hoàn thành khóa học (%)',
  word: 'Lượt học và ôn từ',
  story: 'Truyện đã đọc',
  news: 'Tin đã đọc',
  course: 'Bài học hoàn thành',
  question: 'Lượt luyện Part',
  test: 'Lượt thi',
  pending: 'Chờ duyệt',
  reports: 'Báo lỗi chưa xử lý',
  media: 'Media cần kiểm tra',
  rights: 'Tin cần rà soát nguồn và quyền',
};

export const navigation = [
  ['', 'Tổng quan'],
  ['users', 'Người dùng và quyền'],
  ['content', 'Nội dung và duyệt'],
  ['reports', 'Báo lỗi và media'],
  ['sources', 'Nguồn và giấy phép'],
  ['audit', 'Nhật ký kiểm toán'],
] as const;

export const editors = [
  ['/courses/editorial', 'Khóa học và bài học'],
  ['/practice/editorial', 'Ngân hàng câu hỏi'],
  ['/reading/editorial', 'Truyện và tin tức'],
  ['/exams/editorial', 'Đề thi và bảng điểm'],
  ['/admin/listening', 'Media Listening'],
] as const;

export const vietnamTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
