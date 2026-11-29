import Link from 'next/link';
import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { vocabularyStats } from '@/features/vocabulary/data';
import { DeckModes, TopicDecks } from '@/features/vocabulary/deck-links';

export const metadata = { title: 'Trang học từ vựng' };

export default async function Page() {
  const { client } = await requirePage();
  const stats = await vocabularyStats(client);
  return (
    <LearnerPage
      title="Học từ vựng TOEIC"
      description="Một kho từ chung, nhiều bộ theo chủ đề và ba cách luyện."
    >
      <DeckModes />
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
        <div className="learner-actions">
          <Link href="/vocabulary/review" className="primary-link">
            Ôn từ đến hạn
          </Link>
          <StudyLink href="/vocabulary/notebook">Xem sổ từ</StudyLink>
          <StudyLink href="/vocabulary">Mở toàn bộ kho</StudyLink>
        </div>
      </Panel>
      <TopicDecks />
    </LearnerPage>
  );
}
