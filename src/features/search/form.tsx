'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Input, LoadingState } from '@/shared/ui';
import { hitHref, searchQuery, type Results, type Search } from './data';
import styles from './search.module.css';

export function SearchForm({
  initialSearch,
  initialResults,
}: {
  initialSearch: Search;
  initialResults: Results | null;
}) {
  const [input, setInput] = useState(initialSearch.q);
  const [request, setRequest] = useState<{
    search: Search;
    delay: number;
  } | null>(null);
  const [completed, setCompleted] = useState<{
    request: typeof request;
    result: Results | null;
    denied?: boolean;
  }>({
    request: null,
    result: initialResults,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const search = request?.search ?? initialSearch;
  const busy = request !== completed.request && search.q.length >= 2;
  const result = request === completed.request ? completed.result : null;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { search, delay } = request;
    const timer = window.setTimeout(async () => {
      const query = searchQuery(search);
      window.history.replaceState(null, '', '/search' + query);
      if (search.q.length < 2) {
        setCompleted({ request, result: { hits: [], more: false } });
        return;
      }
      try {
        const response = await fetch('/api/search' + query, {
          signal: controller.signal,
        });
        const result = response.ok
          ? ((await response.json()) as Results)
          : null;
        if (!controller.signal.aborted)
          setCompleted({
            request,
            result,
            denied: response.status === 401 || response.status === 403,
          });
      } catch {
        if (!controller.signal.aborted) setCompleted({ request, result: null });
      }
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [request]);

  function run(q: string, delay = 0, page = 1) {
    setRequest({ search: { q: q.trim(), page }, delay });
  }

  return (
    <div className={styles.search}>
      <form
        role="search"
        aria-label="Tìm trong TOEIC Flow"
        action="/search"
        method="get"
        className={styles.filters}
        onSubmit={(event) => {
          event.preventDefault();
          run(input);
        }}
      >
        <Input
          id="global-search"
          name="q"
          type="search"
          label="Từ khóa"
          value={input}
          maxLength={100}
          autoComplete="off"
          aria-describedby="search-help"
          onChange={(event) => {
            setInput(event.target.value);
            run(event.target.value, 350);
          }}
        />
        <Button type="submit">Tìm kiếm</Button>
      </form>
      <p className={styles.muted} id="search-help">
        Nhập ít nhất 2 ký tự. Bạn có thể gõ tiếng Việt có dấu hoặc không dấu.
      </p>
      <section aria-labelledby="search-results">
        <h2 id="search-results" ref={heading} tabIndex={-1}>
          Kết quả tìm kiếm
        </h2>
        {search.q.length < 2 ? (
          <p role="status">Nhập từ khóa để bắt đầu.</p>
        ) : busy ? (
          <LoadingState message="Đang tìm nội dung…" />
        ) : !result ? (
          <div>
            <p role="alert">
              {completed.denied
                ? 'Phiên đăng nhập không còn quyền tìm kiếm.'
                : 'Không thể tải kết quả.'}
            </p>
            {completed.denied ? (
              <Link href="/login">Đến trang đăng nhập</Link>
            ) : (
              <Button
                onClick={() => {
                  run(search.q, 0, search.page);
                  heading.current?.focus();
                }}
              >
                Thử lại
              </Button>
            )}
          </div>
        ) : (
          <>
            <p role="status">
              Trang {search.page} ·{' '}
              {result.hits.length
                ? `${result.hits.length} kết quả trên trang`
                : 'Không tìm thấy kết quả'}
            </p>
            {!!result.hits.length && (
              <ul className={styles.results}>
                {result.hits.map((hit) => (
                  <li key={hit.id}>
                    <h3>
                      <Link href={hitHref(hit)}>{hit.title}</Link>
                    </h3>
                    {hit.demo && <Badge>Minh họa</Badge>}
                    {hit.description && <p>{hit.description}</p>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {!busy && result && (search.page > 1 || result.more) && (
          <nav className={styles.pages} aria-label="Phân trang kết quả">
            {[
              {
                page: search.page - 1,
                text: 'Trang trước',
                visible: search.page > 1,
              },
              {
                page: search.page + 1,
                text: 'Trang tiếp',
                visible: result.more,
              },
            ]
              .filter((item) => item.visible)
              .map((item) => (
                <Link
                  key={item.text}
                  href={'/search' + searchQuery({ ...search, page: item.page })}
                  onNavigate={(event) => {
                    event.preventDefault();
                    run(search.q, 0, item.page);
                    heading.current?.focus();
                  }}
                >
                  {item.text}
                </Link>
              ))}
          </nav>
        )}
      </section>
    </div>
  );
}
