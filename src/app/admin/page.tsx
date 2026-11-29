import Link from 'next/link';
import { requirePage } from '@/features/auth/server';
import {
  filters,
  kinds,
  labels,
  vietnamTime,
  type Metrics,
  type Query,
} from '@/features/admin/data';
import { AdminHeader, EditorLinks, ReportTable } from '@/features/admin/view';
import styles from '@/features/admin/admin.module.css';

export const metadata = { title: 'Tổng quan quản trị' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const { client } = await requirePage('admin');
  const params = filters(await searchParams);
  const [metrics, operations] = await Promise.all([
    client.rpc('admin_metrics', params),
    client.rpc('admin_operations', { kind_filter: params.kind_filter }),
  ]);
  const data = metrics.data as Metrics | null;
  const exportQuery = new URLSearchParams({
    days: String(params.days),
    bucket: params.bucket,
    kind: params.kind_filter,
  });
  return (
    <div className={styles.shell}>
      <AdminHeader section="" title="Tổng quan hệ thống" />
      <EditorLinks />
      <form className={styles.filters}>
        <label>
          Khoảng thời gian
          <select name="days" defaultValue={params.days}>
            {[7, 30, 90].map((days) => (
              <option key={days} value={days}>
                {days} ngày
              </option>
            ))}
          </select>
        </label>
        <label>
          Xu hướng
          <select name="bucket" defaultValue={params.bucket}>
            <option value="day">Ngày</option>
            <option value="week">Tuần</option>
            <option value="month">Tháng</option>
          </select>
        </label>
        <label>
          Nội dung
          <select name="kind" defaultValue={params.kind_filter}>
            {Object.entries(kinds).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button>Lọc báo cáo</button>
        {data && !metrics.error && (
          <Link href={`/api/admin/reports?${exportQuery}`}>
            Tải CSV tổng hợp
          </Link>
        )}
      </form>
      {operations.error || !operations.data ? (
        <p role="alert">
          Không thể tải dữ liệu vận hành.{' '}
          <Link href={`/admin?${exportQuery}`}>Tải lại</Link>
        </p>
      ) : (
        <section className={styles.panel}>
          <h2>Nội dung cần xử lý</h2>
          <ul className={styles.cards}>
            {Object.entries(operations.data as Record<string, number>).map(
              ([name, count]) => (
                <li key={name}>
                  <Link
                    href={
                      name === 'pending'
                        ? '/admin/content?status=in_review'
                        : name === 'news'
                          ? '/admin/content?kind=news'
                          : '/admin/reports'
                    }
                  >
                    {labels[name === 'news' ? 'rights' : name]}
                  </Link>
                  <strong>{count}</strong>
                </li>
              ),
            )}
          </ul>
        </section>
      )}
      {metrics.error || !data ? (
        <p role="alert">
          Không thể tải chỉ số.{' '}
          <Link href={`/admin?${exportQuery}`}>Tải lại</Link>
        </p>
      ) : (
        <>
          <p>
            Đồng bộ {vietnamTime.format(new Date(data.asOf))}. Kỳ báo cáo từ{' '}
            {vietnamTime.format(new Date(data.from))} đến trước{' '}
            {vietnamTime.format(new Date(data.to))} (giờ Việt Nam). Nhóm nhỏ hơn{' '}
            {data.threshold} người được bảo vệ.
          </p>
          <ul className={styles.cards}>
            {(
              [
                'totalUsers',
                'newUsers',
                'activeUsers',
                'plannedMinutes',
                'learnedWords',
                'reviewedWords',
                'courseCompletion',
              ] as const
            ).map((key) => (
              <li key={key}>
                {labels[key]}
                <strong>{data[key] ?? '—'}</strong>
              </li>
            ))}
          </ul>
          <section className={styles.panel}>
            <h2>Phân bổ hoạt động</h2>
            <ReportTable
              bars
              headers={['Hoạt động', 'Lượt']}
              rows={
                data.activity?.map((row) => [
                  labels[row.kind] ?? row.kind,
                  row.count,
                ]) ?? null
              }
            />
          </section>
          <section className={styles.panel}>
            <h2>Xu hướng học tập</h2>
            <ReportTable
              bars
              headers={['Kỳ', 'Lượt', 'Học viên']}
              rows={
                data.trend?.map((row) => [row.day, row.count, row.learners]) ??
                null
              }
            />
          </section>
          {(
            [
              ['courses', 'Theo khóa học'],
              ['parts', 'Theo Part'],
            ] as const
          ).map(([key, title]) => (
            <section key={key} className={styles.panel}>
              <h2>Hoàn thành {title.toLowerCase()}</h2>
              <ReportTable
                headers={[title, 'Tổng', 'Hoàn thành']}
                rows={
                  data[key]?.map((row) => [
                    row.label,
                    row.count,
                    row.complete,
                  ]) ?? null
                }
              />
            </section>
          ))}
        </>
      )}
    </div>
  );
}
