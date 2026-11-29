import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      ...['courses', 'reading', 'practice', 'exams', 'results'].map(
        (section) => ({
          source: '/' + section,
          destination: '/vocabulary',
          permanent: false,
        }),
      ),
      ...[
        '/courses/:id([0-9a-fA-F-]{36})',
        '/courses/:id([0-9a-fA-F-]{36})/lessons/:lesson',
      ].map((source) => ({
        source,
        destination: '/vocabulary',
        permanent: false,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
