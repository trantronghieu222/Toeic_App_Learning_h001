import { requirePage } from '@/features/auth/server';
import { LearnerPage, LoadFailure, Panel } from '@/features/learner/view';
import { VocabularyNavigation } from '@/features/vocabulary/display';
import { Flashcards } from '@/features/vocabulary/flashcards';
import { notebook } from '@/features/vocabulary/data';

export const metadata = { title: 'Ôn từ vựng' };

export default async function Page() {
  const { client } = await requirePage();
  const items = await notebook(client, 'due');
  return (
    <LearnerPage
      title="Ôn từ vựng"
      description="Lật thẻ để xem đáp án, rồi tự đánh giá mức độ nhớ."
      refresh={false}
    >
      <VocabularyNavigation />
      <Panel title="Phiên ôn flashcard">
        {items.error ? (
          <LoadFailure />
        ) : (
          <Flashcards
            cards={items.data.slice(0, 20).flatMap((item) =>
              item.lemma && item.meaning_vi
                ? [
                    {
                      id: item.id,
                      version: item.version_id,
                      lemma: item.lemma,
                      meaning: item.meaning_vi,
                    },
                  ]
                : [],
            )}
          />
        )}
      </Panel>
    </LearnerPage>
  );
}
