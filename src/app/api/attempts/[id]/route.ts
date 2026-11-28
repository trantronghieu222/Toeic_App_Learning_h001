import { access } from '@/features/auth/server';
export async function GET(
  _: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await access();
  if (session.status !== 200)
    return Response.json(
      { error: 'Yêu cầu phiên học viên hợp lệ.' },
      { status: session.status },
    );
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    return Response.json(
      { error: 'Mã lượt thi không hợp lệ.' },
      { status: 400 },
    );
  const { data, error } = await session.client
    .from('my_attempts')
    .select('*')
    .eq('profile_id', session.account.id)
    .eq('id', id)
    .maybeSingle();
  if (error)
    return Response.json({ error: 'Chưa tải được lượt thi.' }, { status: 500 });
  if (!data)
    return Response.json(
      { error: 'Không tìm thấy lượt thi.' },
      { status: 404 },
    );
  return Response.json(data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
