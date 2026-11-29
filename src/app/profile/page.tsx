import Link from 'next/link';
import { Button } from '@/shared/ui';
import { requirePage } from '@/features/auth/server';
import { logout } from '@/features/auth/actions';
import { LearnerPage, Panel } from '@/features/learner/view';
import { ProfileForm } from '@/features/auth/forms';
export const metadata = { title: 'Hồ sơ học viên' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string }>;
}) {
  const { account } = await requirePage();
  return (
    <LearnerPage
      title="Hồ sơ học viên"
      description="Cập nhật thông tin cá nhân và mục tiêu TOEIC."
      refresh={false}
    >
      <Panel title="Thông tin và mục tiêu">
        {(await searchParams).updated === 'password' && (
          <p role="status">Đã cập nhật mật khẩu.</p>
        )}
        <ProfileForm account={account} />
        <p>
          <Link href="/dashboard">Về không gian học</Link>
        </p>
        {account.roles.includes('admin') && (
          <p>
            <Link href="/admin">Mở khu vực quản trị</Link>
          </p>
        )}
        <form action={logout}>
          <Button type="submit">Đăng xuất</Button>{' '}
          <Button type="submit" name="scope" value="global">
            Đăng xuất mọi thiết bị
          </Button>
        </form>
      </Panel>
    </LearnerPage>
  );
}
