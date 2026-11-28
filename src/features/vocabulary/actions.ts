'use server';

import { revalidatePath } from 'next/cache';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import type { Source } from './types';

type Mutation =
  | { kind: 'save'; id: string; source?: Source }
  | { kind: 'note'; id: string; note: string }
  | { kind: 'remove'; id: string }
  | {
      kind: 'rate';
      id: string;
      version: string;
      grade: number;
      request: string;
      session: string;
    };

export async function changeVocabulary(
  input: Mutation,
): Promise<{ error?: string }> {
  if (typeof input?.id !== 'string' || !uuid.test(input.id))
    return { error: 'Mã từ vựng không hợp lệ.' };
  const session = await access();
  if (session.status !== 200)
    return { error: 'Phiên đã hết hạn hoặc bạn không có quyền.' };
  const { client } = session;
  let result;
  switch (input.kind) {
    case 'save': {
      if (
        input.source &&
        (!['lesson', 'question', 'reading'].includes(input.source.type) ||
          !uuid.test(input.source.id))
      )
        return { error: 'Nguồn từ vựng không hợp lệ.' };
      result = await client.rpc('save_vocabulary', {
        target: input.id,
        source_type: input.source?.type,
        source_id: input.source?.id,
      });
      break;
    }
    case 'note':
    case 'remove': {
      if (
        input.kind === 'note' &&
        (typeof input.note !== 'string' || input.note.length > 1000)
      )
        return { error: 'Ghi chú tối đa 1.000 ký tự.' };
      result = await client.rpc('update_vocabulary_item', {
        target: input.id,
        new_note: input.kind === 'note' ? input.note : null,
        remove_item: input.kind === 'remove',
      });
      break;
    }
    case 'rate': {
      if (
        !Number.isInteger(input.grade) ||
        input.grade < 0 ||
        input.grade > 3 ||
        !uuid.test(input.version) ||
        !uuid.test(input.request) ||
        !uuid.test(input.session)
      )
        return { error: 'Đánh giá không hợp lệ.' };
      result = await client.rpc('rate_vocabulary', {
        target: input.id,
        word_version: input.version,
        grade: input.grade,
        request_id: input.request,
        session_id: input.session,
      });
      break;
    }
    default:
      return { error: 'Thao tác không hợp lệ.' };
  }
  if (result.error) {
    if (result.error.code === 'P0002')
      return { error: 'Từ hoặc nguồn không còn khả dụng.' };
    if (result.error.code === '23505')
      return {
        error: 'Thẻ đã được đánh giá hoặc chưa đến hạn. Hãy làm mới phiên ôn.',
      };
    return { error: 'Không thể lưu thay đổi. Vui lòng thử lại.' };
  }
  revalidatePath('/dashboard');
  revalidatePath('/vocabulary/notebook');
  revalidatePath('/vocabulary/review');
  return {};
}
