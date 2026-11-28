import { requirePage } from '@/features/auth/server';
import { LearnerPage, LoadFailure, Panel } from '@/features/learner/view';
import { displayDate } from '@/features/learner/dates';

export const metadata = { title: 'Thông báo' };
const channels: Record<string, string> = {
  in_app: 'Trong ứng dụng',
  email: 'Email',
  push: 'Thông báo đẩy',
};

export default async function Page() {
  const { account, client } = await requirePage();
  const [events, preferences] = await Promise.all([
    client
      .from('notification_events')
      .select('id,channel,sent_at,read_at')
      .eq('profile_id', account.id)
      .eq('status', 'sent')
      .order('sent_at', { ascending: false })
      .order('id')
      .limit(20),
    client
      .from('notification_preferences')
      .select('channel,enabled,reminder_time')
      .eq('profile_id', account.id)
      .order('channel'),
  ]);
  return (
    <LearnerPage
      title="Thông báo"
      description="Xem thông báo đã gửi và tùy chọn nhắc học hiện tại."
    >
      <div className="learner-grid">
        <Panel title="Thông báo gần đây">
          {events.error ? (
            <LoadFailure />
          ) : events.data.length ? (
            <ul className="learner-list">
              {events.data.map((event) => (
                <li key={event.id}>
                  <strong>{channels[event.channel]}</strong> ·{' '}
                  {event.read_at ? 'Đã đọc' : 'Chưa đọc'}
                  <br />
                  <time dateTime={event.sent_at}>
                    {displayDate(event.sent_at, account.timezone)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có thông báo nào.</p>
          )}
        </Panel>
        <Panel title="Tùy chọn nhắc học">
          {preferences.error ? (
            <LoadFailure />
          ) : preferences.data.length ? (
            <ul className="learner-list">
              {preferences.data.map((preference) => (
                <li key={preference.channel}>
                  {channels[preference.channel]} ·{' '}
                  {preference.enabled ? 'Đang bật' : 'Đang tắt'}
                  {preference.enabled && preference.reminder_time
                    ? ` · ${preference.reminder_time.slice(0, 5)} (${account.timezone})`
                    : null}
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa thiết lập tùy chọn nhắc học.</p>
          )}
        </Panel>
      </div>
    </LearnerPage>
  );
}
