import { API_BASE } from '@/utils/constants';
import type { TradeCard } from './types';

/** The terminal card is a position; the server materialises one trade per exit. */
export async function saveTerminalPosition(
  card: TradeCard,
  terminalSessionId: string | null,
  asset: string,
  getAuthHeaders: (headers?: Record<string, string>) => Record<string, string>,
): Promise<{ positionId: string; positionRevision: number; closed: boolean }> {
  if (!terminalSessionId) throw new Error('Save the terminal session before saving a position');
  const response = await fetch(`${API_BASE}/api/ledger/terminal-position`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      terminal_session_id: terminalSessionId,
      client_position_id: card.id,
      expected_revision: card.positionRevision || null,
      card: { ...card, asset },
    }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(typeof error.detail === 'string' ? error.detail : `Position save failed (${response.status})`);
  }
  const position = await response.json();
  return { positionId: position.id, positionRevision: position.revision, closed: position.state.status === 'CLOSED' };
}
