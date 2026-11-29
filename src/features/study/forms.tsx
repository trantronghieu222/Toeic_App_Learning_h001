'use client';

import { useActionState, useState } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import {
  markStudyNoticeRead,
  saveNotificationSettings,
  saveStudySettings,
  updateStudyTask,
} from './actions';
import {
  channels,
  topics,
  weekdays,
  type Channel,
  type NoticeSettings,
  type StudySettings,
  type Task,
} from './notifications';

type Profile = {
  target_score: number | null;
  exam_date: string | null;
  daily_minutes: number | null;
  timezone: string;
};

export function StudySettingsForm({
  account,
  saved,
  today,
  zones,
}: {
  account: Profile;
  saved: StudySettings | null;
  today: string;
  zones: string[];
}) {
  const [message, action, pending] = useActionState(saveStudySettings, '');
  const [config, setConfig] = useState({
    score: String(account.target_score ?? ''),
    exam: account.exam_date ?? '',
    minutes: String(account.daily_minutes ?? 30),
    zone: account.timezone,
    reminder: saved?.reminder.slice(0, 5) ?? '19:00',
    days: saved?.days ?? [1, 2, 3, 4, 5],
  });
  return (
    <form action={action}>
      <fieldset className="course-editor" disabled={pending}>
        <legend>Mục tiêu và giờ học</legend>
        <Input
          id="study-score"
          name="score"
          label="Điểm mục tiêu TOEIC"
          type="number"
          min={10}
          max={990}
          step={5}
          required
          value={config.score}
          onChange={(e) => setConfig({ ...config, score: e.target.value })}
        />
        <Input
          id="study-exam-date"
          name="exam"
          label="Ngày thi dự kiến"
          type="date"
          min={today}
          value={config.exam}
          onChange={(e) => setConfig({ ...config, exam: e.target.value })}
        />
        <Input
          id="study-minutes"
          name="minutes"
          label="Số phút mỗi ngày"
          type="number"
          min={5}
          max={300}
          required
          value={config.minutes}
          onChange={(e) => setConfig({ ...config, minutes: e.target.value })}
        />
        <Input
          id="study-zone"
          name="zone"
          label="Múi giờ"
          list="study-zones"
          required
          value={config.zone}
          onChange={(e) => setConfig({ ...config, zone: e.target.value })}
        />
        <datalist id="study-zones">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <Input
          id="study-reminder"
          name="reminder"
          label="Giờ nhắc theo múi giờ đã chọn"
          type="time"
          required
          value={config.reminder}
          onChange={(e) => setConfig({ ...config, reminder: e.target.value })}
        />
        <fieldset className="study-days">
          <legend>Ngày học trong tuần</legend>
          {weekdays.map((day, index) => (
            <label key={day}>
              <input
                type="checkbox"
                name="days"
                value={index + 1}
                checked={config.days.includes(index + 1)}
                onChange={(e) => {
                  const checked = e.currentTarget.checked;
                  setConfig({
                    ...config,
                    days: checked
                      ? [...config.days, index + 1]
                      : config.days.filter((n) => n !== index + 1),
                  });
                }}
              />{' '}
              {day}
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={!config.days.length}>
          {pending ? 'Đang lưu…' : 'Lưu kế hoạch'}
        </Button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}

export function TaskControls({ task, today }: { task: Task; today: string }) {
  const [message, action, pending] = useActionState(
    updateStudyTask.bind(null, task.id, task.revision),
    '',
  );
  const [operation, setOperation] = useState('done');
  const [day, setDay] = useState(task.due_on < today ? today : task.due_on);
  return (
    <form action={action} className="vocab-filters">
      <Select
        id={'task-operation-' + task.id}
        label="Thao tác"
        name="operation"
        value={operation}
        onChange={(e) => setOperation(e.target.value)}
      >
        <option value="done">Hoàn thành</option>
        <option value="reschedule">Đổi lịch</option>
        <option value="skip">Bỏ qua</option>
      </Select>
      {operation === 'reschedule' && (
        <Input
          id={'task-date-' + task.id}
          label="Ngày mới"
          name="day"
          type="date"
          min={today}
          required
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang cập nhật…' : 'Cập nhật'}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}

export function NotificationForm({
  channel,
  settings,
}: {
  channel: Channel;
  settings: NoticeSettings;
}) {
  const [message, action, pending] = useActionState(
    saveNotificationSettings.bind(null, channel),
    '',
  );
  const [enabled, setEnabled] = useState(!!settings.channels[channel]);
  const [daily, setDaily] = useState(
    !!settings.topics[channel + '/study_reminder'],
  );
  const [overdue, setOverdue] = useState(
    !!settings.topics[channel + '/overdue_tasks'],
  );
  return (
    <form action={action}>
      <fieldset className="course-editor" disabled={pending}>
        <legend>{channels[channel]}</legend>
        <div className="study-days">
          <label>
            <input
              name="enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />{' '}
            Bật kênh
          </label>
          <label>
            <input
              name="reminders"
              type="checkbox"
              checked={daily}
              onChange={(e) => setDaily(e.target.checked)}
            />{' '}
            {topics.study_reminder}
          </label>
          <label>
            <input
              name="overdue"
              type="checkbox"
              checked={overdue}
              onChange={(e) => setOverdue(e.target.checked)}
            />{' '}
            {topics.overdue_tasks}
          </label>
        </div>
        <Button type="submit">{pending ? 'Đang lưu…' : 'Lưu tùy chọn'}</Button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}

export function NoticeRead({ id }: { id: string }) {
  const [message, action, pending] = useActionState(markStudyNoticeRead, '');
  return (
    <form action={action}>
      <input type="hidden" name="noticeId" value={id} />
      <Button type="submit" disabled={pending}>
        Đánh dấu đã đọc
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
