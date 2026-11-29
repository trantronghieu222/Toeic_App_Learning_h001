import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePage } from '@/features/auth/server';
import { safeReadingLink } from '@/features/reading/safe-link';
import {
  editors,
  filters,
  kinds,
  navigation,
  value,
  vietnamTime,
  type Query,
} from '@/features/admin/data';
import { AdminForm } from '@/features/admin/form';
import {
  AdminHeader,
  EditorLinks,
  Empty,
  ReportTable,
} from '@/features/admin/view';
import styles from '@/features/admin/admin.module.css';

type User = {
  id: string;
  display_name: string;
  suspended_at: string | null;
  roles: string[];
  scopes: string[];
};
type Content = {
  id: string;
  root: string;
  title: string;
  kind: string;
  revision: number;
  status: string;
  demo: boolean;
  needs_rights_review: boolean;
};
type Report = {
  id: string;
  category: string;
  details: string;
  status: string;
  created_at: string;
  version_id: string | null;
};
type Media = {
  id: string;
  mime: string;
  issue: string;
  bytes: number;
  rights: string;
};
type Source = {
  id: string;
  license_id: string | null;
  publisher: string;
  url: string | null;
  posted: string | null;
  updated: string | null;
  reviewed: string | null;
  author: string | null;
  rights: string;
  attribution: string;
  usage: string;
  expires: string | null;
  revision: number;
  archived: boolean;
};
type Audit = {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  reason: string | null;
  changes: unknown;
  created_at: string;
};
const statuses: Record<string, string> = {
  draft: 'Bản nháp',
  in_review: 'Chờ duyệt',
  published: 'Đã xuất bản',
  archived: 'Đã lưu trữ',
  open: 'Mới',
  resolved: 'Đã xử lý',
  dismissed: 'Đã đóng',
};
const workflows: Record<string, string> = {
  course: editors[0][0],
  question: editors[1][0],
  story: editors[2][0],
  news: editors[2][0],
  test: editors[3][0],
  score_table: editors[3][0],
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  return {
    title: navigation.find(([key]) => key === section)?.[1] ?? 'Quản trị',
  };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Query>;
}) {
  const { client, account } = await requirePage('admin');
  const [{ section }, query] = await Promise.all([params, searchParams]);
  const nav = navigation.find(([key]) => key && key === section);
  if (!nav) notFound();
  const page = Math.min(
    960,
    Math.max(0, Math.floor(Number(value(query, 'page')) || 0)),
  );
  const offset = { page_offset: page * 25 };
  const kind = filters(query).kind_filter;
  const status = value(query, 'status');
  const issuesOnly = value(query, 'media') !== 'all';
  const term = value(query, 'term').slice(0, 100);
  const actionFilter = value(query, 'action').slice(0, 100);
  const requests = {
    users: () => client.rpc('admin_users', { ...offset, term }),
    content: () =>
      client.rpc('admin_content', {
        ...offset,
        kind_filter: kind,
        status_filter: status,
      }),
    reports: () => client.rpc('admin_reports', offset),
    sources: () => client.rpc('admin_sources', offset),
    audit: () =>
      client.rpc('admin_audit', { ...offset, action_filter: actionFilter }),
  };
  const [result, media] = await Promise.all([
    requests[nav[0] as keyof typeof requests](),
    section === 'reports'
      ? client.rpc('admin_media_issues', { ...offset, issues_only: issuesOnly })
      : null,
  ]);
  const rows = (result.data ?? []) as unknown[];
  const mediaRows = (media?.data ?? []) as Media[];
  const nextParams = new URLSearchParams(
    Object.entries(query).flatMap(([key, val]) =>
      typeof val === 'string' ? [[key, val]] : [],
    ),
  );
  const pageHref = (nextPage: number) => {
    const next = new URLSearchParams(nextParams);
    next.set('page', String(nextPage));
    return `/admin/${section}?${next}`;
  };
  return (
    <div className={styles.shell}>
      <AdminHeader section={section} title={nav[1]} />
      {section === 'users' && (
        <form className={styles.filters}>
          <label>
            Tên hoặc mã tài khoản
            <input name="term" defaultValue={term} maxLength={100} />
          </label>
          <button>Tìm</button>
        </form>
      )}
      {section === 'content' && (
        <>
          <EditorLinks />
          <form className={styles.filters}>
            <label>
              Loại nội dung
              <select name="kind" defaultValue={kind}>
                {Object.entries(kinds).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trạng thái
              <select name="status" defaultValue={status}>
                <option value="">Tất cả</option>
                {['draft', 'in_review', 'published', 'archived'].map((key) => (
                  <option key={key} value={key}>
                    {statuses[key]}
                  </option>
                ))}
              </select>
            </label>
            <button>Lọc nội dung</button>
          </form>
        </>
      )}
      {section === 'audit' && (
        <form className={styles.filters}>
          <label>
            Mã hành động
            <input name="action" defaultValue={actionFilter} maxLength={100} />
          </label>
          <button>Lọc nhật ký</button>
        </form>
      )}
      {section === 'sources' && (
        <section className={styles.panel}>
          <h2>Đăng ký phiên bản nguồn và giấy phép</h2>
          <AdminForm op="source" submit="Tạo phiên bản">
            <label>
              Mã nguồn trước đó (nếu thay thế)
              <input name="previous" maxLength={36} />
            </label>
            <label>
              Nhà xuất bản
              <input name="publisher" required maxLength={180} />
            </label>
            <label>
              Tác giả
              <input name="author" maxLength={180} />
            </label>
            <label>
              URL gốc
              <input name="url" type="url" maxLength={2048} />
            </label>
            <label>
              Ngày đăng
              <input name="posted" type="date" />
            </label>
            <label>
              Ngày cập nhật
              <input name="updated" type="date" />
            </label>
            <label>
              Mã quyền sử dụng
              <input name="rights" required maxLength={180} />
            </label>
            <label>
              Ghi công
              <input name="attribution" required maxLength={500} />
            </label>
            <label>
              Phạm vi sử dụng
              <select name="usage">
                <option value="full">Toàn văn</option>
                <option value="excerpt">Trích đoạn</option>
                <option value="link_only">Chỉ liên kết</option>
              </select>
            </label>
            <label>
              Hết hạn (ngày UTC)
              <input name="expires" type="date" />
            </label>
          </AdminForm>
        </section>
      )}
      {section === 'reports' && (
        <section className={styles.panel}>
          <h2>{issuesOnly ? 'Media cần kiểm tra' : 'Danh mục media'}</h2>
          <p>
            <Link
              href={issuesOnly ? '/admin/reports?media=all' : '/admin/reports'}
            >
              {issuesOnly ? 'Xem toàn bộ media' : 'Chỉ xem media có lỗi'}
            </Link>
          </p>
          <Link href="/admin/listening">Quản lý audio Listening</Link>
          {media?.error ? (
            <p role="alert">Không thể tải danh sách media.</p>
          ) : (
            <ReportTable
              headers={[
                'Mã media',
                'Định dạng',
                'Dung lượng (KiB)',
                'Giấy phép',
                'Trạng thái',
              ]}
              rows={mediaRows.map((row) => [
                row.id,
                row.mime,
                Math.ceil(row.bytes / 1024),
                row.rights,
                {
                  bucket: 'Cấu hình kho',
                  rights: 'Hết quyền sử dụng',
                  missing: 'Thiếu tệp',
                  available: 'Có tệp trong kho',
                }[row.issue] ?? row.issue,
              ])}
            />
          )}
        </section>
      )}
      {result.error ? (
        <p role="alert">
          Không thể tải dữ liệu. <Link href={pageHref(page)}>Tải lại</Link>
        </p>
      ) : !rows.length ? (
        <Empty />
      ) : (
        <>
          {section === 'users' &&
            (rows as User[]).map((user) => (
              <section className={styles.panel} key={user.id}>
                <h2>{user.display_name}</h2>
                <p>{user.id}</p>
                <p>
                  {user.suspended_at ? 'Đã khóa' : 'Đang hoạt động'} · Vai trò{' '}
                  {user.roles.join(', ')} · Phạm vi{' '}
                  {user.scopes.join(', ') || 'chưa cấp'}
                </p>
                {user.id !== account.id && (
                  <details>
                    <summary>Thay đổi quyền truy cập</summary>
                    <AdminForm op="role" target={user.id} submit="Lưu vai trò">
                      <label>
                        Vai trò
                        <select name="subject">
                          <option value="editor">Editor</option>
                          <option value="reviewer">Reviewer</option>
                          <option value="admin">Admin</option>
                        </select>
                      </label>
                      <label>
                        Thao tác
                        <select name="enabled">
                          <option value="true">Cấp</option>
                          <option value="false">Thu hồi</option>
                        </select>
                      </label>
                    </AdminForm>
                    <AdminForm op="scope" target={user.id} submit="Lưu phạm vi">
                      <label>
                        Phạm vi nội dung
                        <select name="subject">
                          {[
                            'course',
                            'word',
                            'question',
                            'story',
                            'news',
                            'test',
                            'score_table',
                            'passage',
                          ].map((key) => (
                            <option key={key}>{key}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Thao tác
                        <select name="enabled">
                          <option value="true">Cấp</option>
                          <option value="false">Thu hồi</option>
                        </select>
                      </label>
                    </AdminForm>
                    <AdminForm
                      op="lock"
                      target={user.id}
                      submit={user.suspended_at ? 'Mở khóa' : 'Khóa tài khoản'}
                    >
                      <input
                        type="hidden"
                        name="enabled"
                        value={String(!user.suspended_at)}
                      />
                    </AdminForm>
                  </details>
                )}
              </section>
            ))}
          {section === 'content' &&
            (rows as Content[]).map((row) => {
              const workflow = workflows[row.kind];
              const href =
                workflow &&
                (row.kind === 'test' || row.kind === 'score_table'
                  ? workflow
                  : `${workflow}/${row.id}`);
              return (
                <section className={styles.panel} key={row.id}>
                  <h2>{row.title}</h2>
                  <p>
                    {kinds[row.kind as keyof typeof kinds] ?? row.kind} · Phiên
                    bản {row.revision} · {statuses[row.status] ?? row.status}
                    {row.demo && ' · Minh họa'}
                    {row.needs_rights_review && ' · Cần rà soát nguồn và quyền'}
                  </p>
                  {href && row.status !== 'archived' && (
                    <Link href={href}>Mở công cụ biên tập</Link>
                  )}
                  {row.status === 'draft' &&
                    [
                      'word',
                      'story',
                      'news',
                      'question',
                      'passage',
                      'score_table',
                    ].includes(row.kind) && (
                      <details>
                        <summary>Gắn giấy phép</summary>
                        <AdminForm
                          op="license"
                          target={row.id}
                          submit="Gắn giấy phép"
                        >
                          <label>
                            Mã giấy phép
                            <input name="license" required maxLength={36} />
                          </label>
                        </AdminForm>
                      </details>
                    )}
                  {row.status !== 'archived' && (
                    <details>
                      <summary>Lưu trữ nội dung</summary>
                      <AdminForm
                        op="archive"
                        target={row.root}
                        submit="Lưu trữ toàn bộ phiên bản"
                      />
                    </details>
                  )}
                </section>
              );
            })}
          {section === 'reports' &&
            (rows as Report[]).map((row) => (
              <section className={styles.panel} key={row.id}>
                <h2>
                  {row.category} ·{' '}
                  {row.status === 'in_review'
                    ? 'Đang xử lý'
                    : statuses[row.status]}
                </h2>
                <p>{row.details}</p>
                <p>
                  {vietnamTime.format(new Date(row.created_at))} ·{' '}
                  {row.version_id}
                </p>
                <details>
                  <summary>Cập nhật xử lý</summary>
                  <AdminForm
                    op="report"
                    target={row.id}
                    submit="Lưu trạng thái"
                  >
                    <label>
                      Trạng thái
                      <select name="status" defaultValue={row.status}>
                        {['open', 'in_review', 'resolved', 'dismissed'].map(
                          (key) => (
                            <option key={key} value={key}>
                              {statuses[key]}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </AdminForm>
                </details>
              </section>
            ))}
          {section === 'sources' &&
            (rows as Source[]).map((row) => (
              <section
                className={styles.panel}
                key={`${row.id}:${row.license_id}`}
              >
                <h2>
                  {row.publisher} · Phiên bản {row.revision}
                </h2>
                <p>
                  {row.author} · {row.rights} · {row.attribution} · {row.usage}
                </p>
                {safeReadingLink(row.url) && (
                  <a href={safeReadingLink(row.url)!} rel="noreferrer">
                    Xem nguồn gốc
                  </a>
                )}
                <p>
                  Ngày đăng {row.posted ?? 'chưa có'} · Cập nhật{' '}
                  {row.updated ?? 'chưa có'} · Rà soát{' '}
                  {row.reviewed ?? 'chưa có'}
                </p>
                <p>
                  Mã nguồn {row.id} · Mã giấy phép{' '}
                  {row.license_id ?? 'chưa cấp'}
                </p>
                <p>
                  Hết hạn{' '}
                  {row.expires
                    ? vietnamTime.format(new Date(row.expires))
                    : 'chưa có ngày'}
                </p>
                {row.archived ? (
                  <p>Đã lưu trữ</p>
                ) : (
                  <details>
                    <summary>Lưu trữ nguồn</summary>
                    <AdminForm
                      op="archive-source"
                      target={row.id}
                      submit="Lưu trữ nguồn"
                    />
                  </details>
                )}
              </section>
            ))}
          {section === 'audit' &&
            (rows as Audit[]).map((row) => (
              <section className={styles.panel} key={row.id}>
                <h2>{row.action}</h2>
                <p>
                  {vietnamTime.format(new Date(row.created_at))} ·{' '}
                  {row.entity_type} {row.entity_id} ·{' '}
                  {row.actor_id ?? 'Hệ thống'}
                </p>
                {row.reason && <p>{row.reason}</p>}
                <details>
                  <summary>Chi tiết thay đổi</summary>
                  <pre>{JSON.stringify(row.changes, null, 2)}</pre>
                </details>
              </section>
            ))}
        </>
      )}
      <nav aria-label="Phân trang" className={styles.pagination}>
        {page > 0 && <Link href={pageHref(page - 1)}>Trang trước</Link>}
        <span>Trang {page + 1}</span>
        {page < 960 && (rows.length === 25 || mediaRows.length === 25) && (
          <Link href={pageHref(page + 1)}>Trang tiếp</Link>
        )}
      </nav>
    </div>
  );
}
