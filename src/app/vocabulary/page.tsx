import { requirePage } from '@/features/auth/server';
import { section } from '@/features/vocabulary/section';
import { SectionPage } from '@/shared/section-page';

export const metadata = { title: section.title };

export default async function Page() {
  await requirePage();
  return <SectionPage section={section} />;
}
