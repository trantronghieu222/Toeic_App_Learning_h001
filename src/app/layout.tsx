import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MobileNavigation, Navigation, SearchLink } from '@/shared/navigation';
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
            <Link
              className="brand"
              href="/"
              aria-label="TOEIC Flow · Về trang chủ"
            >
              TOEIC FLOW
            </Link>
            <Navigation label="Không gian học" />
          </aside>
          <div>
            <header className="topbar">
              <div className="topbar-links">
                <Link
                  className="brand"
                  href="/"
                  aria-label="TOEIC Flow · Về trang chủ"
                >
                  TOEIC FLOW
                </Link>
                <SearchLink />
              </div>
              <MobileNavigation />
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
