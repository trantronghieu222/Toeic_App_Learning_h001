'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import { changeQuestionState, writeQuestion } from './actions';
import { partTitles, type Preview } from './types';

export function QuestionEditor({
  question,
  id,
  previous,
}: {
  question?: Preview;
  id?: string;
  previous?: string;
}) {
  const router = useRouter();
  const [part, setPart] = useState(question?.part ?? 5);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const correct = question?.choices.find(
    (choice) => choice.id === question.solution?.correct_choice,
  )?.position;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const values = Object.fromEntries(
          [...form].map(([key, value]) => [key, String(value)]),
        );
        start(async () => {
          try {
            const result = await writeQuestion(id ?? null, previous ?? null, {
              ...values,
              option1: values.option1 ?? '',
              option2: values.option2 ?? '',
              option3: values.option3 ?? '',
              option4: values.option4 ?? '',
            });
            if (result.id && result.id !== id)
              router.push('/practice/editorial/' + result.id);
            else setMessage(result.error ?? 'Đã lưu bản nháp.');
          } catch {
            setMessage('Không thể xác nhận đã lưu.');
          }
        });
      }}
    >
      <fieldset disabled={pending} className="course-editor">
        <legend>Câu hỏi và đáp án</legend>
        {!id && !previous && (
          <Input
            id="question-slug"
            name="slug"
            label="Mã câu hỏi"
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
        )}
        <Input
          id="question-title"
          name="title"
          label="Tiêu đề"
          defaultValue={question?.title}
          required
          maxLength={180}
        />
        <Select
          id="question-part"
          label="TOEIC Part"
          name="part"
          value={part}
          onChange={(event) => setPart(Number(event.target.value))}
        >
          {partTitles.map((title, index) => (
            <option value={index + 1} key={title}>
              Part {index + 1} · {title}
            </option>
          ))}
        </Select>
        <Input
          id="question-topic"
          name="topic"
          label="Chủ đề"
          defaultValue={question?.topic}
          required
          maxLength={100}
        />
        <Input
          id="question-type"
          name="question_type"
          label="Loại câu (để trống dùng loại mặc định của Part)"
          defaultValue={question?.question_type ?? ''}
          maxLength={100}
        />
        <Input
          id="question-skill"
          name="skill"
          label="Kỹ năng"
          defaultValue={question?.skill ?? ''}
          required
          maxLength={100}
        />
        <Input
          id="question-tags"
          name="tags"
          label="Tags cách nhau bằng dấu phẩy"
          defaultValue={question?.tags.join(', ')}
        />
        <Select
          id="question-difficulty"
          label="Độ khó"
          name="difficulty"
          defaultValue={question?.difficulty ?? 3}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <label className="vocab-field">
          Đề bài
          <textarea
            name="stem"
            defaultValue={question?.stem}
            rows={3}
            maxLength={10000}
            required
          />
        </label>
        {[1, 2, 3, 4]
          .filter((position) => part !== 2 || position !== 4)
          .map((position) => (
            <Input
              key={position}
              id={'question-option-' + position}
              name={'option' + position}
              label={'Lựa chọn ' + String.fromCharCode(64 + position)}
              defaultValue={
                question?.choices.find((choice) => choice.position === position)
                  ?.body ?? ''
              }
              required
              maxLength={4000}
            />
          ))}
        <Select
          key={part === 2 ? 'three' : 'four'}
          id="question-answer"
          name="correct"
          label="Đáp án đúng"
          defaultValue={correct && !(part === 2 && correct === 4) ? correct : 1}
        >
          {[1, 2, 3, 4]
            .filter((position) => part !== 2 || position !== 4)
            .map((position) => (
              <option value={position} key={position}>
                {String.fromCharCode(64 + position)}
              </option>
            ))}
        </Select>
        <label className="vocab-field">
          Giải thích
          <textarea
            name="explanation"
            defaultValue={question?.solution?.explanation}
            rows={3}
            maxLength={10000}
            required
          />
        </label>
        <fieldset>
          <legend>Đoạn đọc, hội thoại và media</legend>
          <label className="vocab-field">
            Đoạn đọc trực tiếp
            <textarea
              name="stimulus"
              defaultValue={question?.editable_stimulus ?? ''}
              rows={4}
              maxLength={30000}
            />
          </label>
          <Input
            id="question-passage"
            name="passage"
            label="UUID phiên bản đoạn đọc dùng chung"
            defaultValue={question?.passage ?? ''}
          />
          <label className="vocab-field">
            Lời thoại hoặc bản chép audio (hiện sau khi trả lời)
            <textarea
              name="transcript"
              defaultValue={question?.solution?.transcript ?? ''}
              rows={4}
              maxLength={30000}
            />
          </label>
          <Input
            id="question-audio"
            name="audio"
            label="UUID audio riêng tư"
            defaultValue={question?.audio_asset ?? ''}
          />
          <Input
            id="question-image"
            name="image"
            label="UUID ảnh riêng tư"
            defaultValue={question?.image_asset ?? ''}
          />
          <Input
            id="question-alt"
            name="image_alt"
            label="Mô tả thay thế cho ảnh"
            defaultValue={question?.image_alt ?? ''}
            maxLength={1000}
          />
          <Input
            id="question-words"
            name="words"
            label="UUID phiên bản từ vựng, cách nhau bằng dấu phẩy"
            defaultValue={question?.word_ids.join(', ')}
          />
        </fieldset>
        <fieldset>
          <legend>Nguồn và quyền sử dụng</legend>
          <Input
            id="question-publisher"
            name="publisher"
            label="Tác giả hoặc nhà xuất bản"
            defaultValue={question?.publisher}
            required
            maxLength={180}
          />
          <Input
            id="question-source"
            name="source"
            label="Mô tả nguồn nếu không có URL"
            defaultValue={question?.source ?? ''}
            maxLength={500}
          />
          <Input
            id="question-url"
            name="url"
            label="URL nguồn (HTTP(S))"
            type="url"
            defaultValue={question?.url ?? ''}
            maxLength={2048}
          />
          <Input
            id="question-license"
            name="license"
            label="Giấy phép hoặc căn cứ cấp quyền"
            defaultValue={question?.license}
            required
            maxLength={180}
          />
          <Input
            id="question-attribution"
            name="attribution"
            label="Ghi công"
            defaultValue={question?.attribution}
            required
            maxLength={500}
          />
          <Input
            id="question-expires"
            name="expires"
            label="Ngày bắt đầu hết quyền (00:00 UTC)"
            type="date"
            defaultValue={question?.expires?.slice(0, 10) ?? ''}
          />
        </fieldset>
        <Button type="submit">{pending ? 'Đang lưu…' : 'Lưu bản nháp'}</Button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}

type Operation = 'submit' | 'publish' | 'reject';
export function QuestionTransition({
  id,
  operations,
}: {
  id: string;
  operations: Operation[];
}) {
  const [operation, setOperation] = useState(operations[0]);
  const [message, action, pending] = useActionState(
    changeQuestionState.bind(null, id),
    '',
  );
  const labels = {
    submit: 'Gửi duyệt',
    publish: 'Duyệt và xuất bản',
    reject: 'Trả lại bản nháp',
  };
  const current = operations.includes(operation) ? operation : operations[0];
  return (
    <form action={action}>
      <Select
        id="question-operation"
        label="Thao tác"
        name="operation"
        value={current}
        onChange={(event) => setOperation(event.target.value as Operation)}
      >
        {operations.map((value) => (
          <option key={value} value={value}>
            {labels[value]}
          </option>
        ))}
      </Select>
      {current === 'reject' && (
        <Input
          id="question-reject"
          name="note"
          label="Lý do trả câu hỏi"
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
