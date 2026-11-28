import { AuthForm } from '@/features/auth/forms';
import { requirePage } from '@/features/auth/server';
export default async function Page() {
  await requirePage();
  return <AuthForm mode="reset" />;
}
