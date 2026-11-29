import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import styles from './ui.module.css';

export function Button({
  type = 'button',
  className,
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={[styles.button, className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function Input({
  label,
  id,
  className,
  ...props
}: ComponentProps<'input'> & { label: string; id: string }) {
  return (
    <label className={styles.field} htmlFor={id}>
      {label}
      <input
        id={id}
        className={[styles.control, className].filter(Boolean).join(' ')}
        {...props}
      />
    </label>
  );
}

export function Select({
  label,
  id,
  className,
  ...props
}: ComponentProps<'select'> & { label: string; id: string }) {
  return (
    <label className={styles.field} htmlFor={id}>
      {label}
      <select
        id={id}
        className={[styles.control, className].filter(Boolean).join(' ')}
        {...props}
      />
    </label>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className={styles.badge}>{children}</span>;
}

export function Card({ children }: { children: ReactNode }) {
  return <div className={styles.card}>{children}</div>;
}

export function Progress({
  label,
  value,
  max = 100,
}: {
  label: string;
  value: number;
  max?: number;
}) {
  return (
    <progress
      className={styles.progress}
      aria-label={label}
      value={value}
      max={max}
    />
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card>
      <h2>{title}</h2>
      <p>{description}</p>
    </Card>
  );
}

export function LoadingState({ message = 'Đang tải…' }: { message?: string }) {
  return (
    <div role="status" aria-busy="true">
      <Card>
        {message}
        <div className={styles.skeleton} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </Card>
    </div>
  );
}

export function ErrorState({ retry }: { retry: () => void }) {
  return (
    <Card>
      <h2 role="alert">Không thể tải nội dung</h2>
      <p>Vui lòng thử lại.</p>
      <Button onClick={retry}>Thử lại</Button>
      <p>
        <Link href="/">Về trang chủ</Link>
      </p>
    </Card>
  );
}
