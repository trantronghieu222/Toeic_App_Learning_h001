import { AuthForm } from '@/features/auth/forms';
export const metadata = { title: 'Đăng ký' };

export default async function Page() {
  return <AuthForm mode="register" />;
}
