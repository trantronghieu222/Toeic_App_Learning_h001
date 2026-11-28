import { section } from '@/features/practice/section';
import { SectionPage } from '@/shared/section-page';

export const metadata = { title: section.title };

export default function Page() {
  return <SectionPage section={section} />;
}
