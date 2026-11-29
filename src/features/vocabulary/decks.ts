export const topics = {
  office: 'Văn phòng',
  employment: 'Tuyển dụng',
  travel: 'Du lịch và công tác',
  shopping: 'Mua sắm',
  finance: 'Tài chính',
  logistics: 'Vận chuyển',
  facilities: 'Cơ sở vật chất',
  events: 'Sự kiện',
  communication: 'Giao tiếp',
  marketing: 'Tiếp thị',
  technology: 'Công nghệ',
  service: 'Dịch vụ khách hàng',
} as const;

export const modes = {
  cards: {
    label: 'Học từng từ',
    description: 'Lật thẻ để xem từ, phiên âm và nghĩa.',
  },
  sentences: {
    label: 'Học theo câu',
    description: 'Đọc ví dụ và đoán nghĩa trong ngữ cảnh.',
  },
  choices: {
    label: 'Chọn đáp án',
    description: 'Chọn nghĩa tiếng Việt và xem phản hồi ngay.',
  },
} as const;

export type StudyMode = keyof typeof modes;
export type StudyWord = {
  version_id: string;
  lemma: string;
  meaning_vi: string;
  ipa: string | null;
  has_audio: boolean;
  example?: { sentence_en: string; translation_vi: string | null };
};

export function topicLabel(topic: string) {
  return Object.hasOwn(topics, topic)
    ? topics[topic as keyof typeof topics]
    : topic;
}

export function studyHref(mode: StudyMode, topic = '', page = 1) {
  const params = new URLSearchParams({ mode });
  if (topic) params.set('topic', topic);
  if (page > 1) params.set('page', String(page));
  return '/vocabulary/study?' + params.toString();
}

function normalized(text: string) {
  return text.trim().toLocaleLowerCase('vi').normalize('NFC');
}

export function choiceOptions(word: StudyWord, pool: string[], index: number) {
  const seen = new Set([normalized(word.meaning_vi)]);
  const options: string[] = [];
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(i + index + 1) % pool.length];
    const meaning = normalized(candidate);
    if (!meaning || seen.has(meaning)) continue;
    seen.add(meaning);
    options.push(candidate);
    if (options.length === 3) break;
  }
  options.splice(index % (options.length + 1), 0, word.meaning_vi);
  return options;
}
