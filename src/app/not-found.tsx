import Link from 'next/link';
import { Card } from '@/shared/ui';

export default function NotFound() {
  return (
    <Card>
      <h1>404 · Không tìm thấy trang</h1>
      <p>Đường dẫn có thể đã thay đổi.</p>
      <Link href="/">Về trang chủ</Link>
    </Card>
  );
}
