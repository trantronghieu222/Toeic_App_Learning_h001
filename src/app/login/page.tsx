import { AuthForm } from '@/features/auth/forms';
export const metadata = { title: 'Đăng nhập' };

export default async function Page() {
  return <AuthForm mode="login" />;
}
