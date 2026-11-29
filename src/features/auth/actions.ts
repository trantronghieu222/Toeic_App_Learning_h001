'use server';
import { redirect } from 'next/navigation';
import { serverClient, access, requirePage } from './server';
export async function authenticate(
  mode: 'login' | 'register' | 'forgot' | 'reset' | 'resend',
  _: string,
  form: FormData,
) {
  const client = await serverClient();
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase();
  const password = String(form.get('password') ?? '');
  if (
    mode !== 'reset' &&
    (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  )
    return 'Vui lòng nhập email hợp lệ.';
  if (
    (mode === 'register' || mode === 'reset') &&
    (password.length < 8 || password.length > 256)
  )
    return 'Mật khẩu cần từ 8 đến 256 ký tự.';
  if (mode === 'login') {
    if (!password || password.length > 256) return 'Đăng nhập chưa thành công.';
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error)
      return 'Đăng nhập chưa thành công. Kiểm tra thông tin, xác minh email hoặc thử lại sau.';
    if ((await access()).status !== 200) {
      await client.auth.signOut({ scope: 'local' });
      return 'Tài khoản chưa thể truy cập.';
    }
    redirect('/dashboard');
  }
  if (mode === 'reset') {
    await requirePage();
    const { error } = await client.auth.updateUser({ password });
    if (error)
      return 'Chưa thể đổi mật khẩu. Hãy yêu cầu liên kết mới hoặc chọn mật khẩu khác.';
    redirect('/profile?updated=password');
  }
  if (mode === 'register') {
    const name = String(form.get('display_name') ?? '').trim();
    if (!name || name.length > 80) return 'Tên hiển thị cần từ 1 đến 80 ký tự.';
    await client.auth.signUp({
      email,
      password,
      options: { data: { display_name: name } },
    });
  } else if (mode === 'forgot') await client.auth.resetPasswordForEmail(email);
  else if (mode === 'resend')
    await client.auth.resend({ type: 'signup', email });
  return 'Nếu yêu cầu phù hợp, bạn sẽ nhận được email hướng dẫn. Hãy kiểm tra cả thư rác.';
}
export async function logout(form: FormData) {
  const client = await serverClient();
  const { error } = await client.auth.signOut({
    scope: form.get('scope') === 'global' ? 'global' : 'local',
  });
  if (error) throw new Error('Chưa đăng xuất được. Vui lòng thử lại.');
  redirect('/login');
}
export async function confirm(form: FormData) {
  const type = form.get('type'),
    token = form.get('token_hash');
  if (
    (type !== 'signup' && type !== 'recovery') ||
    typeof token !== 'string' ||
    token.length < 1 ||
    token.length > 512
  )
    redirect('/auth/confirm?expired=1');
  const client = await serverClient();
  const { error } = await client.auth.verifyOtp({ type, token_hash: token });
  if (error) redirect('/auth/confirm?expired=1');
  redirect(type === 'recovery' ? '/reset' : '/dashboard');
}
export async function saveProfile(_: string, form: FormData) {
  const { client } = await requirePage();
  const { error } = await client.rpc('save_my_profile', {
    name: form.get('name'),
    assessment: form.get('assessment') || null,
    score: form.get('score') || null,
    exam: form.get('exam') || null,
    minutes: form.get('minutes') || null,
    zone: form.get('zone'),
    lang: form.get('lang'),
  });
  if (error)
    return 'Chưa lưu được. Kiểm tra tên, điểm mục tiêu, ngày thi, thời lượng và múi giờ.';
  return 'Đã lưu hồ sơ.';
}
