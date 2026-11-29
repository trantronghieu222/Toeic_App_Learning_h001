import { AuthForm } from '@/features/auth/forms';
export const metadata = { title: 'Quên mật khẩu' };

export default async function Page() {
  return <AuthForm mode="forgot" />;
}
