import { observeApi } from '@/features/ops/telemetry';
import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { settings } from '@/features/auth/config';
import { reply } from '@/features/practice/http';
import { studyEmailAdapter, type EmailJob } from '@/features/study/provider';

export const runtime = 'nodejs';

async function post(request: Request) {
  const secret = process.env.STUDY_SCHEDULER_SECRET;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || secret.length < 32 || !serviceRole)
    return reply({ error: 'Scheduler chưa cấu hình.' }, 503);
  const received = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from('Bearer ' + secret);
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return reply({ error: 'Không có quyền.' }, 401);
  const db = createClient(settings().url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const prepared = await db.rpc('prepare_study_notices');
  if (prepared.error)
    return reply({ error: 'Không chuẩn bị được thông báo.' }, 502);
  const adapter = studyEmailAdapter();
  if (!adapter)
    return reply({
      prepared: prepared.data,
      email: 'unconfigured',
      sent: 0,
      retryOrFailed: 0,
    });
  let sent = 0,
    retryOrFailed = 0;
  for (let i = 0; i < 5; i++) {
    const claim = await db.rpc('claim_study_email');
    if (claim.error)
      return reply({ error: 'Không đọc được hàng đợi email.' }, 502);
    if (!claim.data) break;
    const admitted = await db
      .rpc('begin_study_email', { token: claim.data })
      .maybeSingle<EmailJob>();
    if (admitted.error)
      return reply({ error: 'Không xác nhận được quyền gửi.' }, 502);
    if (!admitted.data) continue;
    const job = admitted.data;
    const outcome = await adapter.send(job);
    const update = await db.rpc('settle_study_email', {
      token: job.token_id,
      delivered: outcome.delivered,
      retryable: outcome.retryable,
    });
    if (update.error)
      return reply(
        { error: 'Không ghi nhận được trạng thái giao email.' },
        502,
      );
    if (outcome.delivered) sent++;
    else retryOrFailed++;
  }
  return reply({
    prepared: prepared.data,
    email: 'configured',
    sent,
    retryOrFailed,
  });
}

export const POST = observeApi('study_jobs', post);
