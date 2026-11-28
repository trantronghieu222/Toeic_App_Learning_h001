import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { ExamAnswer } from '@/features/listening/exam-answer';
import { ListeningPlayer } from '@/features/listening/player';
import type { ListeningAttempt } from '@/features/listening/types';

export const metadata = { title: 'Listening trong lượt thi' };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { client, account } = await requirePage();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const result = await client.rpc('listening_attempt', { target: id });
  const exam = result.data as ListeningAttempt | null;
  if (!result.error && !exam) notFound();
  const tracks = new Map<string, number>();
  for (const item of exam?.items ?? []) {
    if (item.audio && !tracks.has(item.audio.id))
      tracks.set(item.audio.id, item.position);
  }
  return (
    <LearnerPage
      title={exam?.title ?? 'Listening'}
      description="Nghe theo chính sách của đề. Câu trả lời được lưu độc lập với trình phát."
      refresh={false}
    >
      <div>
        <StudyLink href="/exams">Về lượt thi đang mở</StudyLink>
      </div>
      {exam && exam.deadline && (
        <p>
          Hạn của lượt thi:{' '}
          <time dateTime={exam.deadline}>
            {new Intl.DateTimeFormat('vi-VN', {
              dateStyle: 'short',
              timeStyle: 'short',
              timeZone: 'UTC',
            }).format(new Date(exam.deadline))}{' '}
            UTC
          </time>
        </p>
      )}
      {result.error ? (
        <LoadFailure />
      ) : exam?.items.length ? (
        exam.items.map((item) => {
          const first = item.audio ? tracks.get(item.audio.id) : undefined;
          return (
            <Panel
              key={item.position}
              title={`Listening · Câu ${item.position}`}
            >
              {item.audio ? (
                first === item.position ? (
                  <div id={`listening-track-${first}`} tabIndex={-1}>
                    <ListeningPlayer
                      src={`/api/exams/${id}/listening/${item.position}`}
                      source="exam"
                      policy={item.audio}
                      claimed={item.audio.claimed}
                    />
                  </div>
                ) : (
                  <Link href={`#listening-track-${first}`}>
                    Đoạn audio dùng chung với câu {first}
                  </Link>
                )
              ) : (
                <p role="status">Audio của câu này hiện không khả dụng.</p>
              )}
              <ExamAnswer attempt={id} owner={account.id} item={item} />
            </Panel>
          );
        })
      ) : (
        <p>Lượt thi chưa có câu Listening.</p>
      )}
    </LearnerPage>
  );
}
