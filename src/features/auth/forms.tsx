'use client';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { Button, Input, Card } from '@/shared/ui';
import { authenticate, saveProfile } from './actions';
import type { Account } from './server';
const titles = {
  login: 'Đăng nhập',
  register: 'Đăng ký',
  forgot: 'Quên mật khẩu',
  reset: 'Đặt mật khẩu mới',
  resend: 'Gửi lại email xác minh',
};
export function AuthForm({ mode }: { mode: keyof typeof titles }) {
  const [message, submit, pending] = useActionState(
    authenticate.bind(null, mode),
    '',
  );
  return (
    <Card>
      <h1>{titles[mode]}</h1>
      <form action={submit}>
        {mode === 'register' && (
          <Input
            id="name"
            name="display_name"
            label="Tên hiển thị"
            maxLength={80}
            required
          />
        )}
        {mode !== 'reset' && (
          <Input
            id="email"
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
          />
        )}
        {mode !== 'forgot' && mode !== 'resend' && (
          <Input
            id="password"
            name="password"
            label="Mật khẩu"
            type="password"
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            minLength={mode === 'login' ? 1 : 8}
            required
          />
        )}
        <Button type="submit" disabled={pending}>
          {titles[mode]}
        </Button>
        <p role="status">{message}</p>
      </form>
      <nav aria-label="Tài khoản">
        {(Object.keys(titles) as (keyof typeof titles)[])
          .filter((k) => k !== mode && k !== 'reset')
          .map((k) => (
            <p key={k}>
              <Link href={'/' + k}>{titles[k]}</Link>
            </p>
          ))}
      </nav>
    </Card>
  );
}
export function ProfileForm({ account: a }: { account: Account }) {
  const [message, submit, pending] = useActionState(saveProfile, '');
  const [fields, setFields] = useState({
    name: a.display_name,
    assessment: a.self_assessment ?? '',
    score: String(a.target_score ?? ''),
    exam: a.exam_date ?? '',
    minutes: String(a.daily_minutes ?? ''),
    zone: a.timezone,
    lang: a.locale,
  });
  function field(name: keyof typeof fields) {
    return {
      id: name,
      name,
      value: fields[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setFields((previous) => ({ ...previous, [name]: value }));
      },
    };
  }
  return (
    <form action={submit}>
      <Input {...field('name')} label="Tên hiển thị" required maxLength={80} />
      <Input
        {...field('assessment')}
        label="Trình độ tự đánh giá"
        maxLength={120}
      />
      <Input
        {...field('score')}
        label="Điểm mục tiêu"
        type="number"
        min={10}
        max={990}
        step={5}
      />
      <Input {...field('exam')} label="Ngày thi" type="date" />
      <Input
        {...field('minutes')}
        label="Số phút học mỗi ngày"
        type="number"
        min={5}
        max={300}
      />
      <Input {...field('zone')} label="Múi giờ" required />
      <Input {...field('lang')} label="Ngôn ngữ" maxLength={20} required />
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang lưu…' : 'Lưu hồ sơ'}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
