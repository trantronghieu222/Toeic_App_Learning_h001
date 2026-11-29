import type { Topic } from './notifications';

export type Delivery = { delivered: boolean; retryable: boolean };
export type EmailJob = {
  event_id: string;
  token_id: string;
  recipient: string;
  kind: Topic;
  task_count: number;
};
export type EmailAdapter = { send: (job: EmailJob) => Promise<Delivery> };

export function studyEmailAdapter(
  env: NodeJS.ProcessEnv = process.env,
  transport: typeof fetch = fetch,
): EmailAdapter | null {
  if (
    env.NODE_ENV !== 'production' ||
    (env.APP_ENV !== undefined && env.APP_ENV !== 'production') ||
    env.STUDY_EMAIL_ENV !== 'production' ||
    env.STUDY_EMAIL_PROVIDER !== 'resend' ||
    !env.REMINDER_RESEND_API_KEY ||
    !env.STUDY_EMAIL_FROM
  )
    return null;
  try {
    const backend = new URL(
      env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    );
    if (
      backend.protocol !== 'https:' ||
      backend.hostname === 'localhost' ||
      backend.hostname.endsWith('.localhost') ||
      backend.hostname === '127.0.0.1' ||
      backend.hostname === '[::1]'
    )
      return null;
  } catch {
    return null;
  }
  const key = env.REMINDER_RESEND_API_KEY;
  const from = env.STUDY_EMAIL_FROM;
  return {
    async send(job) {
      const subject =
        job.kind === 'overdue_tasks'
          ? 'TOEIC Flow · Nhiệm vụ quá hạn'
          : 'TOEIC Flow · Nhắc học hôm nay';
      const text =
        job.kind === 'overdue_tasks'
          ? `Bạn còn ${job.task_count} nhiệm vụ quá hạn. Mở Kế hoạch học trong TOEIC Flow để xem lại.`
          : `Bạn có ${job.task_count} nhiệm vụ trong kế hoạch hôm nay. Mở TOEIC Flow để tiếp tục học.`;
      try {
        const response = await transport('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + key,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'toeic-study-' + job.event_id,
          },
          body: JSON.stringify({ from, to: [job.recipient], subject, text }),
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const acknowledgement = await response.json().catch(() => null);
          return {
            delivered:
              typeof acknowledgement?.id === 'string' && !!acknowledgement.id,
            retryable:
              typeof acknowledgement?.id !== 'string' || !acknowledgement.id,
          };
        }
        return {
          delivered: false,
          retryable:
            [408, 425, 429].includes(response.status) ||
            response.status >= 500 ||
            (response.status === 409 &&
              (await response.json().catch(() => null))?.name ===
                'concurrent_idempotent_requests'),
        };
      } catch {
        return { delivered: false, retryable: true };
      }
    },
  };
}
