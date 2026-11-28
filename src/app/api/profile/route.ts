import { access } from '@/features/auth/server';
export async function GET(request: Request) {
  const result = await access();
  if (result.status !== 200)
    return Response.json(
      {
        error:
          result.status === 401 ? 'Cần đăng nhập.' : 'Không có quyền truy cập.',
      },
      { status: result.status },
    );
  const requested = new URL(request.url).searchParams.get('id');
  if (requested !== null && requested !== result.account.id)
    return Response.json(
      { error: 'Không có quyền xem hồ sơ này.' },
      { status: 403 },
    );
  return Response.json(result.account, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
