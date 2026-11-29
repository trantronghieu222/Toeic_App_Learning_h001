import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { settings } from '@/features/auth/config';
export async function proxy(request: NextRequest) {
  const { url, key } = settings();
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items, headers) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {}))
          response.headers.set(name, value);
      },
    },
  });
  await client.auth.getUser();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = {
  matcher: [
    '/dashboard/:path*',
    '/search',
    '/vocabulary/:path*',
    '/reading/:path*',
    '/courses/:path*',
    '/practice/:path*',
    '/exams/:path*',
    '/admin/:path*',
    '/profile/:path*',
    '/notifications/:path*',
    '/study-plan/:path*',
    '/results/:path*',
    '/reset',
    // The upload handler verifies admin and bounds the stream itself. Proxy
    // would otherwise truncate multipart requests at its default 10 MiB.
    '/api/((?!admin/listening$|health/).*)',
  ],
};
