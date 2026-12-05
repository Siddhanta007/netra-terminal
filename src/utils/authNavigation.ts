import { canonicalPagePath } from './pageRoutes';

/** Keep sign-in returns on NETRA and never redirect back into the login page. */
export function signInDestination(pathname: string, search = '', hash = ''): string {
  const requested = pathname === '/login'
    ? new URLSearchParams(search).get('next') || '/home'
    : `${pathname}${search}${hash}`;
  try {
    const url = new URL(requested, 'https://netra.local');
    if (!requested.startsWith('/') || requested.startsWith('//') || url.origin !== 'https://netra.local') return '/home';
    const path = canonicalPagePath(url.pathname);
    if (path === '/' || path === '/login') return '/home';
    return `${path}${url.search}${url.hash}`;
  } catch {
    return '/home';
  }
}
