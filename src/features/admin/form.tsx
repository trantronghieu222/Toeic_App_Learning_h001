'use client';

import { useActionState, type ReactNode } from 'react';
import { reportContent, updateAdmin } from './actions';
import styles from './admin.module.css';

export function AdminForm({
  op,
  target,
  submit,
  children,
}: {
  op: string;
  target?: string;
  submit: string;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(updateAdmin, { message: '' });
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="op" value={op} />
      {target && <input type="hidden" name="target" value={target} />}
      <fieldset disabled={pending}>
        {children}
        {op !== 'source' && (
          <label>
            Lý do
            <textarea name="note" required maxLength={500} />
          </label>
        )}
        {['lock', 'archive', 'archive-source'].includes(op) && (
          <label>
            <span>
              <input type="checkbox" name="confirm" value="yes" required /> Xác
              nhận thay đổi quyền truy cập
            </span>
          </label>
        )}
        <button>{pending ? 'Đang lưu…' : submit}</button>
      </fieldset>
      {state.message && (
        <p role={state.ok ? 'status' : 'alert'}>{state.message}</p>
      )}
    </form>
  );
}

export function ReportContentForm({ target }: { target: string }) {
  const [state, action, pending] = useActionState(reportContent, {
    message: '',
  });
  return (
    <details>
      <summary>Báo lỗi nội dung</summary>
      <form action={action} className={styles.form}>
        <input type="hidden" name="target" value={target} />
        <label>
          Loại lỗi
          <select name="category">
            <option value="content">Nội dung</option>
            <option value="media">Media</option>
            <option value="rights">Nguồn và giấy phép</option>
          </select>
        </label>
        <label>
          Mô tả
          <textarea name="details" required maxLength={1000} />
        </label>
        <button disabled={pending || state.ok}>
          {pending ? 'Đang gửi…' : 'Gửi báo lỗi'}
        </button>
        {state.message && (
          <p role={state.ok ? 'status' : 'alert'}>{state.message}</p>
        )}
      </form>
    </details>
  );
}
