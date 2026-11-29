import Link from 'next/link';
import { Card } from '@/shared/ui';

export const metadata = { title: 'Học TOEIC trực tuyến' };

export default function Home() {
  return (
    <Card>
      <h1>Học TOEIC theo nhịp của bạn</h1>
      <p>Học từ vựng, đọc tiếng Anh và luyện Listening &amp; Reading.</p>
      <Link href="/dashboard">Mở không gian học →</Link>
    </Card>
  );
}
