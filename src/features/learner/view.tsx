import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card } from '@/shared/ui';
import { Refresh } from './refresh';

export function LearnerPage({
  title,
  description,
  children,
  refresh = true,
}: {
  title: string;
  description: string;
  children: ReactNode;
  refresh?: boolean;
}) {
  return (
    <div className="learner-stack">
      <header className="learner-hero">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {refresh && <Refresh />}
      </header>
      {children}
    </div>
  );
}

export function Panel({
  title,
  children,
  icon,
}: {
  title: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <section>
      <Card>
        <h2 className="panel-title">
          {icon && <span>{icon}</span>}
          {title}
        </h2>
        {children}
      </Card>
    </section>
  );
}

export function LoadFailure() {
  return (
    <div>
      <p role="alert">Không thể tải dữ liệu.</p>
      <Refresh retry />
    </div>
  );
}

export function StudyLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link className="learner-link" href={href}>
      {children}
    </Link>
  );
}
