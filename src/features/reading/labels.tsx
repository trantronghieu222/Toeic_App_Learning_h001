import { displayDate } from '@/features/learner/dates';
import type { Entry } from './types';

export function ReadingLabels({ entry }: { entry: Entry }) {
  return (
    <p>
      {entry.is_demo && <strong>Demo · </strong>}
      {entry.kind === 'news' ? 'Tin tức' : 'Truyện ngắn'} · {entry.level} ·{' '}
      {entry.topic} · {entry.reading_minutes} phút
      {entry.original_published_on && (
        <>
          {' '}
          · Đăng{' '}
          <time dateTime={entry.original_published_on}>
            {displayDate(entry.original_published_on)}
          </time>
        </>
      )}
      {entry.rights_expired && <> · Đã hết quyền sử dụng nội dung</>}
      {!entry.rights_expired && entry.usage_mode === 'excerpt' && (
        <> · Trích đoạn</>
      )}
      {!entry.rights_expired && entry.usage_mode === 'link_only' && (
        <> · Đọc tại nguồn</>
      )}
    </p>
  );
}
