import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { practiceSession } from '@/features/practice/data';
import {
  AnswerPractice,
  SavePracticeReview,
} from '@/features/practice/controls';
import { QuestionFeedback, QuestionPrompt } from '@/features/practice/question';
import { value, type Search } from '@/features/vocabulary/params';

export const metadata = { title: 'Phiên luyện TOEIC' };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const { client } = await requirePage();
  const [{ id }, search] = await Promise.all([params, searchParams]);
  if (!uuid.test(id)) notFound();
  const result = await practiceSession(client, id);
  if (!result.error && !result.data) notFound();
  const session = result.data;
  const selected = Number(value(search, 'item', 2));
  const item =
    session?.items.find((entry) => entry.position === selected) ??
    session?.items.find((entry) => entry.available && !entry.answer) ??
    session?.items[0];
  const answered = session?.items.filter((entry) => entry.answer).length;
  const correct = session?.items.filter(
    (entry) => entry.answer?.correct,
  ).length;
  return (
    <LearnerPage
      title={session ? `Phiên luyện Part ${session.part}` : 'Phiên luyện TOEIC'}
      description="Đáp án và giải thích xuất hiện sau khi câu trả lời được lưu."
    >
      <div>
        <StudyLink href="/practice">Về luyện TOEIC</StudyLink>
      </div>
      {session && item ? (
        <>
          <Panel title="Tiến độ phiên">
            <p>
              Đã trả lời {answered}/{session.items.length} · Đúng {correct}
            </p>
            {session.items.length < session.requested && (
              <p>Ngân hàng có {session.items.length} câu phù hợp.</p>
            )}
            <nav className="learner-actions" aria-label="Chọn câu hỏi">
              {session.items.map((entry) => (
                <Link
                  className="learner-link"
                  key={entry.position}
                  href={`/practice/${id}?item=${entry.position}`}
                  aria-current={
                    entry.position === item.position ? 'page' : undefined
                  }
                  aria-label={`Câu ${entry.position}${entry.answer ? ', đã trả lời' : ''}`}
                >
                  {entry.position}
                </Link>
              ))}
            </nav>
          </Panel>
          <Panel title={`Câu ${item.position}`}>
            {item.question ? (
              <>
                <QuestionPrompt
                  question={item.question}
                  media={(purpose) =>
                    `/api/practice/${id}/media/${item.position}/${purpose}`
                  }
                />
                <AnswerPractice key={item.position} session={id} item={item} />
                <QuestionFeedback
                  question={item.question}
                  correct={item.answer?.correct}
                />
                {item.answer && !item.answer.correct && (
                  <SavePracticeReview session={id} position={item.position} />
                )}
                {!!item.words?.length && (
                  <ul className="learner-list" aria-label="Từ mới trong câu">
                    {item.words.map((word) => (
                      <li key={word.id}>
                        <span lang="en">{word.lemma}</span> · {word.meaning}
                        <SavePracticeReview
                          session={id}
                          position={item.position}
                          word={word.id}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p>Nội dung hoặc tệp của câu này hiện không khả dụng.</p>
            )}
          </Panel>
        </>
      ) : (
        <LoadFailure />
      )}
    </LearnerPage>
  );
}
