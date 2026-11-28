import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  signListeningAsset,
  type StoredAsset,
} from '@/features/listening/storage';
import { privateHeaders } from '@/features/practice/http';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!uuid.test(id))
    return new Response(null, { status: 404, headers: privateHeaders });
  const session = await access('admin');
  if (session.status !== 200)
    return new Response(null, {
      status: session.status,
      headers: privateHeaders,
    });
  const asset = await session.client
    .rpc('admin_listening_asset', { target: id })
    .maybeSingle<StoredAsset>();
  if (asset.error)
    return new Response(null, { status: 502, headers: privateHeaders });
  if (!asset.data)
    return new Response(null, { status: 404, headers: privateHeaders });
  const signed = await signListeningAsset(asset.data);
  return new Response(null, {
    status: signed.status,
    headers: {
      ...privateHeaders,
      ...(signed.url ? { Location: signed.url } : {}),
    },
  });
}
