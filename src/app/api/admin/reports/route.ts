import { access } from '@/features/auth/server';
import { filters, labels, type Metrics } from '@/features/admin/data';

function csvCell(value: string | number | null) {
  const text = String(value ?? '');
  const safe =
    /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const auth = await access('admin');
  if (auth.status !== 200) return new Response(null, { status: auth.status });
  const params = filters(Object.fromEntries(new URL(request.url).searchParams));
  const { data, error } = await auth.client.rpc('admin_metrics', params);
  if (error || !data) return new Response(null, { status: 503 });
  const report = data as Metrics;
  const rows: (string | number | null)[][] = [
    ['Nhóm', 'Chỉ số', 'Giá trị', 'Hoàn thành hoặc số học viên'],
    ['Thời gian', 'Đồng bộ', report.asOf],
    ['Thời gian', 'Từ', report.from],
    ['Thời gian', 'Đến trước', report.to],
    ['Bộ lọc', 'Nội dung', params.kind_filter],
    ['Bộ lọc', 'Kỳ', params.bucket],
  ];
  for (const key of [
    'totalUsers',
    'newUsers',
    'activeUsers',
    'plannedMinutes',
    'learnedWords',
    'reviewedWords',
    'courseCompletion',
  ] as const) {
    rows.push(['Tổng quan', labels[key], report[key]]);
  }
  for (const row of report.activity ?? [])
    rows.push(['Hoạt động', labels[row.kind] ?? row.kind, row.count]);
  for (const row of report.trend ?? [])
    rows.push(['Xu hướng', row.day, row.count, row.learners]);
  for (const row of report.courses ?? [])
    rows.push(['Khóa học', row.label, row.count, row.complete]);
  for (const row of report.parts ?? [])
    rows.push(['Part', row.label, row.count, row.complete]);
  return new Response(
    '\uFEFF' +
      rows
        .map((row) =>
          [row[0], row[1], row[2], row[3] ?? null].map(csvCell).join(','),
        )
        .join('\r\n'),
    {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="toeic-flow-report.csv"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
