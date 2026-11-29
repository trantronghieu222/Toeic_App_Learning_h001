'use client';

import { useActionState, useState } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import {
  changeExamDraft,
  hideAttempt,
  saveExamDraft,
} from './editorial-actions';
import type { Draft, DraftKind } from './types';

const examples: Record<DraftKind, object> = {
  test: {
    mode: 'mini',
    score: null,
    resumeGrace: null,
    explain: true,
    sections: [{ section: 'reading', duration_seconds: 600 }],
    items: [
      { section: 'reading', question: '<UUID phiên bản câu đã xuất bản>' },
    ],
  },
  score_table: {
    effective: 'YYYY-MM-DD',
    publisher: 'Nguồn có quyền sử dụng',
    source: 'Tên tài liệu',
    license: 'Giấy phép',
    attribution: 'Ghi công',
    listening: [5, 10],
    reading: [5, 10],
  },
};

export function ExamEditor({
  kinds,
  draft,
  id,
  previous,
}: {
  kinds: DraftKind[];
  draft?: Draft;
  id?: string;
  previous?: string;
}) {
  const [kind, setKind] = useState(draft?.kind ?? kinds[0]);
  const [message, action, pending] = useActionState(
    saveExamDraft.bind(null, id ?? null, previous ?? null),
    '',
  );
  return (
    <form action={action}>
      {draft ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <Select
          id="exam-kind"
          name="kind"
          label="Loại tài liệu"
          value={kind}
          onChange={(event) => setKind(event.target.value as DraftKind)}
        >
          {kinds.map((key) => (
            <option key={key} value={key}>
              {key === 'test' ? 'Đề thi' : 'Bảng quy đổi'}
            </option>
          ))}
        </Select>
      )}
      {!id && !previous && (
        <Input
          id="exam-slug"
          name="slug"
          label="Mã tài liệu"
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          required
        />
      )}
      <Input
        id="exam-title"
        name="title"
        label="Tên phiên bản"
        defaultValue={draft?.title}
        required
        maxLength={180}
      />
      <label className="vocab-field">
        Cấu hình JSON
        <textarea
          key={kind}
          name="config"
          rows={14}
          maxLength={100000}
          required
          defaultValue={JSON.stringify(
            draft?.config ?? examples[kind],
            null,
            2,
          )}
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang lưu…' : 'Lưu bản nháp'}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}

export function ExamWorkflow({ id, review }: { id: string; review: boolean }) {
  const [message, action, pending] = useActionState(
    changeExamDraft.bind(null, id),
    '',
  );
  const [operation, setOperation] = useState(review ? 'publish' : 'submit');
  return (
    <form action={action}>
      {review ? (
        <Select
          id="exam-operation"
          name="operation"
          label="Thao tác duyệt"
          value={operation}
          onChange={(event) => setOperation(event.target.value)}
        >
          <option value="publish">Duyệt và xuất bản</option>
          <option value="reject">Trả lại bản nháp</option>
        </Select>
      ) : (
        <input type="hidden" name="operation" value="submit" />
      )}
      {operation === 'reject' && (
        <Input
          id="exam-reason"
          name="note"
          label="Lý do trả lại"
          required
          maxLength={500}
        />
      )}
      <Button type="submit" disabled={pending}>
        {review ? 'Cập nhật duyệt' : 'Gửi duyệt'}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}

export function HideExam() {
  const [message, action, pending] = useActionState(hideAttempt, '');
  return (
    <form action={action}>
      <Input
        id="hide-attempt"
        name="target"
        label="UUID lượt thi"
        required
        maxLength={36}
      />
      <Input
        id="hide-reason"
        name="reason"
        label="Lý do ẩn"
        required
        maxLength={500}
      />
      <Button type="submit" disabled={pending}>
        Ẩn lượt thi
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
