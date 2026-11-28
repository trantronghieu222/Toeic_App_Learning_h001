import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Navigation } from '@/shared/navigation';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'TOEIC Flow', template: '%s | TOEIC Flow' },
  description: 'Không gian tự học TOEIC Listening & Reading.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <a className="skip" href="#main">
          Đến nội dung chính
        </a>
        <div className="shell">
          <aside className="sidebar">
            <Link className="brand" href="/">
              TOEIC FLOW
            </Link>
            <Navigation label="Không gian học" />
          </aside>
          <div>
            <header className="topbar">
              <Link className="brand" href="/">
                TOEIC FLOW
              </Link>
              <div className="mobile-nav">
                <Navigation label="Điều hướng di động" />
              </div>
            </header>
            <main className="content" id="main" tabIndex={-1}>
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  );
}
