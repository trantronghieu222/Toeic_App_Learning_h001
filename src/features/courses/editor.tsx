'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import { Button, Input, Select } from '@/shared/ui';
import { saveCourseDraft, transitionCourse } from './actions';
import type { Draft, DraftActivity, DraftLesson, DraftModule } from './types';

type Lesson = Omit<DraftLesson, 'activities'> & {
  key: string;
  activities: (DraftActivity & { key: string })[];
};
type Module = Omit<DraftModule, 'lessons'> & { key: string; lessons: Lesson[] };

function move<T>(list: T[], index: number, direction: number) {
  const next = [...list];
  const target = index + direction;
  if (target >= 0 && target < list.length)
    [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function OrderControls({
  label,
  index,
  size,
  onMove,
  onRemove,
}: {
  label: string;
  index: number;
  size: number;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="learner-actions">
      <Button
        disabled={index === 0}
        onClick={() => onMove(-1)}
        aria-label={`Đưa ${label} lên`}
      >
        Lên
      </Button>
      <Button
        disabled={index === size - 1}
        onClick={() => onMove(1)}
        aria-label={`Đưa ${label} xuống`}
      >
        Xuống
      </Button>
      <Button onClick={onRemove} aria-label={`Xóa ${label} khỏi bản nháp`}>
        Xóa
      </Button>
    </div>
  );
}

export function CourseEditor({
  draft,
  id,
  previous,
}: {
  draft?: Draft;
  id?: string;
  previous?: string;
}) {
  const router = useRouter();
  const [modules, setModules] = useState<Module[]>(
    () =>
      draft?.modules.map((module, mi) => ({
        ...module,
        key: 'module-' + mi,
        lessons: module.lessons.map((lesson, li) => ({
          ...lesson,
          key: `lesson-${mi}-${li}`,
          activities: lesson.activities.map((a, ai) => ({
            ...a,
            key: `activity-${mi}-${li}-${ai}`,
          })),
        })),
      })) ?? [],
  );
  const [pending, start] = useTransition();
  const [message, setMessage] = useState('');
  const update = (index: number, change: (module: Module) => Module) =>
    setModules((list) => list.map((m, i) => (i === index ? change(m) : m)));
  const updateLesson = (
    module: number,
    lesson: number,
    change: (lesson: Lesson) => Lesson,
  ) =>
    update(module, (m) => ({
      ...m,
      lessons: m.lessons.map((l, i) => (i === lesson ? change(l) : l)),
    }));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const get = (field: string) => String(form.get(field) ?? '').trim();
        start(async () => {
          try {
            const result = await saveCourseDraft(id ?? null, previous ?? null, {
              title: get('title'),
              summary: get('summary'),
              level: get('level'),
              goal: get('goal'),
              minutes: get('minutes'),
              slug: get('slug'),
              modules: modules.map(({ title, lessons }) => ({
                title,
                lessons: lessons.map(({ title, body, activities }) => ({
                  title,
                  body,
                  activities: activities.map(
                    ({ kind, required, asset, target, body }) => ({
                      kind,
                      required,
                      ...(kind === 'text'
                        ? { body }
                        : kind === 'media'
                          ? { asset }
                          : { target }),
                    }),
                  ),
                })),
              })),
            });
            if (result.id && result.id !== id)
              router.push('/courses/editorial/' + result.id);
            else setMessage(result.error ?? 'Đã lưu bản nháp.');
          } catch {
            setMessage('Không thể xác nhận đã lưu. Hãy thử lại.');
          }
        });
      }}
    >
      <fieldset className="course-editor" disabled={pending}>
        <legend>Thông tin và cấu trúc khóa học</legend>
        {!id && !previous && (
          <Input
            id="course-slug"
            name="slug"
            label="Mã khóa"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            required
          />
        )}
        <Input
          id="course-title"
          name="title"
          label="Tên khóa"
          defaultValue={draft?.title}
          required
          maxLength={180}
        />
        <Input
          id="course-editor-level"
          name="level"
          label="Trình độ"
          defaultValue={draft?.level}
          required
          maxLength={80}
        />
        <label className="vocab-field">
          Mô tả
          <textarea
            name="summary"
            defaultValue={draft?.summary}
            required
            maxLength={5000}
            rows={3}
          />
        </label>
        <Input
          id="course-editor-goal"
          name="goal"
          label="Điểm mục tiêu TOEIC"
          type="number"
          min={10}
          max={990}
          step={5}
          defaultValue={draft?.goal ?? ''}
        />
        <Input
          id="course-editor-minutes"
          name="minutes"
          label="Thời lượng (phút)"
          type="number"
          min={1}
          max={60000}
          defaultValue={draft?.minutes ?? ''}
        />
        {modules.map((module, mi) => (
          <fieldset key={module.key}>
            <legend>Module {mi + 1}</legend>
            <Input
              id={module.key}
              label="Tên module"
              value={module.title}
              required
              maxLength={180}
              onChange={(event) => {
                const title = event.target.value;
                update(mi, (m) => ({ ...m, title }));
              }}
            />
            <OrderControls
              label={`module ${mi + 1}`}
              index={mi}
              size={modules.length}
              onMove={(delta) => setModules((list) => move(list, mi, delta))}
              onRemove={() =>
                setModules((list) => list.filter((_, i) => i !== mi))
              }
            />
            {module.lessons.map((lesson, li) => (
              <fieldset key={lesson.key}>
                <legend>Bài {li + 1}</legend>
                <Input
                  id={lesson.key}
                  label="Tên bài"
                  value={lesson.title}
                  required
                  maxLength={180}
                  onChange={(event) => {
                    const title = event.target.value;
                    updateLesson(mi, li, (l) => ({ ...l, title }));
                  }}
                />
                <label className="vocab-field">
                  Giới thiệu bài
                  <textarea
                    value={lesson.body}
                    rows={3}
                    maxLength={30000}
                    onChange={(event) => {
                      const body = event.target.value;
                      updateLesson(mi, li, (l) => ({ ...l, body }));
                    }}
                  />
                </label>
                <OrderControls
                  label={`bài ${li + 1}`}
                  index={li}
                  size={module.lessons.length}
                  onMove={(delta) =>
                    update(mi, (m) => ({
                      ...m,
                      lessons: move(m.lessons, li, delta),
                    }))
                  }
                  onRemove={() =>
                    update(mi, (m) => ({
                      ...m,
                      lessons: m.lessons.filter((_, i) => i !== li),
                    }))
                  }
                />
                {lesson.activities.map((activity, ai) => {
                  const change = (value: Partial<DraftActivity>) =>
                    updateLesson(mi, li, (l) => ({
                      ...l,
                      activities: l.activities.map((a, i) =>
                        i === ai ? { ...a, ...value } : a,
                      ),
                    }));
                  return (
                    <fieldset key={activity.key}>
                      <legend>Hoạt động {ai + 1}</legend>
                      <Select
                        id={activity.key}
                        label="Loại hoạt động"
                        value={activity.kind}
                        onChange={(event) =>
                          change({
                            kind: event.target.value as DraftActivity['kind'],
                          })
                        }
                      >
                        <option value="text">Đoạn văn</option>
                        <option value="media">Audio hoặc video</option>
                        <option value="content">
                          Bài đọc, từ vựng hoặc quiz từ ngân hàng
                        </option>
                      </Select>
                      {activity.kind === 'text' ? (
                        <label className="vocab-field">
                          Nội dung văn bản
                          <textarea
                            rows={3}
                            required
                            maxLength={30000}
                            value={activity.body ?? ''}
                            onChange={(event) =>
                              change({ body: event.target.value })
                            }
                          />
                        </label>
                      ) : activity.kind === 'media' ? (
                        <Input
                          id={activity.key + '-asset'}
                          label="UUID tệp media"
                          value={activity.asset ?? ''}
                          required
                          onChange={(event) =>
                            change({ asset: event.target.value })
                          }
                        />
                      ) : (
                        <Input
                          id={activity.key + '-target'}
                          label="UUID phiên bản nội dung đã xuất bản"
                          value={activity.target ?? ''}
                          required
                          onChange={(event) =>
                            change({ target: event.target.value })
                          }
                        />
                      )}
                      <label>
                        <input
                          type="checkbox"
                          checked={activity.required}
                          onChange={(event) =>
                            change({ required: event.target.checked })
                          }
                        />{' '}
                        Bắt buộc
                      </label>
                      <OrderControls
                        label={`hoạt động ${ai + 1}`}
                        index={ai}
                        size={lesson.activities.length}
                        onMove={(delta) =>
                          updateLesson(mi, li, (l) => ({
                            ...l,
                            activities: move(l.activities, ai, delta),
                          }))
                        }
                        onRemove={() =>
                          updateLesson(mi, li, (l) => ({
                            ...l,
                            activities: l.activities.filter((_, i) => i !== ai),
                          }))
                        }
                      />
                    </fieldset>
                  );
                })}
                <Button
                  onClick={() => {
                    const key = crypto.randomUUID();
                    updateLesson(mi, li, (l) => ({
                      ...l,
                      activities: [
                        ...l.activities,
                        { key, kind: 'text', required: true },
                      ],
                    }));
                  }}
                >
                  Thêm hoạt động
                </Button>
              </fieldset>
            ))}
            <Button
              onClick={() => {
                const key = crypto.randomUUID();
                update(mi, (m) => ({
                  ...m,
                  lessons: [
                    ...m.lessons,
                    { key, title: '', body: '', activities: [] },
                  ],
                }));
              }}
            >
              Thêm bài học
            </Button>
          </fieldset>
        ))}
        <div className="learner-actions">
          <Button
            onClick={() => {
              const key = crypto.randomUUID();
              setModules((list) => [...list, { key, title: '', lessons: [] }]);
            }}
          >
            Thêm module
          </Button>
          <Button type="submit">
            {pending ? 'Đang lưu…' : 'Lưu bản nháp'}
          </Button>
        </div>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  );
}

type Operation = 'submit' | 'approve_publish' | 'reject' | 'archive';
export function CourseTransition({
  id,
  root,
  operations,
}: {
  id: string;
  root: string;
  operations: Operation[];
}) {
  const [operation, setOperation] = useState(operations[0]);
  const [message, action, pending] = useActionState(
    transitionCourse.bind(null, id, root),
    '',
  );
  const labels = {
    submit: 'Gửi duyệt',
    approve_publish: 'Duyệt và xuất bản',
    reject: 'Trả lại bản nháp',
    archive: 'Lưu trữ khóa',
  };
  const selected = operations.includes(operation) ? operation : operations[0];
  return (
    <form action={action}>
      <Select
        id="course-operation"
        name="operation"
        label="Thao tác"
        value={selected}
        onChange={(event) => setOperation(event.target.value as Operation)}
      >
        {operations.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </Select>
      {selected !== 'submit' && (
        <Input
          id="course-reason"
          name="note"
          label="Lý do"
          maxLength={500}
          required
        />
      )}
      {selected === 'archive' && (
        <label>
          <input type="checkbox" name="confirm" value="yes" required /> Xác nhận
          lưu trữ khóa học
        </label>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? 'Đang cập nhật…' : labels[selected]}
      </Button>
      <p role="status">{message}</p>
    </form>
  );
}
