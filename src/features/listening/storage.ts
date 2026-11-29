import 'server-only';
import { observeDatabase } from '@/features/ops/telemetry';
import { createClient } from '@supabase/supabase-js';
import { settings } from '@/features/auth/config';
import { signedAudioSeconds } from './constants';

export type StoredAsset = { bucket: string; object_key: string };

export function listeningStorage() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(settings().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function signListeningAsset(asset: StoredAsset) {
  const client = listeningStorage();
  if (!client) return { status: 503 as const, url: null };
  const signed = await observeDatabase('media_sign', () =>
    client.storage
      .from(asset.bucket)
      .createSignedUrl(asset.object_key, signedAudioSeconds),
  );
  if (signed.error || !signed.data?.signedUrl)
    return { status: 502 as const, url: null };
  return { status: 307 as const, url: signed.data.signedUrl };
}
