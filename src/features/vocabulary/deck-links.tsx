import Link from 'next/link';
import { BookOpen, Layers3, ListChecks } from 'lucide-react';
import { Panel } from '@/features/learner/view';
import styles from './study.module.css';
import { modes, studyHref, topics, type StudyMode } from './decks';

const icons = { cards: Layers3, sentences: BookOpen, choices: ListChecks };

export function DeckModes({ topic = '' }: { topic?: string }) {
  return (
    <nav aria-label="Chọn cách học" className="welcome-shortcuts">
      {(Object.keys(modes) as StudyMode[]).map((id) => {
        const Icon = icons[id];
        return (
          <Link key={id} href={studyHref(id, topic)}>
            <span className="shortcut-icon">
              <Icon size={23} aria-hidden />
            </span>
            <span>
              <strong>{modes[id].label}</strong>
              <small>{modes[id].description}</small>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function TopicDecks() {
  return (
    <Panel title="Bộ từ theo chủ đề">
      <ul className={styles.topicList}>
        {Object.entries(topics).map(([topic, label]) => (
          <li key={topic}>
            <Link href={'/vocabulary?' + new URLSearchParams({ topic })}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
