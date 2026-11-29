import { requirePage } from '@/features/auth/server';
import { displayDate } from '@/features/learner/dates';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { StartExam } from '@/features/exams/start';
import type { Catalog, Editorial, History } from '@/features/exams/types';

export const metadata = { title: 'Thi TOEIC' };

export default async function Page() {
  const { client, account } = await requirePage();
  const [forms, recent, editorial] = await Promise.all([
    client.rpc('exam_catalog'),
    client.rpc('exam_history'),
    account.roles.some((role) => ['admin', 'editor', 'reviewer'].includes(role))
      ? client.rpc('exam_editorial')
      : null,
  ]);
  const catalog = (forms.data as Catalog[] | null) ?? [];
  const history = (recent.data as History[] | null) ?? [];
  const queue = editorial?.data as Editorial | null;
  return (
    <LearnerPage
      title="Thi TOEIC"
      description="Làm mini test và mock test Listening & Reading theo phiên bản đề."
    >
      {(queue?.editTest ||
        queue?.editScale ||
        queue?.reviewTest ||
        queue?.reviewScale ||
        queue?.admin) && (
        <div>
          <StudyLink href="/exams/editorial">
            Quản lý đề và bảng quy đổi
          </StudyLink>
        </div>
      )}
      <Panel title="Đề thi đã xuất bản">
        {forms.error ? (
          <LoadFailure />
        ) : catalog.length ? (
          <ul className="learner-list">
            {catalog.map((form) => (
              <li key={form.id}>
                <h3>{form.title}</h3>
                <p>
                  {form.mode === 'mock' ? 'Mock test' : 'Mini test'} ·{' '}
                  {form.item_count} câu ·{' '}
                  {Math.ceil(form.duration_seconds / 60)} phút · v
                  {form.revision}
                </p>
                <StartExam form={form.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có đề thi đã xuất bản.</p>
        )}
      </Panel>
      <Panel title="Lượt làm bài gần đây">
        {recent.error ? (
          <LoadFailure />
        ) : history.length ? (
          <ul className="learner-list">
            {history.map((entry) => (
              <li key={entry.id}>
                <StudyLink href={'/exams/' + entry.id}>
                  {entry.title} ·{' '}
                  {entry.status === 'in_progress'
                    ? 'Mở lượt thi'
                    : 'Xem kết quả'}
                </StudyLink>
                <p>{displayDate(entry.started_at, account.timezone)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p>Bạn chưa có lượt thi.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
