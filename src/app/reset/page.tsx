import { AuthForm } from '@/features/auth/forms';
import { requirePage } from '@/features/auth/server';
export const metadata = { title: 'Đặt lại mật khẩu' };

export default async function Page() {
  await requirePage();
  return <AuthForm mode="reset" />;
}
