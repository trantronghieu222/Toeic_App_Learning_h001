import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { redirect } from 'next/navigation';
import { settings } from './config';

export async function serverClient() {
  const jar = await cookies();
  const { url, key } = settings();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(items) {
        // Proxy persists refresh cookies for read-only Server Components.
        try {
          for (const { name, value, options } of items)
            jar.set(name, value, options);
        } catch {}
      },
    },
  });
}
export type Account = {
  id: string;
  display_name: string;
  roles: string[];
  target_score: number | null;
  exam_date: string | null;
  daily_minutes: number | null;
  timezone: string;
  locale: string;
  self_assessment: string | null;
};
export async function access(required?: string) {
  const client = await serverClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { status: 401 as const };
  const { data, error } = await client.rpc('my_account');
  if (error) throw new Error('Không thể tải hồ sơ.');
  const account = data as Account | null;
  if (
    !account ||
    !user.email_confirmed_at ||
    (required && !account.roles.includes(required))
  )
    return { status: 403 as const };
  return { status: 200 as const, account, client };
}
export async function requirePage(role?: string) {
  const result = await access(role);
  if (result.status === 401) redirect('/login');
  if (result.status === 403) redirect('/denied');
  return result;
}
