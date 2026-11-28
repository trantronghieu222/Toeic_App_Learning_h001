import 'server-only';
import { access } from '@/features/auth/server';

export const privateHeaders = { 'Cache-Control': 'private, no-store' };

export const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: privateHeaders });

export async function practiceAccess() {
  try {
    const session = await access();
    return session.status === 200
      ? session
      : reply({ error: 'Cần phiên học viên hợp lệ.' }, session.status);
  } catch {
    return reply({ error: 'Không kết nối được dịch vụ tài khoản.' }, 503);
  }
}

export async function jsonBody(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin)
    return reply({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply({ error: 'Cần JSON.' }, 415);
  const body = await request.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : reply({ error: 'Dữ liệu JSON không hợp lệ.' }, 400);
}

export function validInteger(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

export function rpcError(
  code: string,
  notFound = 'Không tìm thấy phiên hoặc câu hỏi khả dụng.',
) {
  if (code === 'P0002') return reply({ error: notFound }, 404);
  if (code === '42501')
    return reply({ error: 'Bạn không có quyền thực hiện thao tác.' }, 403);
  if (code === '22023')
    return reply({ error: 'Lựa chọn hoặc bộ lọc không hợp lệ.' }, 400);
  if (code === '23505')
    return reply({ error: 'Mã yêu cầu đã được dùng với bộ lọc khác.' }, 409);
  return reply({ error: 'Không thể xử lý yêu cầu. Hãy thử lại.' }, 502);
}
