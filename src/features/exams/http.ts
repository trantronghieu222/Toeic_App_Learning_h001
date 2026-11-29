import 'server-only';

import { uuid } from '@/features/learner/data';
import { practiceAccess, reply, rpcError } from '@/features/practice/http';

export async function examAccess(id: string) {
  if (!uuid.test(id)) return reply({ error: 'Không tìm thấy lượt thi.' }, 404);
  return practiceAccess();
}

export function examError(code: string) {
  if (code === 'PT429') return rpcError(code);
  if (code === 'P0002')
    return reply({ error: 'Lượt thi hoặc đề không còn khả dụng.' }, 404);
  if (code === '42501') return reply({ error: 'Bạn không có quyền.' }, 403);
  if (code === '22023')
    return reply({ error: 'Dữ liệu lượt thi không hợp lệ.' }, 400);
  if (code === '23505')
    return reply({ error: 'Mã bắt đầu đã dùng cho đề khác.' }, 409);
  if (code === '23514')
    return reply({ error: 'Đề thi chưa đủ điều kiện để bắt đầu.' }, 409);
  return reply({ error: 'Không kết nối được dịch vụ thi. Hãy thử lại.' }, 502);
}
