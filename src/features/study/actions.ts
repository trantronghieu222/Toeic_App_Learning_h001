'use server';

import { revalidatePath } from 'next/cache';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';

export async function saveStudySettings(_: string, form: FormData) {
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const zone = String(form.get('zone') ?? '').trim();
  const score = Number(form.get('score'));
  const minutes = Number(form.get('minutes'));
  const days = form.getAll('days').map(Number);
  if (
    !zone ||
    zone.length > 100 ||
    !Number.isInteger(score) ||
    !Number.isInteger(minutes) ||
    !days.length ||
    days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
  )
    return 'Kiểm tra mục tiêu, ngày học và múi giờ.';
  const result = await session.client.rpc('save_study_settings', {
    score,
    exam: String(form.get('exam') ?? '') || null,
    minutes,
    days,
    reminder: String(form.get('reminder') ?? ''),
    zone,
  });
  if (result.error)
    return 'Không lưu được. Hãy kiểm tra điểm mục tiêu, ngày thi, giờ nhắc và múi giờ.';
  revalidatePath('/study-plan');
  revalidatePath('/dashboard');
  revalidatePath('/profile');
  revalidatePath('/notifications');
  return 'Đã lưu mục tiêu và lịch học.';
}

export async function updateStudyTask(
  id: string,
  revision: number,
  _: string,
  form: FormData,
) {
  if (!uuid.test(id) || !Number.isSafeInteger(revision) || revision < 1)
    return 'Nhiệm vụ không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const operation = String(form.get('operation') ?? '');
  if (!['done', 'skip', 'reschedule'].includes(operation))
    return 'Chọn thao tác.';
  const result = await session.client.rpc('change_study_task', {
    target: id,
    known_revision: revision,
    operation,
    new_day: String(form.get('day') ?? '') || null,
  });
  if (result.error?.code === '23505')
    return 'Nhiệm vụ đã thay đổi. Hãy làm mới trang.';
  if (result.error)
    return 'Không cập nhật được nhiệm vụ. Kiểm tra ngày và trạng thái hiện tại.';
  revalidatePath('/study-plan');
  revalidatePath('/dashboard');
  return 'Đã cập nhật nhiệm vụ.';
}

export async function saveNotificationSettings(
  channel: string,
  _: string,
  form: FormData,
) {
  if (!['in_app', 'email'].includes(channel)) return 'Kênh không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const result = await session.client.rpc('set_study_notifications', {
    channel_name: channel,
    enabled_flag: form.has('enabled'),
    reminders: form.has('reminders'),
    overdue: form.has('overdue'),
  });
  if (result.error) return 'Không lưu được tùy chọn thông báo.';
  revalidatePath('/notifications');
  return 'Đã lưu tùy chọn thông báo.';
}

export async function markStudyNoticeRead(_: string, form: FormData) {
  const id = String(form.get('noticeId') ?? '');
  if (!uuid.test(id)) return 'Thông báo không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const result = await session.client.rpc('read_study_notification', {
    target: id,
  });
  if (result.error) return 'Không cập nhật được thông báo.';
  revalidatePath('/notifications');
  return 'Đã cập nhật.';
}
