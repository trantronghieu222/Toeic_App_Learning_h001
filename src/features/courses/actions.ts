'use server';

import { revalidatePath } from 'next/cache';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import type { DraftModule } from './types';

type ActivityChange = {
  version: string;
  lesson?: string;
  activity?: string;
  choice?: string;
};

export async function courseActivity({
  version,
  lesson,
  activity,
  choice,
}: ActivityChange): Promise<{
  error?: string;
  correct?: boolean;
}> {
  if (
    ![version, lesson, activity, choice].every(
      (id) => id === undefined || (typeof id === 'string' && uuid.test(id)),
    ) ||
    !version
  )
    return { error: 'Mã khóa hoặc bài học không hợp lệ.' };
  const session = await access();
  if (session.status !== 200) return { error: 'Cần đăng nhập để tiếp tục.' };
  const result = lesson
    ? await session.client.rpc('record_course_lesson', {
        target: version,
        lesson,
        activity: activity ?? null,
        choice: choice ?? null,
      })
    : await session.client.rpc('enroll_course', { target: version });
  if (result.error) {
    if (result.error.code === '23514')
      return { error: 'Hãy hoàn tất bài đọc hoặc lưu từ vào sổ trước.' };
    if (result.error.code === 'P0002')
      return { error: 'Khóa hoặc hoạt động hiện không khả dụng.' };
    return { error: 'Không lưu được. Kiểm tra quyền truy cập rồi thử lại.' };
  }
  revalidatePath('/courses');
  revalidatePath('/courses/' + version);
  if (lesson) revalidatePath(`/courses/${version}/lessons/${lesson}`);
  return { correct: (result.data as { correct?: boolean } | null)?.correct };
}

type DraftInput = {
  title: string;
  summary: string;
  level: string;
  goal: string;
  minutes: string;
  slug: string;
  modules: DraftModule[];
};

export async function saveCourseDraft(
  target: string | null,
  previous: string | null,
  input: DraftInput,
) {
  if (
    (target && !uuid.test(target)) ||
    (previous && !uuid.test(previous)) ||
    !Array.isArray(input?.modules)
  )
    return { error: 'Bản nháp không hợp lệ.' };
  const session = await access();
  if (session.status !== 200)
    return { error: 'Cần đăng nhập với quyền biên tập.' };
  const { data, error } = await session.client.rpc('save_course_draft', {
    target,
    payload: {
      ...input,
      previous,
      goal: input.goal || null,
      minutes: input.minutes || null,
    },
  });
  if (error || typeof data !== 'string')
    return {
      error:
        'Không lưu được. Kiểm tra mã khóa, cấu trúc và UUID nội dung hoặc tệp.',
    };
  revalidatePath('/courses/editorial');
  if (target === data) revalidatePath('/courses/editorial/' + data);
  return { id: data };
}

export async function transitionCourse(
  id: string,
  root: string,
  _: string,
  form: FormData,
) {
  if (!uuid.test(id) || !uuid.test(root)) return 'Mã khóa không hợp lệ.';
  const operation = String(form.get('operation') ?? '');
  const note = String(form.get('note') ?? '');
  if (!['submit', 'approve_publish', 'reject', 'archive'].includes(operation))
    return 'Thao tác không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  // Resolve the root from the authorized course queue before using the generic archive RPC.
  if (operation === 'archive') {
    if (form.get('confirm') !== 'yes')
      return 'Vui lòng xác nhận lưu trữ khóa học.';
    const queue = await session.client.rpc('course_editorial', { target: id });
    const entries = (
      queue.data as { entries?: { id: string; root: string }[] } | null
    )?.entries;
    if (
      queue.error ||
      !entries?.some((entry) => entry.id === id && entry.root === root)
    )
      return 'Không tìm thấy khóa để lưu trữ.';
  }
  const { error } =
    operation === 'archive'
      ? await session.client.rpc('archive_content', {
          target: root,
          reason: note,
        })
      : await session.client.rpc('course_transition', {
          target: id,
          operation,
          note,
        });
  if (error)
    return 'Không chuyển trạng thái được. Kiểm tra quyền và các yêu cầu xuất bản.';
  revalidatePath('/courses');
  revalidatePath('/courses/editorial');
  revalidatePath('/courses/editorial/' + id);
  return 'Đã cập nhật trạng thái.';
}
