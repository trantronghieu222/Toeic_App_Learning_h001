import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { access } from '@/features/auth/server';
import { settings } from '@/features/auth/config';
export async function POST(request: Request) {
  const result = await access('admin');
  if (result.status !== 200)
    return Response.json(
      {
        error:
          result.status === 401
            ? 'Cần đăng nhập.'
            : 'Chỉ quản trị viên được đổi quyền.',
      },
      { status: result.status },
    );
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin)
    return Response.json(
      { error: 'Nguồn yêu cầu không hợp lệ.' },
      { status: 403 },
    );
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return Response.json(
      { error: 'Yêu cầu cần dữ liệu JSON.' },
      { status: 415 },
    );
  const body = await request.json().catch(() => null);
  if (
    !body ||
    typeof body.target !== 'string' ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.target) ||
    !['admin', 'editor', 'reviewer'].includes(body.role) ||
    typeof body.enabled !== 'boolean' ||
    typeof body.reason !== 'string' ||
    !body.reason.trim() ||
    body.reason.length > 500 ||
    body.target === result.account.id
  )
    return Response.json(
      { error: 'Thông tin đổi quyền không hợp lệ.' },
      { status: 400 },
    );
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Thiếu cấu hình quản trị phía máy chủ.');
  const db = createClient(settings().url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.rpc('manage_account_role', {
    actor: result.account.id,
    target: body.target,
    assigned: body.role,
    enabled: body.enabled,
    reason: body.reason.trim(),
  });
  if (error)
    return Response.json(
      { error: 'Không thể thay đổi quyền.' },
      {
        status:
          error.code === '42501'
            ? 403
            : error.code === '23503' || error.code === '22023'
              ? 400
              : 500,
      },
    );
  return new Response(null, { status: 204 });
}
