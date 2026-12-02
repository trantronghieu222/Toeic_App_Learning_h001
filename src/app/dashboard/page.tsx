import Link from 'next/link';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { notebook, vocabularyStats } from '@/features/vocabulary/data';

export const metadata = { title: 'Trang học từ vựng' };

export default async function Page() {
  const { client } = await requirePage();
  const [stats, forgotten] = await Promise.all([
    vocabularyStats(client),
    notebook(client, 'forgotten'),
  ]);
  return (
    <LearnerPage
      title="Học từ vựng TOEIC"
      description="Đăng ký khóa từ vựng để mở bài học và luyện tập."
    >
      <div className="learner-actions">
        <StudyLink href="/courses">Khám phá khóa từ vựng</StudyLink>
        <StudyLink href="/courses?mine=1">Khóa đã ghi danh</StudyLink>
      </div>
      <Panel title="Sổ từ và lịch ôn">
        {stats.error ? (
          <LoadFailure />
        ) : (
          stats.data && (
            <dl className="word-grid">
              <div>
                <dt>Từ đến hạn ôn</dt>
                <dd>{stats.data.due}</dd>
              </div>
              <div>
                <dt>Từ đã lưu</dt>
                <dd>{stats.data.saved}</dd>
              </div>
              <div>
                <dt>Lượt ôn hôm nay</dt>
                <dd>{stats.data.reviewed_today}</dd>
              </div>
            </dl>
          )
        )}
        {forgotten.error ? (
          <LoadFailure />
        ) : (
          <p>
            <StudyLink href="/vocabulary/notebook?mode=forgotten">
              Từ đã đánh giá quên hoặc khó nhớ ·{' '}
              {forgotten.data.length >= 25 ? '25+' : forgotten.data.length}
            </StudyLink>
          </p>
        )}
        <div className="learner-actions">
          <Link href="/vocabulary/review" className="primary-link">
            Ôn từ đến hạn
          </Link>
          <StudyLink href="/vocabulary/notebook">Xem sổ từ</StudyLink>
          <StudyLink href="/notifications">Nhắc học</StudyLink>
        </div>
      </Panel>
    </LearnerPage>
  );
}
