import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { LearnerPage, LoadFailure, StudyLink } from '@/features/learner/view';
import { ExamRunner } from '@/features/exams/runner';
import { LegacyListening } from '@/features/exams/legacy-listening';
import { ExamResultView } from '@/features/exams/result';
import type { Snapshot } from '@/features/exams/types';

export const metadata = { title: 'Lượt thi TOEIC' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, account } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const result = await client.rpc('exam_snapshot', { target: id });
  const snapshot = result.data as Snapshot | null;
  if (result.error?.code === 'P0002' || (!result.error && !snapshot))
    notFound();
  if (snapshot?.managed === false && snapshot.status === 'in_progress')
    return <LegacyListening params={params} />;
  return (
    <LearnerPage
      title={snapshot?.title ?? 'Lượt thi TOEIC'}
      description="Mini test và mock test Listening & Reading."
      refresh={false}
    >
      {snapshot?.status !== 'in_progress' && (
        <div>
          <StudyLink href="/exams">Về danh sách đề</StudyLink>
        </div>
      )}
      {snapshot ? (
        snapshot.status === 'in_progress' ? (
          <ExamRunner initial={snapshot} owner={account.id} />
        ) : (
          <ExamResultView exam={snapshot} />
        )
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
