'use server';

import { revalidatePath } from 'next/cache';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { safeReadingLink } from '@/features/reading/safe-link';

type QuestionDraft = Record<string, string> & {
  option1: string;
  option2: string;
  option3: string;
  option4: string;
};

export async function writeQuestion(
  target: string | null,
  previous: string | null,
  fields: QuestionDraft,
) {
  if (
    (target && !uuid.test(target)) ||
    (previous && !uuid.test(previous)) ||
    !fields
  )
    return { error: 'Bản nháp không hợp lệ.' };
  const session = await access();
  if (session.status !== 200)
    return { error: 'Cần đăng nhập với quyền biên tập.' };
  const field = (key: string) =>
    typeof fields[key] === 'string' ? fields[key].trim() : '';
  const url = safeReadingLink(field('url'));
  if (field('url') && !url)
    return { error: 'URL nguồn phải là HTTP(S) hợp lệ.' };
  const choices = [
    field('option1'),
    field('option2'),
    field('option3'),
    field('option4'),
  ].slice(0, field('part') === '2' ? 3 : 4);
  const words = field('words')
    .split(/[\s,]+/u)
    .filter(Boolean);
  if (words.some((word) => !uuid.test(word)))
    return { error: 'UUID từ vựng không hợp lệ.' };
  const result = await session.client.rpc('save_question_draft', {
    target,
    payload: {
      previous,
      slug: field('slug'),
      title: field('title'),
      stem: field('stem'),
      explanation: field('explanation'),
      part: field('part'),
      difficulty: field('difficulty'),
      topic: field('topic'),
      skill: field('skill'),
      question_type: field('question_type') || null,
      tags: field('tags')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      choices,
      correct: field('correct'),
      publisher: field('publisher'),
      source: field('source') || null,
      url,
      license: field('license'),
      attribution: field('attribution'),
      expires: field('expires') ? field('expires') + 'T00:00:00Z' : null,
      stimulus: field('stimulus') || null,
      transcript: field('transcript') || null,
      audio: field('audio') || null,
      image: field('image') || null,
      image_alt: field('image_alt') || null,
      passage: field('passage') || null,
      words,
    },
  });
  if (result.error || typeof result.data !== 'string')
    return {
      error: 'Không lưu được. Kiểm tra dữ liệu, mã nguồn và UUID tài nguyên.',
    };
  revalidatePath('/practice/editorial');
  revalidatePath('/practice/editorial/' + result.data);
  return { id: result.data };
}

export async function changeQuestionState(
  id: string,
  _: string,
  form: FormData,
) {
  if (!uuid.test(id)) return 'Mã phiên bản không hợp lệ.';
  const operation = String(form.get('operation') ?? '');
  if (!['submit', 'publish', 'reject'].includes(operation))
    return 'Thao tác không hợp lệ.';
  const session = await access();
  if (session.status !== 200) return 'Cần đăng nhập.';
  const result = await session.client.rpc('question_transition', {
    target: id,
    operation,
    note: String(form.get('note') ?? ''),
  });
  if (result.error)
    return result.error.code === '23514'
      ? 'Câu hỏi chưa đủ điều kiện xuất bản.'
      : 'Không chuyển trạng thái được.';
  revalidatePath('/practice');
  revalidatePath('/practice/editorial');
  revalidatePath('/practice/editorial/' + id);
  return 'Đã cập nhật trạng thái.';
}
