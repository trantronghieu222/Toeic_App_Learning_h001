'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { safeReadingLink } from '@/features/reading/safe-link';

export async function saveExamDraft(
  target: string | null,
  previous: string | null,
  _: string,
  form: FormData,
) {
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const kind = String(form.get('kind') ?? '');
  if (
    !['test', 'score_table'].includes(kind) ||
    (target && !uuid.test(target)) ||
    (previous && !uuid.test(previous))
  )
    return 'Dữ liệu biên tập không hợp lệ.';
  let config;
  try {
    config = JSON.parse(String(form.get('config') ?? ''));
  } catch {
    return 'Cấu hình phải là JSON hợp lệ.';
  }
  if (!config || typeof config !== 'object' || Array.isArray(config))
    return 'Cấu hình phải là đối tượng JSON.';
  if (kind === 'score_table' && config.url) {
    if (typeof config.url !== 'string' || !safeReadingLink(config.url))
      return 'URL nguồn phải là HTTP(S) hợp lệ.';
    config.url = safeReadingLink(config.url);
  }
  const result = await session.client.rpc('save_exam_draft', {
    target,
    previous,
    kind_name: kind,
    title_text: String(form.get('title') ?? ''),
    slug_text: String(form.get('slug') ?? ''),
    config,
  });
  if (result.error || typeof result.data !== 'string')
    return 'Không lưu được. Kiểm tra quyền, mã đề, cấu trúc hoặc phiên bản nội dung.';
  revalidatePath('/exams/editorial');
  redirect('/exams/editorial?draft=' + result.data);
}

export async function changeExamDraft(id: string, _: string, form: FormData) {
  if (!uuid.test(id)) return 'Mã phiên bản không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const operation = String(form.get('operation') ?? '');
  if (!['submit', 'publish', 'reject'].includes(operation))
    return 'Thao tác không hợp lệ.';
  const result = await session.client.rpc('exam_transition', {
    target: id,
    operation,
    note: String(form.get('note') ?? ''),
  });
  if (result.error)
    return 'Không chuyển trạng thái được. Kiểm tra cấu trúc đề, metadata bảng quy đổi và quyền duyệt.';
  revalidatePath('/exams/editorial');
  revalidatePath('/exams');
  return 'Đã cập nhật trạng thái.';
}

export async function hideAttempt(_: string, form: FormData) {
  const target = String(form.get('target') ?? '');
  if (!uuid.test(target)) return 'Mã lượt thi không hợp lệ.';
  const session = await access('admin');
  if (session.status !== 200) return 'Cần quyền quản trị.';
  const result = await session.client.rpc('hide_exam_attempt', {
    target,
    reason: String(form.get('reason') ?? ''),
  });
  if (result.error) return 'Không ẩn được lượt thi.';
  revalidatePath('/exams');
  revalidatePath('/results');
  return 'Đã ẩn lượt thi.';
}
