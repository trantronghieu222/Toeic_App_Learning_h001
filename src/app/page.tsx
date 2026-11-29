import Link from 'next/link';
import { ArrowRight, BookOpen, ListChecks, Layers3 } from 'lucide-react';
import { studyHref } from '@/features/vocabulary/decks';
import { LearningArt } from '@/shared/learning-art';

export const metadata = { title: 'Học từ vựng TOEIC' };

const shortcuts = [
  {
    href: studyHref('cards'),
    title: 'Học từng từ',
    description: 'Lưu từ mới và ôn bằng flashcard.',
    icon: Layers3,
  },
  {
    href: studyHref('sentences'),
    title: 'Học theo câu',
    description: 'Đoán nghĩa của từ trong câu ví dụ.',
    icon: BookOpen,
  },
  {
    href: studyHref('choices'),
    title: 'Chọn đáp án',
    description: 'Kiểm tra xem bạn đã nhớ nghĩa chưa.',
    icon: ListChecks,
  },
];

export default function Home() {
  return (
    <div className="welcome-page">
      <section className="welcome-hero">
        <div className="welcome-copy">
          <p className="section-eyebrow">Từ vựng TOEIC</p>
          <h1>Học từ mới theo nhịp của bạn</h1>
          <p>
            Học từng từ, hiểu nghĩa trong câu và luyện chọn đáp án. Lưu từ khó
            để ôn lại khi đến hạn.
          </p>
          <Link href="/dashboard" className="primary-link">
            Bắt đầu học <ArrowRight size={19} aria-hidden="true" />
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
