import Link from 'next/link';
import { Card, Button } from '@/shared/ui';
import { requirePage } from '@/features/auth/server';
import { logout } from '@/features/auth/actions';
import { ProfileForm } from '@/features/auth/forms';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string }>;
}) {
  const { account } = await requirePage();
  return (
    <Card>
      <h1>Hồ sơ học viên</h1>
      {(await searchParams).updated === 'password' && (
        <p role="status">Đã cập nhật mật khẩu.</p>
      )}
      <ProfileForm account={account} />
      <p>
        <Link href="/dashboard">Về không gian học</Link>
      </p>
      <form action={logout}>
        <Button type="submit">Đăng xuất</Button>{' '}
        <Button type="submit" name="scope" value="global">
          Đăng xuất mọi thiết bị
        </Button>
      </form>
    </Card>
  );
}
