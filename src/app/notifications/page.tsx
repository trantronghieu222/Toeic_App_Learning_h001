import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { displayDate } from '@/features/learner/dates';
import { NotificationForm, NoticeRead } from '@/features/study/forms';
import {
  channels,
  topics,
  type Channel,
  type NoticeSettings,
  type Topic,
  type StudySettings,
} from '@/features/study/notifications';
import { studyEmailAdapter } from '@/features/study/provider';

export const metadata = { title: 'Thông báo' };
const emptySettings: NoticeSettings = { channels: {}, topics: {} };
const states: Record<string, string> = {
  pending: 'Đang chờ xử lý',
  sent: 'Đã gửi',
  failed: 'Không gửi được',
  cancelled: 'Đã hủy',
};

export default async function Page() {
  const { account, client } = await requirePage();
  const [events, preferences, study] = await Promise.all([
    client
      .from('notification_events')
      .select(
        'id,channel,status,scheduled_at,sent_at,read_at,notification_kind,task_count,delivery_attempts',
      )
      .eq('profile_id', account.id)
      .order('scheduled_at', { ascending: false })
      .order('id')
      .limit(30),
    client.rpc('my_notification_settings'),
    client.rpc('my_study_settings'),
  ]);
  const emailConfigured = !!studyEmailAdapter();
  const schedulerReady =
    (process.env.STUDY_SCHEDULER_SECRET?.length ?? 0) >= 32 &&
    !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  const settings = (preferences.data as NoticeSettings | null) ?? emptySettings;
  const schedule = study.data as StudySettings | null;
  return (
    <LearnerPage
      title="Thông báo"
      description="Bật hoặc tắt từng kênh và loại nhắc học."
    >
      <div className="learner-grid">
        <Panel title="Thông báo gần đây">
          {events.error ? (
            <LoadFailure />
          ) : events.data.length ? (
            <ul className="learner-list">
              {events.data.map((event) => {
                const channel =
                  channels[event.channel as Channel] ?? event.channel;
                const label =
                  topics[event.notification_kind as Topic] ?? 'Thông báo';
                const status =
                  event.channel === 'email' &&
                  event.status === 'pending' &&
                  !emailConfigured
                    ? 'Chờ cấu hình email'
                    : event.channel === 'email' &&
                        event.status === 'pending' &&
                        event.delivery_attempts > 0
                      ? 'Chờ thử lại'
                      : (states[event.status] ?? event.status);
                return (
                  <li key={event.id}>
                    <h3>{label}</h3>
                    <p>
                      {channel} · {status}
                    </p>
                    {!!event.task_count && <p>{event.task_count} nhiệm vụ.</p>}
                    {(event.sent_at ?? event.scheduled_at) && (
                      <time dateTime={event.sent_at ?? event.scheduled_at}>
                        {displayDate(
                          event.sent_at ?? event.scheduled_at,
                          account.timezone,
                        )}
                      </time>
                    )}
                    {event.channel === 'in_app' &&
                      event.status === 'sent' &&
                      (event.read_at ? (
                        <p>Đã đọc</p>
                      ) : (
                        <>
                          <p>Chưa đọc</p>
                          <NoticeRead id={event.id} />
                        </>
                      ))}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>Chưa có thông báo nào.</p>
          )}
        </Panel>
        <Panel title="Tùy chọn nhắc học">
          {!schedulerReady && (
            <p>Scheduler chưa được cấu hình trong ứng dụng.</p>
          )}
          {!emailConfigured && (
            <p>
              Email chưa bật hoặc chưa cấu hình nhà cung cấp. Hệ thống chưa gửi
              email.
            </p>
          )}
          {schedule && (
            <p>
              Giờ nhắc {schedule.reminder.slice(0, 5)} · {account.timezone}
            </p>
          )}
          <StudyLink href="/study-plan">Đổi ngày học và giờ nhắc</StudyLink>
          {preferences.error || study.error ? (
            <LoadFailure />
          ) : (
            (Object.keys(channels) as Channel[]).map((channel) => (
              <NotificationForm
                key={channel}
                channel={channel}
                settings={settings}
              />
            ))
          )}
        </Panel>
      </div>
    </LearnerPage>
  );
}
