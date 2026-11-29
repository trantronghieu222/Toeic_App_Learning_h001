import { AuthForm } from '@/features/auth/forms';
export const metadata = { title: 'Gửi lại email xác nhận' };

export default async function Page() {
  return <AuthForm mode="resend" />;
}
