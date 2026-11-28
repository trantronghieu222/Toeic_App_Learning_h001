import { requirePage } from '@/features/auth/server';
import { studyTasks } from '@/features/learner/data';
import { LearnerPage, LoadFailure, Panel } from '@/features/learner/view';
import { displayDate } from '@/features/learner/dates';

export const metadata = { title: 'Kế hoạch học' };
const statusLabels: Record<string, string> = {
  pending: 'Chưa hoàn thành',
  done: 'Đã hoàn thành',
  skipped: 'Đã bỏ qua',
};

export default async function Page() {
  const { account, client } = await requirePage();
  const tasks = await studyTasks(client, account.id, 30);
  return (
    <LearnerPage
      title="Kế hoạch học"
      description={
        account.daily_minutes === null
          ? 'Xem các nhiệm vụ trong kế hoạch hiện tại.'
          : `Mục tiêu học mỗi ngày: ${account.daily_minutes} phút.`
      }
    >
      <Panel title="Nhiệm vụ trong kế hoạch hiện tại">
        {tasks.error ? (
          <LoadFailure />
        ) : tasks.data?.length ? (
          <ul className="learner-list">
            {tasks.data.map((task) => (
              <li key={task.id}>
                <h3>{task.title}</h3>
                <p>{task.reason}</p>
                <time dateTime={task.due_on}>
                  {displayDate(task.due_on)}
                </time> · {task.minutes} phút ·{' '}
                {statusLabels[task.status] ?? 'Chưa xác định'}
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có nhiệm vụ học tập.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
