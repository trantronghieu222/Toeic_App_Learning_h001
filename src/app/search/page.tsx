import { requirePage } from '@/features/auth/server';
import { LearnerPage, StudyLink } from '@/features/learner/view';
import { parseSearch } from '@/features/search/data';
import { loadSearch } from '@/features/search/server';
import { SearchForm } from '@/features/search/form';

export const metadata = {
  title: 'Tìm kiếm nội dung',
  description:
    'Tìm từ vựng, bài học, bài đọc và nội dung luyện thi trên TOEIC Flow.',
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ client }, raw] = await Promise.all([requirePage(), searchParams]);
  const search = parseSearch((key) =>
    typeof raw[key] === 'string' ? raw[key] : null,
  );
  const initial = await loadSearch(client, search);
  return (
    <LearnerPage
      title="Tìm kiếm nội dung"
      description="Tìm từ vựng, khóa học, bài đọc và bài luyện TOEIC."
      refresh={false}
    >
      <div>
        <StudyLink href="/dashboard">Về tổng quan</StudyLink>
      </div>
      <SearchForm
        key={JSON.stringify(search)}
        initialSearch={search}
        initialResults={initial}
      />
    </LearnerPage>
  );
}
