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
