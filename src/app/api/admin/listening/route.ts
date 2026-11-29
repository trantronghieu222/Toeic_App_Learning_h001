import { randomUUID } from 'node:crypto';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { audioBucket, maxAudioBytes } from '@/features/listening/constants';
import { listeningStorage } from '@/features/listening/storage';
import {
  AudioUploadError,
  boundedAudioForm,
  inspectAudio,
} from '@/features/listening/upload-bytes';
import { trustedMutation } from '@/features/security/request';
import { reply } from '@/features/practice/http';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const session = await access('admin');
  if (session.status !== 200)
    return reply(
      { error: 'Chỉ quản trị viên có quyền tải audio.' },
      session.status,
    );
  if (!trustedMutation(request, true))
    return reply({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  const supabase = listeningStorage();
  if (!supabase) return reply({ error: 'Storage chưa được cấu hình.' }, 503);
  try {
    const form = await boundedAudioForm(request);
    const file = form.get('audio');
    if (form.getAll('audio').length !== 1 || !(file instanceof File))
      return reply({ error: 'Chọn một tệp audio.' }, 400);
    if (!file.size || file.size > maxAudioBytes)
      return reply({ error: 'Tệp audio tối đa 20 MiB.' }, 413);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const previous = field('previous') || null;
    const publisher = field('publisher'),
      rights = field('rights'),
      credit = field('credit');
    if (
      (previous && !uuid.test(previous)) ||
      !publisher ||
      publisher.length > 180 ||
      !rights ||
      rights.length > 180 ||
      !credit ||
      credit.length > 500
    )
      return reply(
        { error: 'Nhập nguồn, quyền sử dụng và ghi công hợp lệ.' },
        400,
      );
    const bytes = new Uint8Array(await file.arrayBuffer());
    const meta = await inspectAudio(bytes);
    const target = randomUUID();
    const path = `tracks/${target}.${meta.mime === 'audio/mpeg' ? 'mp3' : 'wav'}`;
    const bucket = supabase.storage.from(audioBucket);
    const uploaded = await bucket.upload(path, bytes, {
      contentType: meta.mime,
      upsert: false,
      cacheControl: '0',
    });
    if (uploaded.error) {
      console.warn('[listening-storage]', { code: 'upload_failed' });
      return reply({ error: 'Không tải được tệp lên Storage.' }, 502);
    }
    const registered = await supabase.rpc('register_listening_audio', {
      actor: session.account.id,
      target,
      previous,
      mime: meta.mime,
      bytes: bytes.byteLength,
      digest: meta.digest,
      duration: meta.duration,
      publisher,
      rights,
      credit,
    });
    if (registered.error) {
      // A transport error is ambiguous. Keep the immutable object if the write may have committed.
      if (/^(22|23|42)|^P0002$/u.test(registered.error.code)) {
        const removed = await bucket.remove([path]);
        if (removed.error)
          console.warn('[listening-storage]', { code: 'cleanup_failed' });
      }
      console.warn('[listening-storage]', { code: 'metadata_failed' });
      return reply(
        {
          error:
            'Không xác nhận được phiên bản audio. Kiểm tra danh sách trước khi thử lại.',
        },
        registered.error.code === '23505' ? 409 : 502,
      );
    }
    return reply({ id: registered.data }, 201);
  } catch (error) {
    if (error instanceof AudioUploadError)
      return reply({ error: error.message }, error.status);
    console.warn('[listening-storage]', { code: 'upload_unexpected' });
    return reply({ error: 'Không xử lý được audio.' }, 502);
  }
}
