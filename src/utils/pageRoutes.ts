/** Canonical browser routes. API URLs and product permission keys are unchanged. */
export function canonicalPagePath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  const aliases: Array<[string, string]> = [
    ['/mission/pinaka', '/products/pinaka'],
    ['/mission/trishul', '/products/trishul'],
    ['/mission/amya', '/tools/backtesting'],
    ['/tools/amya', '/tools/backtesting'],
    ['/portfolio', '/products/rudra'],
    ['/products/portfolio', '/products/rudra'],
    ['/profile/history', '/tools/ledger'],
  ];
  for (const [previous, current] of aliases) {
    if (path === previous || path.startsWith(`${previous}/`)) {
      return current + path.slice(previous.length);
    }
  }
  return path;
}
