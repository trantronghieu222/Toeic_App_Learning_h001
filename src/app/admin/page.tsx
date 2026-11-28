import { requirePage } from '@/features/auth/server';
import { section } from '@/features/admin/section';
import { StudyLink } from '@/features/learner/view';
import { SectionPage } from '@/shared/section-page';

export const metadata = { title: section.title };

export default async function Page() {
  await requirePage('admin');
  return (
    <>
      <SectionPage section={section} />
      <StudyLink href="/admin/listening">Quản lý audio Listening</StudyLink>
    </>
  );
}
