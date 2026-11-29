import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppFrame } from '@/shared/navigation';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/be-vietnam-pro/latin-800.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-800.css';
import './globals.css';
import './visual.css';

export const metadata: Metadata = {
  title: { default: 'TOEIC Flow', template: '%s | TOEIC Flow' },
  description:
    'Học từ vựng TOEIC theo chủ đề với flashcard, câu ví dụ và trắc nghiệm.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <a className="skip" href="#main">
          Đến nội dung chính
        </a>
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
