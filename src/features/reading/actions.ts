'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { safeReadingLink } from './safe-link';
import type { Answer } from './types';

type Change =
  | { kind: 'progress'; id: string; section: number; finish: boolean }
  | { kind: 'answer'; id: string; question: string; choice: string }
  | { kind: 'mark'; id: string; mark: string };

export async function readingAction(
  change: Change,
): Promise<{ error?: string; answer?: Answer }> {
  if (!change || !uuid.test(change.id))
    return { error: 'Mã bài đọc không hợp lệ.' };
  const session = await access();
  if (session.status !== 200) return { error: 'Cần đăng nhập để lưu.' };
  const { client } = session;
  let result;
  switch (change.kind) {
    case 'progress':
      if (
        !Number.isInteger(change.section) ||
        change.section < 1 ||
        change.section > 32767
      )
        return { error: 'Đoạn đọc không hợp lệ.' };
      result = await client.rpc('record_reading', {
        target: change.id,
        section: change.section,
        finish: change.finish === true,
      });
      break;
    case 'answer':
      if (!uuid.test(change.question) || !uuid.test(change.choice))
        return { error: 'Đáp án không hợp lệ.' };
      result = await client.rpc('answer_reading', {
        target: change.id,
        question: change.question,
        choice: change.choice,
      });
      break;
    case 'mark':
      if (!uuid.test(change.mark))
        return { error: 'Từ đánh dấu không hợp lệ.' };
      result = await client.rpc('save_reading_mark', {
        target: change.id,
        mark: change.mark,
      });
      break;
    default:
      return { error: 'Thao tác không hợp lệ.' };
  }
  if (result.error)
    return { error: 'Không lưu được. Kiểm tra quyền truy cập hoặc thử lại.' };
  revalidatePath('/reading');
  if (change.kind === 'mark') {
    revalidatePath('/dashboard');
    revalidatePath('/vocabulary/notebook');
    revalidatePath('/vocabulary/review');
  }
  return change.kind === 'answer' ? { answer: result.data as Answer } : {};
}

type DraftState = { message?: string; values?: Record<string, string> };

export async function saveReadingDraft(
  target: string | null,
  _: DraftState,
  form: FormData,
): Promise<DraftState> {
  if (target && !uuid.test(target))
    return { message: 'Mã bản nháp không hợp lệ.' };
  const get = (key: string) => String(form.get(key) ?? '').trim();
  const fields = [
    'kind',
    'title',
    'slug',
    'previous',
    'level',
    'topic',
    'minutes',
    'publisher',
    'author',
    'url',
    'posted',
    'updated',
    'usage',
    'rights',
    'attribution',
    'expires',
    'sections',
    'marks',
    'questions',
  ];
  const values = Object.fromEntries(fields.map((key) => [key, get(key)]));
  const fail = (message: string) => ({ message, values });
  const session = await access();
  if (session.status !== 200) return fail('Cần đăng nhập với quyền biên tập.');
  const url = get('url');
  if (url && !safeReadingLink(url))
    return fail('URL nguồn phải là liên kết HTTP(S) hợp lệ.');
  let marks, questions;
  try {
    marks = JSON.parse(get('marks') || '[]');
    questions = JSON.parse(get('questions') || '[]');
  } catch {
    return fail('Dữ liệu đánh dấu từ hoặc câu hỏi phải là JSON hợp lệ.');
  }
  const result = await session.client.rpc('reading_edit', {
    target,
    payload: {
      ...values,
      url: safeReadingLink(url),
      previous: get('previous') || null,
      posted: get('posted') || null,
      updated: get('updated') || null,
      expires: get('expires') ? get('expires') + 'T00:00:00Z' : null,
      sections: get('sections')
        .split(/\r?\n\s*\r?\n/u)
        .map((text) => text.trim())
        .filter(Boolean),
      marks,
      questions,
    },
  });
  if (result.error || typeof result.data !== 'string')
    return fail(
      'Không lưu được bản nháp. Kiểm tra quyền, mã bài, giấy phép và liên kết từ/câu hỏi.',
    );
  revalidatePath('/reading/editorial');
  redirect('/reading/editorial/' + result.data);
}

export async function transitionReading(
  target: string,
  _: string,
  form: FormData,
) {
  if (!uuid.test(target)) return 'Mã bản đọc không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const operation = String(form.get('operation') ?? '');
  if (!['submit', 'approve', 'reject', 'publish'].includes(operation))
    return 'Thao tác không hợp lệ.';
  const result = await session.client.rpc('reading_transition', {
    target,
    operation,
    note: String(form.get('note') ?? ''),
  });
  if (result.error)
    return 'Không chuyển trạng thái được. Kiểm tra quyền và trạng thái hiện tại.';
  revalidatePath('/reading/editorial');
  revalidatePath('/reading/editorial/' + target);
  revalidatePath('/reading');
  revalidatePath('/dashboard');
  return 'Đã cập nhật trạng thái.';
}
