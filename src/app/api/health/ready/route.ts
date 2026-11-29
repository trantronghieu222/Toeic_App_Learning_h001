import { createClient } from '@supabase/supabase-js';
import { settings } from '@/features/auth/config';
import { observeApi, observeDatabase } from '@/features/ops/telemetry';

export const dynamic = 'force-dynamic';

export const GET = observeApi('readiness', async () => {
  const headers = { 'Cache-Control': 'no-store' };
  let ready = false;
  try {
    const { url, key } = settings();
    const env = process.env.APP_ENV ?? 'local';
    if (!['local', 'staging', 'production'].includes(env))
      throw new Error('Invalid environment');
    if (env !== 'local') {
      const origin = new URL(process.env.APP_ORIGIN ?? '');
      const backend = new URL(url);
      if (
        origin.protocol !== 'https:' ||
        backend.protocol !== 'https:' ||
        !process.env.SUPABASE_SERVICE_ROLE_KEY
      )
        throw new Error('Incomplete release configuration');
    }
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await observeDatabase('readiness', () =>
      client.rpc('mvp_readiness').abortSignal(AbortSignal.timeout(2500)),
    );
    ready = !error && data === 'mvp-17';
  } catch {
    // Public response deliberately contains only probe state.
  }
  return Response.json(
    { status: ready ? 'ok' : 'unavailable' },
    { status: ready ? 200 : 503, headers },
  );
});
