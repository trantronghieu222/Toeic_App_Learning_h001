import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { practiceReview } from '@/features/practice/data';
import { Pagination } from '@/features/vocabulary/display';
import { pageNumber, type Search } from '@/features/vocabulary/params';

export const metadata = { title: 'Ôn câu sai' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { client } = await requirePage();
  const page = pageNumber(await searchParams);
  const result = await practiceReview(client, (page - 1) * 24);
  return (
    <LearnerPage
      title="Ôn câu sai"
      description="Mở lại câu đã lưu và xem lời giải của phiên luyện."
    >
      <div>
        <StudyLink href="/practice">Về luyện TOEIC</StudyLink>
      </div>
      <Panel title="Câu sai đã lưu">
        {result.error ? (
          <LoadFailure />
        ) : (
          <>
            {result.data.length ? (
              <ul className="learner-list">
                {result.data.slice(0, 24).map((entry) => (
                  <li key={entry.id}>
                    {entry.available && entry.session_id ? (
                      <StudyLink
                        href={`/practice/${entry.session_id}?item=${entry.item_position}`}
                      >
                        Part {entry.part} · {entry.title} · v{entry.revision}
                      </StudyLink>
                    ) : (
                      <p>{entry.title ?? 'Câu hỏi không còn khả dụng'}</p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có câu sai được lưu.</p>
            )}
            <Pagination
              base="/practice/review"
              query={{}}
              page={page}
              hasNext={page < 1000 && result.data.length > 24}
            />
          </>
        )}
      </Panel>
    </LearnerPage>
  );
}
