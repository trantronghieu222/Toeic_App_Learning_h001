import { requirePage } from '@/features/auth/server';
import { studyTasks } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { displayDate } from '@/features/learner/dates';
import { localStudyDay } from '@/features/study/dates';
import { StudySettingsForm, TaskControls } from '@/features/study/forms';
import {
  taskPath,
  type StudySettings,
  type Task,
} from '@/features/study/notifications';

export const metadata = { title: 'Kế hoạch học' };

function taskStatus(task: Task, today: string) {
  return task.status === 'done'
    ? 'Đã hoàn thành'
    : task.status === 'skipped'
      ? 'Đã bỏ qua'
      : task.due_on < today
        ? 'Quá hạn'
        : 'Đang chờ';
}

export default async function Page() {
  const { account, client } = await requirePage();
  const [settings, pending, history] = await Promise.all([
    client.rpc('my_study_settings'),
    studyTasks(client, account.id, 40),
    studyTasks(client, account.id, 20, 'history'),
  ]);
  const today = localStudyDay(account.timezone);
  const zones = [
    ...new Set([
      'Asia/Ho_Chi_Minh',
      'UTC',
      account.timezone,
      ...Intl.supportedValuesOf('timeZone'),
    ]),
  ];
  return (
    <LearnerPage
      title="Kế hoạch học"
      description="Chọn mục tiêu và ngày học. Hệ thống ưu tiên từ vựng trong mỗi buổi."
    >
      <div>
        <StudyLink href="/notifications">Tùy chọn nhắc học</StudyLink>
      </div>
      <Panel title="Thiết lập kế hoạch">
        {settings.error ? (
          <LoadFailure />
        ) : (
          <StudySettingsForm
            account={account}
            saved={settings.data as StudySettings | null}
            today={today}
            zones={zones}
          />
        )}
      </Panel>
      <Panel title="Nhiệm vụ đang chờ">
        {pending.error ? (
          <LoadFailure />
        ) : pending.data?.length ? (
          <ul className="learner-list">
            {pending.data.map((task) => {
              const path = taskPath(task);
              return (
                <li key={task.id}>
                  <h3>{task.title}</h3>
                  <p>{task.reason}</p>
                  <p>
                    <time dateTime={task.due_on}>
                      {displayDate(task.due_on)}
                    </time>{' '}
                    · {task.minutes} phút ·{' '}
                    <strong>{taskStatus(task, today)}</strong>
                  </p>
                  {path && <StudyLink href={path}>Mở hoạt động</StudyLink>}
                  <TaskControls key={task.revision} task={task} today={today} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Chưa có nhiệm vụ đang chờ. Lưu lịch học để tạo buổi đầu tiên.</p>
        )}
      </Panel>
      <Panel title="Nhiệm vụ gần đây">
        {history.error ? (
          <LoadFailure />
        ) : history.data?.length ? (
          <ul className="learner-list">
            {history.data.map((task) => (
              <li key={task.id}>
                <h3>{task.title}</h3>
                <p>
                  {displayDate(task.due_on)} · {taskStatus(task, today)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p>Chưa có nhiệm vụ đã hoàn thành hoặc bỏ qua.</p>
        )}
      </Panel>
    </LearnerPage>
  );
}
