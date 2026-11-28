import { createHash } from 'node:crypto';
import { parseBuffer } from 'music-metadata';
import { maxAudioBytes, maxDurationMs } from './constants';

export class AudioUploadError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function inspectAudio(bytes: Uint8Array) {
  if (!bytes.byteLength || bytes.byteLength > maxAudioBytes)
    throw new AudioUploadError(413, 'Tệp audio tối đa 20 MiB.');
  const metadata = await parseBuffer(
    bytes,
    { size: bytes.byteLength },
    {
      duration: true,
      skipCovers: true,
    },
  ).catch(() => null);
  const format = metadata?.format;
  const mime =
    format?.container === 'MPEG' && /Layer 3$/u.test(format.codec ?? '')
      ? 'audio/mpeg'
      : format?.container === 'WAVE' && format.codec === 'PCM'
        ? 'audio/wav'
        : null;
  if (
    !mime ||
    !format?.sampleRate ||
    !format.numberOfChannels ||
    (mime === 'audio/wav' &&
      metadata?.quality.warnings.some((warning) =>
        /size exceeds|truncated/i.test(warning.message),
      ))
  )
    throw new AudioUploadError(415, 'Chỉ nhận tệp MP3 hoặc WAV PCM hợp lệ.');
  const duration = Math.round((format.duration ?? 0) * 1000);
  if (!Number.isFinite(duration) || duration < 1 || duration > maxDurationMs)
    throw new AudioUploadError(
      422,
      'Không xác định được thời lượng hợp lệ hoặc audio dài hơn 45 phút.',
    );
  return {
    mime,
    duration,
    digest: createHash('sha256').update(bytes).digest('hex'),
  };
}

export async function boundedAudioForm(request: Request) {
  const limit = maxAudioBytes + 65536;
  const declared = Number(request.headers.get('content-length'));
  if (declared > limit)
    throw new AudioUploadError(413, 'Tệp audio tối đa 20 MiB.');
  if (
    !request.body ||
    !request.headers.get('content-type')?.startsWith('multipart/form-data;')
  )
    throw new AudioUploadError(415, 'Yêu cầu cần multipart/form-data.');
  let size = 0;
  const stream = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > limit)
          throw new AudioUploadError(413, 'Tệp audio tối đa 20 MiB.');
        controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(stream, {
      headers: { 'content-type': request.headers.get('content-type')! },
    }).formData();
  } catch (error) {
    if (size > limit || error instanceof AudioUploadError)
      throw new AudioUploadError(413, 'Tệp audio tối đa 20 MiB.');
    throw new AudioUploadError(400, 'Dữ liệu tải lên không hợp lệ.');
  }
}
