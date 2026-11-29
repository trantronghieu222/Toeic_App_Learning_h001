import Link from 'next/link';
import { ArrowRight, BookOpen, Headphones, Layers3 } from 'lucide-react';
import { LearningArt } from '@/shared/learning-art';

export const metadata = { title: 'Học TOEIC trực tuyến' };

const shortcuts = [
  {
    href: '/vocabulary',
    title: 'Học từ vựng',
    description: 'Lưu từ mới và ôn bằng flashcard.',
    icon: Layers3,
  },
  {
    href: '/reading',
    title: 'Đọc tiếng Anh',
    description: 'Học từ trong truyện ngắn và tin tức.',
    icon: BookOpen,
  },
  {
    href: '/practice',
    title: 'Luyện Listening & Reading',
    description: 'Luyện từng Part theo mục tiêu của bạn.',
    icon: Headphones,
  },
];

export default function Home() {
  return (
    <div className="welcome-page">
      <section className="welcome-hero">
        <div className="welcome-copy">
          <p className="section-eyebrow">Listening &amp; Reading</p>
          <h1>Học TOEIC theo nhịp của bạn</h1>
          <p>
            Học từ mới, đọc tiếng Anh và luyện theo từng Part. Theo dõi tiến độ
            để biết hôm nay nên học gì.
          </p>
          <Link href="/dashboard" className="primary-link">
            Mở không gian học <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </div>
        <LearningArt />
      </section>
      <nav aria-label="Nội dung học" className="welcome-shortcuts">
        {shortcuts.map(({ href, title, description, icon: Icon }) => (
          <Link href={href} key={href}>
            <span className="shortcut-icon">
              <Icon size={23} aria-hidden="true" />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
