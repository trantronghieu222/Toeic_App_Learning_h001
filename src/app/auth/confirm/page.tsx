import Link from 'next/link';
import { Button, Card } from '@/shared/ui';
import { confirm } from '@/features/auth/actions';
export const metadata = {
  title: 'Xác nhận yêu cầu',
  referrer: 'no-referrer' as const,
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { type, token_hash } = await searchParams;
  return (
    <Card>
      <h1>Xác nhận yêu cầu</h1>
      {token_hash && (type === 'recovery' || type === 'signup') ? (
        <form action={confirm}>
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="token_hash" value={token_hash} />
          <Button type="submit">
            {type === 'recovery'
              ? 'Tiếp tục đặt lại mật khẩu'
              : 'Xác minh email'}
          </Button>
        </form>
      ) : (
        <>
          <p>Liên kết không hợp lệ hoặc đã hết hạn.</p>
          <Link href="/forgot">Yêu cầu đặt lại mật khẩu</Link>
          <p>
            <Link href="/resend">Gửi lại xác minh email</Link>
          </p>
        </>
      )}
    </Card>
  );
}
