import { requirePage } from '@/features/auth/server';
import {
  LearnerPage,
  LoadFailure,
  Panel,
  StudyLink,
} from '@/features/learner/view';
import { catalog } from '@/features/vocabulary/data';
import {
  modes,
  studyHref,
  topicLabel,
  type StudyMode,
  type StudyWord,
} from '@/features/vocabulary/decks';
import { StudySession } from '@/features/vocabulary/study-session';
import { pageNumber, value, type Search } from '@/features/vocabulary/params';
import { pageSize } from '@/features/vocabulary/types';

export const metadata = { title: 'Phiên học từ vựng' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const [{ client }, params] = await Promise.all([requirePage(), searchParams]);
  const requested = value(params, 'mode');
  const mode = Object.hasOwn(modes, requested)
    ? (requested as StudyMode)
    : 'cards';
  const topic = value(params, 'topic');
  const page = pageNumber(params);
  const [batch, extra] = await Promise.all([
    catalog(client, {
      topic_filter: topic,
      page_offset: (page - 1) * pageSize,
    }),
    mode === 'choices' && topic ? catalog(client) : null,
  ]);
  const words: StudyWord[] = batch.data
    .slice(0, pageSize)
    .map(({ version_id, lemma, meaning_vi, ipa, has_audio }) => ({
      version_id,
      lemma,
      meaning_vi,
      ipa,
      has_audio,
    }));
  let examplesFailed = false;
  if (mode === 'sentences' && words.length) {
    const { data, error } = await client
      .from('vocabulary_examples')
      .select('version_id,sentence_en,translation_vi')
      .in(
        'version_id',
        words.map((word) => word.version_id),
      )
      .order('position');
    examplesFailed = !!error;
    const examples = new Map<string, NonNullable<StudyWord['example']>>();
    for (const { version_id, ...example } of data ?? []) {
      if (!examples.has(version_id)) examples.set(version_id, example);
    }
    for (const word of words) word.example = examples.get(word.version_id);
  }
  const deck =
    mode === 'sentences' ? words.filter((word) => word.example) : words;
  const next =
    page < 1000 && batch.data.length > pageSize
      ? studyHref(mode, topic, page + 1)
      : undefined;
  const previous = page > 1 ? studyHref(mode, topic, page - 1) : undefined;
  const failed = batch.error || examplesFailed || extra?.error;
  return (
    <LearnerPage
      title={modes[mode].label}
      description={topic ? topicLabel(topic) : 'Kho từ vựng TOEIC'}
    >
      <nav className="learner-actions" aria-label="Chế độ học">
        <StudyLink
          href={
            '/vocabulary' + (topic ? '?' + new URLSearchParams({ topic }) : '')
          }
        >
          Về kho từ
        </StudyLink>
        {Object.entries(modes)
          .filter(([id]) => id !== mode)
          .map(([id, item]) => (
            <StudyLink key={id} href={studyHref(id as StudyMode, topic, page)}>
              {item.label}
            </StudyLink>
          ))}
      </nav>
      {failed ? (
        <LoadFailure />
      ) : deck.length ? (
        <StudySession
          key={JSON.stringify([
            mode,
            topic,
            page,
            deck.map((word) => word.version_id),
          ])}
          mode={mode}
          words={deck}
          pool={
            mode === 'choices'
              ? [...words, ...(extra?.data ?? [])].map(
                  ({ meaning_vi }) => meaning_vi,
                )
              : []
          }
          next={next}
        />
      ) : (
        <Panel title="Chưa có thẻ trong nhóm này">
          <p>
            {mode === 'sentences'
              ? 'Nhóm từ này chưa có ví dụ đã xuất bản. Bạn có thể thử nhóm kế tiếp hoặc đổi chế độ.'
              : 'Hãy chọn một chủ đề khác hoặc quay lại kho từ.'}
          </p>
        </Panel>
      )}
      {!failed && (previous || next) && (
        <nav className="learner-actions" aria-label="Nhóm từ trong kho">
          {previous && <StudyLink href={previous}>Nhóm trước</StudyLink>}
          {next && <StudyLink href={next}>Nhóm tiếp theo</StudyLink>}
        </nav>
      )}
    </LearnerPage>
  );
}
