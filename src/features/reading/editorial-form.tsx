'use client';

import { useActionState, useState } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import { levels } from '@/features/vocabulary/types';
import { saveReadingDraft, transitionReading } from './actions';
import type { EditorialEntry, Kind } from './types';

export function DraftForm({
  kinds,
  entry,
  previous,
}: {
  kinds: Kind[];
  entry?: EditorialEntry;
  previous?: EditorialEntry;
}) {
  const initial = entry ?? previous;
  const [state, action, pending] = useActionState(
    saveReadingDraft.bind(null, entry?.id ?? null),
    {},
  );
  const [kind, setKind] = useState(initial?.kind ?? kinds[0]);
  const [usage, setUsage] = useState(initial?.usage_mode ?? 'link_only');
  const defaults = (key: string, fallback?: string | null) =>
    state.values?.[key] ?? fallback ?? '';
  return (
    <form action={action} className="reading-editor">
      {entry || previous ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <Select
          id="draft-kind"
          name="kind"
          label="Loại bài"
          value={kind}
          onChange={(event) => setKind(event.target.value as Kind)}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {k === 'story' ? 'Truyện ngắn' : 'Tin tức'}
            </option>
          ))}
        </Select>
      )}
      {previous && <input type="hidden" name="previous" value={previous.id} />}
      {!entry && !previous && (
        <Input
          id="draft-slug"
          name="slug"
          label="Mã bài (ví dụ: office-story)"
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          required
          defaultValue={defaults('slug')}
        />
      )}
      <Input
        id="draft-title"
        name="title"
        label="Tiêu đề"
        maxLength={180}
        required
        defaultValue={defaults('title', initial?.title)}
      />
      <Select
        id="draft-level"
        name="level"
        label="Trình độ"
        defaultValue={defaults('level', initial?.level ?? 'A2')}
      >
        {levels.map((level) => (
          <option key={level}>{level}</option>
        ))}
      </Select>
      <Input
        id="draft-topic"
        name="topic"
        label="Chủ đề"
        maxLength={100}
        required
        defaultValue={defaults('topic', initial?.topic)}
      />
      <Input
        id="draft-minutes"
        name="minutes"
        label="Thời lượng đọc (phút)"
        type="number"
        min={1}
        max={32767}
        required
        defaultValue={defaults(
          'minutes',
          String(initial?.reading_minutes ?? 3),
        )}
      />
      <fieldset>
        <legend>Nguồn và quyền sử dụng</legend>
        <Input
          id="draft-publisher"
          name="publisher"
          label="Nhà xuất bản hoặc tổ chức"
          maxLength={180}
          required
          defaultValue={defaults('publisher', initial?.publisher)}
        />
        <Input
          id="draft-author"
          name="author"
          label="Tác giả"
          maxLength={180}
          required={kind === 'news'}
          defaultValue={defaults('author', initial?.author)}
        />
        <Input
          id="draft-url"
          name="url"
          label="URL gốc (HTTP hoặc HTTPS)"
          type="url"
          maxLength={2048}
          required={kind === 'news' || usage === 'link_only'}
          defaultValue={defaults('url', initial?.original_url)}
        />
        <Input
          id="draft-posted"
          name="posted"
          label="Ngày đăng tại nguồn"
          type="date"
          required={kind === 'news'}
          defaultValue={defaults('posted', initial?.original_published_on)}
        />
        <Input
          id="draft-updated"
          name="updated"
          label="Ngày cập nhật tại nguồn (trùng ngày đăng nếu chưa cập nhật)"
          type="date"
          required={kind === 'news'}
          defaultValue={defaults('updated', initial?.original_updated_on)}
        />
        <Select
          id="draft-usage"
          name="usage"
          label="Phạm vi được cấp phép"
          value={usage}
          onChange={(event) =>
            setUsage(event.target.value as EditorialEntry['usage_mode'])
          }
        >
          <option value="full">Toàn văn</option>
          <option value="excerpt">Trích đoạn</option>
          <option value="link_only">Chỉ liên kết</option>
        </Select>
        <Input
          id="draft-rights"
          name="rights"
          label="Giấy phép hoặc căn cứ cấp quyền"
          maxLength={180}
          required
          defaultValue={defaults('rights', initial?.rights_code)}
        />
        <Input
          id="draft-attribution"
          name="attribution"
          label="Ghi công theo giấy phép"
          maxLength={500}
          required
          defaultValue={defaults('attribution', initial?.attribution)}
        />
        <Input
          id="draft-expires"
          name="expires"
          label="Ngày bắt đầu hết quyền (00:00 UTC, nếu có)"
          type="date"
          defaultValue={defaults('expires', initial?.valid_until?.slice(0, 10))}
        />
      </fieldset>
      {usage !== 'link_only' && (
        <>
          <label className="vocab-field">
            Thân bài bằng văn bản (cách đoạn bằng dòng trống)
            <textarea
              name="sections"
              rows={8}
              maxLength={usage === 'excerpt' ? 1200 : 30000}
              required
              defaultValue={defaults(
                'sections',
                initial?.sections?.join('\n\n'),
              )}
            />
          </label>
          <label className="vocab-field">
            Từ đánh dấu (JSON: word, section, sentence, term)
            <textarea
              name="marks"
              rows={5}
              maxLength={100000}
              defaultValue={defaults(
                'marks',
                JSON.stringify(initial?.marks ?? [], null, 2),
              )}
            />
          </label>
          <label className="vocab-field">
            Câu hỏi đã xuất bản (JSON: id, skill là main_idea hoặc detail)
            <textarea
              name="questions"
              rows={4}
              maxLength={10000}
              defaultValue={defaults(
                'questions',
                JSON.stringify(initial?.questions ?? [], null, 2),
              )}
            />
          </label>
        </>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang lưu…' : 'Lưu bản nháp'}
      </Button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}

export function ReviewForm({
  id,
  operations,
}: {
  id: string;
  operations: ('submit' | 'approve' | 'reject' | 'publish')[];
}) {
  const labels = {
    submit: 'Gửi duyệt',
    approve: 'Phê duyệt',
    reject: 'Trả lại bản nháp',
    publish: 'Xuất bản',
  };
  const [operation, setOperation] = useState(operations[0]);
  const [message, action, pending] = useActionState(
    transitionReading.bind(null, id),
    '',
  );
  if (!operations.length) return null;
  const current = operations.includes(operation) ? operation : operations[0];
  return (
    <form action={action}>
      <Select
        id="review-operation"
        name="operation"
        label="Thao tác biên tập"
        value={current}
        onChange={(event) =>
          setOperation(event.target.value as typeof operation)
        }
      >
        {operations.map((value) => (
          <option value={value} key={value}>
            {labels[value]}
          </option>
        ))}
      </Select>
      {current === 'reject' && (
        <Input
          id="review-note"
          name="note"
          label="Lý do trả bài"
          maxLength={500}
          required
        />
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang cập nhật…' : labels[current]}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
