import Link from 'next/link';
import { Target } from 'lucide-react';

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="TOEIC Flow · Về trang chủ">
      <span className="brand-mark">
        <Target size={22} aria-hidden="true" />
      </span>
      <span>
        <strong>TOEIC Flow</strong>
        <small>Không gian học</small>
      </span>
    </Link>
  );
}
