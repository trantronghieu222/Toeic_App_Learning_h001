'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Headphones,
  LayoutGrid,
  LibraryBig,
  Menu,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Brand } from './brand';

const groups = [
  {
    title: 'Học tập',
    links: [
      { href: '/dashboard', title: 'Tổng quan', icon: LayoutGrid },
      { href: '/vocabulary', title: 'Từ vựng', icon: LibraryBig },
      { href: '/reading', title: 'Thư viện đọc', icon: BookOpen },
      { href: '/courses', title: 'Khóa học', icon: GraduationCap },
      { href: '/study-plan', title: 'Kế hoạch học', icon: CalendarDays },
    ],
  },
  {
    title: 'Luyện thi',
    links: [
      { href: '/practice', title: 'Luyện theo Part', icon: Headphones },
      { href: '/exams', title: 'Thi thử TOEIC', icon: ClipboardList },
      { href: '/results', title: 'Kết quả', icon: ChartNoAxesColumn },
    ],
  },
  {
    title: 'Tài khoản',
    links: [
      { href: '/profile', title: 'Hồ sơ', icon: UserRound },
      { href: '/notifications', title: 'Thông báo', icon: Bell },
      { href: '/admin', title: 'Quản trị', icon: ShieldCheck },
    ],
  },
];

const publicRoutes = [
  '/',
  '/login',
  '/register',
  '/forgot',
  '/resend',
  '/reset',
  '/sign-in',
  '/auth/confirm',
];
const isCurrent = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + '/');

export function Navigation({ label }: { label: string }) {
  const pathname = usePathname();
  return (
    <nav className="side-navigation" aria-label={label}>
      {groups.map(({ title, links }) => (
        <div className="side-group" key={title}>
          <p className="nav-label">{title}</p>
          <ul>
            {links.map(({ href, title, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrent(pathname, href) ? 'page' : undefined}
                  onClick={(event) => {
                    if (
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    const menu = event.currentTarget.closest('details');
                    if (!menu) return;
                    menu.open = false;
                    document
                      .getElementById('main')
                      ?.focus({ preventScroll: true });
                  }}
                >
                  <Icon aria-hidden="true" size={19} />
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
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
      <summary>
        <Menu aria-hidden="true" size={20} />
        Menu học tập
      </summary>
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
      <Search aria-hidden="true" size={18} />
      <span className="top-search-label">Tìm kiếm</span>
      <span className="sr-only compact-search-label">Tìm kiếm</span>
    </Link>
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (publicRoutes.includes(pathname))
    return (
      <div className="public-shell">
        <header className="public-header">
          <Brand />
          <Link
            href={pathname === '/' ? '/login' : '/'}
            className="public-header-link"
          >
            {pathname === '/' ? 'Đăng nhập' : 'Trang chủ'}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </header>
        <main id="main" tabIndex={-1} className="public-content">
          {children}
        </main>
      </div>
    );
  const current = groups
    .flatMap((group) => group.links)
    .find((item) => isCurrent(pathname, item.href));
  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <Navigation label="Không gian học" />
        <Link href="/profile" className="sidebar-account">
          <span className="sidebar-avatar">
            <UserRound size={18} aria-hidden="true" />
          </span>
          <span>
            <strong>Tài khoản</strong>
            <small>Hồ sơ cá nhân</small>
          </span>
          <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="desktop-crumb">
            <Link href="/dashboard">Không gian học</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>
              {current?.title ??
                (pathname === '/search' ? 'Tìm kiếm' : 'TOEIC Flow')}
            </strong>
          </div>
          <div className="compact-brand">
            <Brand />
          </div>
          <div className="topbar-actions">
            <SearchLink />
            <Link
              href="/notifications"
              className="top-icon notification-shortcut"
              aria-label="Thông báo"
            >
              <Bell size={19} aria-hidden="true" />
            </Link>
            <Link
              href="/profile"
              className="top-icon profile-shortcut"
              aria-label="Hồ sơ"
            >
              <UserRound size={19} aria-hidden="true" />
            </Link>
            <MobileNavigation />
          </div>
        </header>
        <main className="content" id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
