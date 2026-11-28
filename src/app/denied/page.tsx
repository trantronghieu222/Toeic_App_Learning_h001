import Link from 'next/link';
import { logout } from '@/features/auth/actions';
export default function Page() {
  return (
    <>
      <h1>Bạn chưa có quyền truy cập</h1>
      <Link href="/dashboard">Về không gian học</Link>
      <form action={logout}>
        <button>Đăng xuất</button>
      </form>
    </>
  );
}
