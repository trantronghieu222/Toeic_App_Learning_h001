'use server';

import { revalidatePath } from 'next/cache';
import { access } from '@/features/auth/server';
import { uuid } from '@/features/learner/data';

export type State = { message: string; ok?: boolean };

export async function updateAdmin(_: State, form: FormData): Promise<State> {
  const auth = await access('admin');
  if (auth.status !== 200)
    return { message: 'Bạn không có quyền thực hiện thao tác này.' };
  const get = (name: string) => String(form.get(name) ?? '').trim();
  const op = get('op');
  const target = get('target');
  const note = get('note');
  const action = (() => {
    if (op === 'source') {
      const previous = get('previous');
      if (previous && !uuid.test(previous)) return;
      return [
        'admin_save_source',
        {
          payload: Object.fromEntries(
            [
              'publisher',
              'author',
              'url',
              'rights',
              'attribution',
              'usage',
              'posted',
              'updated',
              'expires',
            ].map((key) => [key, get(key)]),
          ),
          previous: previous || null,
        },
      ] as const;
    }
    if (!uuid.test(target) || !note || note.length > 500) return;
    if (
      ['lock', 'archive', 'archive-source'].includes(op) &&
      get('confirm') !== 'yes'
    )
      return;
    switch (op) {
      case 'role':
      case 'scope':
      case 'lock':
        return [
          'admin_access_change',
          {
            target,
            note,
            operation: op,
            subject: get('subject'),
            enabled: get('enabled') === 'true',
          },
        ] as const;
      case 'archive':
        return ['archive_content', { target, reason: note }] as const;
      case 'report':
        return [
          'admin_update_report',
          { target, new_status: get('status'), note },
        ] as const;
      case 'archive-source':
        return ['admin_archive_source', { target, note }] as const;
      case 'license':
        if (uuid.test(get('license')))
          return [
            'admin_attach_license',
            { target, license: get('license'), note },
          ] as const;
    }
  })();
  if (!action)
    return { message: 'Kiểm tra mã, lý do và xác nhận trước khi lưu.' };
  const { error } = await auth.client.rpc(action[0], action[1]);
  if (error)
    return {
      message:
        'Không lưu được thay đổi. Kiểm tra dữ liệu, quyền và trạng thái bản ghi rồi thử lại.',
    };
  revalidatePath('/admin', 'layout');
  return { message: 'Đã ghi nhận thay đổi.', ok: true };
}

export async function reportContent(_: State, form: FormData): Promise<State> {
  const auth = await access();
  if (auth.status !== 200)
    return { message: 'Vui lòng đăng nhập để gửi báo lỗi.' };
  const target = String(form.get('target') ?? '');
  const category_text = String(form.get('category') ?? '');
  const details_text = String(form.get('details') ?? '').trim();
  if (
    !uuid.test(target) ||
    !details_text ||
    details_text.length < 5 ||
    details_text.length > 1000
  )
    return { message: 'Vui lòng kiểm tra nội dung báo lỗi.' };
  const { error } = await auth.client.rpc('report_content', {
    target,
    category_text,
    details_text,
  });
  if (error?.code === 'PT429')
    return { message: 'Bạn đã đạt giới hạn báo lỗi trong 24 giờ.' };
  if (error) return { message: 'Không gửi được báo lỗi. Hãy thử lại sau.' };
  return { message: 'Đã gửi báo lỗi.', ok: true };
}
