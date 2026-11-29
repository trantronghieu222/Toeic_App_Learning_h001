import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';
import { LearnerPage, LoadFailure, Panel } from '@/features/learner/view';
import { topicLabel } from '@/features/vocabulary/decks';
import { VocabularyNavigation } from '@/features/vocabulary/display';
import { Pronunciation, SaveWord } from '@/features/vocabulary/forms';
import { wordSource, type Search } from '@/features/vocabulary/params';
import type { Word } from '@/features/vocabulary/types';

export const metadata = { title: 'Chi tiết từ' };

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
  const source = wordSource(search);
  const [entry, examples] = await Promise.all([
    client
      .rpc('vocabulary_catalog', {
        word_id: id,
        source_type: source?.type,
        source_id: source?.id,
      })
      .maybeSingle<Word>(),
    client
      .from('vocabulary_examples')
      .select('position,sentence_en,translation_vi')
      .eq('version_id', id)
      .order('position'),
  ]);
  if (!entry.error && !entry.data) notFound();
  const word = entry.data;
  return (
    <LearnerPage
      title="Chi tiết từ vựng"
      description="Phiên âm, nghĩa và ví dụ theo ngữ cảnh."
    >
      <VocabularyNavigation />
      <Panel title={word ? word.lemma : 'Từ vựng'}>
        {word ? (
          <>
            <p>
              <strong lang="en">{word.lemma}</strong> ·{' '}
              {word.ipa ?? 'Chưa có IPA'} · {word.part_of_speech}
            </p>
            <p>{word.meaning_vi}</p>
            <p>
              {[
                topicLabel(word.topic),
                word.level,
                word.toeic_part && `Part ${word.toeic_part}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {word.has_audio ? (
              <Pronunciation id={id} />
            ) : (
              <p>Chưa có âm thanh phát âm.</p>
            )}
            <p>
              Phiên bản {word.revision} ·{' '}
              {word.attribution ?? 'Chưa có thông tin nguồn'}
            </p>
            {word.original_url && (
              <p>
                <a href={word.original_url} rel="noreferrer">
                  Xem nguồn gốc
                </a>
              </p>
            )}
            <SaveWord id={id} source={source} />
          </>
        ) : (
          <LoadFailure />
        )}
      </Panel>
      {word && (
        <Panel title="Ví dụ">
          {examples.error ? (
            <LoadFailure />
          ) : examples.data.length ? (
            <ul className="learner-list">
              {examples.data.map((example) => (
                <li key={example.position}>
                  <p lang="en">{example.sentence_en}</p>
                  <p>{example.translation_vi ?? 'Chưa có bản dịch.'}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có ví dụ.</p>
          )}
        </Panel>
      )}
    </LearnerPage>
  );
}
