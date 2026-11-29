import 'server-only';
import { readBoundedJson, trustedMutation } from '@/features/security/request';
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
  if (!trustedMutation(request))
    return reply({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply({ error: 'Cần JSON.' }, 415);
  const result = await readBoundedJson(request);
  if (result.status === 200) return result.body;
  return reply(
    {
      error:
        result.status === 413
          ? 'Yêu cầu JSON quá lớn.'
          : 'Dữ liệu JSON không hợp lệ.',
    },
    result.status,
  );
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
  if (code === 'PT429')
    return reply(
      { error: 'Thao tác quá thường xuyên. Hãy đợi rồi thử lại.' },
      429,
    );
  if (code === 'P0002') return reply({ error: notFound }, 404);
  if (code === '42501')
    return reply({ error: 'Bạn không có quyền thực hiện thao tác.' }, 403);
  if (code === '22023')
    return reply({ error: 'Lựa chọn hoặc bộ lọc không hợp lệ.' }, 400);
  if (code === '23505')
    return reply({ error: 'Mã yêu cầu đã được dùng với bộ lọc khác.' }, 409);
  return reply({ error: 'Không thể xử lý yêu cầu. Hãy thử lại.' }, 502);
}
