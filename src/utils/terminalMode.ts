// Temporary free-navigation mode requested for the terminal UI.
// This does not bypass authentication, request validation, or server permissions.
import { canonicalPagePath } from './pageRoutes';

export const TERMINAL_UNLOCKED = true;

/** Actual terminal surfaces use dark chrome; their landing pages stay light. */
export function usesTerminalTheme(pathname: string, activePinakaSession: boolean): boolean {
  const path = canonicalPagePath(pathname);
  return /^\/products\/rudra\/terminal\/[^/]+$/.test(path)
    || path === '/products/trishul/terminal'
    || path === '/tools/backtesting/terminal'
    || (path === '/products/pinaka' && activePinakaSession);
}
