import { examAccess } from '@/features/exams/http';
import {
  signListeningAsset,
  type StoredAsset,
} from '@/features/listening/storage';
import { privateHeaders, validInteger } from '@/features/practice/http';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string; position: string }> },
) {
  const { id, position } = await params;
  const item = Number(position);
  if (!validInteger(item, 1, 32767))
    return new Response(null, { status: 404, headers: privateHeaders });
  const session = await examAccess(id);
  if (session instanceof Response) return session;
  const result = await session.client
    .rpc('exam_image', { target: id, item })
    .maybeSingle<StoredAsset>();
  if (result.error || !result.data)
    return new Response(null, {
      status: result.error ? 502 : 404,
      headers: privateHeaders,
    });
  const signed = await signListeningAsset(result.data);
  return new Response(null, {
    status: signed.status,
    headers: {
      ...privateHeaders,
      ...(signed.url ? { Location: signed.url } : {}),
    },
  });
}
