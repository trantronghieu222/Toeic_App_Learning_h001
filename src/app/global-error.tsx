'use client';

import { ErrorState } from '@/shared/ui';
import './globals.css';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="vi">
      <body>
        <main className="content">
          <h1>Lỗi hệ thống</h1>
          <ErrorState retry={reset} />
        </main>
      </body>
    </html>
  );
}
