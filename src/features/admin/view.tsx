import Link from 'next/link';
import { navigation, editors } from './data';
import styles from './admin.module.css';

export function AdminHeader({
  section,
  title,
}: {
  section: string;
  title: string;
}) {
  return (
    <header className={styles.header}>
      <h1>{title}</h1>
      <nav aria-label="Khu vực quản trị">
        {navigation.map(([key, label]) => (
          <Link
            key={key}
            href={key ? `/admin/${key}` : '/admin'}
            aria-current={section === key ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function EditorLinks() {
  return (
    <nav aria-label="Công cụ biên tập" className={styles.shortcuts}>
      {editors.map(([href, label]) => (
        <Link key={href} href={href}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function Empty({ hidden = false }: { hidden?: boolean }) {
  return (
    <p>
      {hidden
        ? 'Dữ liệu được ẩn vì nhóm quá nhỏ hoặc chưa có mẫu số.'
        : 'Chưa có dữ liệu trong phạm vi này.'}
    </p>
  );
}

export function ReportTable({
  headers,
  rows,
  bars = false,
}: {
  headers: string[];
  rows: (string | number)[][] | null;
  bars?: boolean;
}) {
  if (!rows?.length) return <Empty hidden={rows === null} />;
  const max = bars ? Math.max(1, ...rows.map((row) => Number(row[1]))) : 1;
  return (
    <div
      className={styles.table}
      tabIndex={0}
      role="region"
      aria-label={headers.join(', ')}
    >
      <table>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, i) => (
                <td key={i}>
                  {cell}
                  {bars && i === 1 && (
                    <meter
                      aria-hidden="true"
                      min={0}
                      max={max}
                      value={Number(cell)}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
