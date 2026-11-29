'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { section as learner } from '@/features/learner/section';
import { section as vocabulary } from '@/features/vocabulary/section';
import { section as reading } from '@/features/reading/section';
import { section as courses } from '@/features/courses/section';
import { section as practice } from '@/features/practice/section';
import { section as exams } from '@/features/exams/section';
import { section as admin } from '@/features/admin/section';
import { section as auth } from '@/features/auth/section';

const sections = [
  learner,
  vocabulary,
  reading,
  courses,
  practice,
  exams,
  { href: '/study-plan', title: 'Kế hoạch học' },
  { href: '/results', title: 'Kết quả' },
  { href: '/notifications', title: 'Thông báo' },
  auth,
  { href: '/profile', title: 'Hồ sơ' },
  admin,
];

export function Navigation({ label }: { label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul>
        {sections.map(({ href, title }) => (
          <li key={href}>
            <Link
              href={href}
              onClick={(event) => {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                const menu = event.currentTarget.closest('details');
                if (menu) {
                  menu.open = false;
                  document
                    .getElementById('main')
                    ?.focus({ preventScroll: true });
                }
              }}
              aria-current={
                pathname === href || pathname.startsWith(href + '/')
                  ? 'page'
                  : undefined
              }
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function MobileNavigation() {
  return (
    <details
      className="mobile-nav"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.preventDefault();
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}
    >
      <summary>Menu học tập</summary>
      <Navigation label="Điều hướng di động" />
    </details>
  );
}

export function SearchLink() {
  const pathname = usePathname();
  return (
    <Link
      className="search-link"
      href="/search"
      aria-current={pathname === '/search' ? 'page' : undefined}
    >
      Tìm kiếm
    </Link>
  );
}
