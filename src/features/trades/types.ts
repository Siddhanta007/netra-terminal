// Model-neutral trade-card domain types.

import type { WeaponPrediction } from '@/types';

export interface AddEntry    { id: number; executionId?: string; price: number; stop: number; qty: number; cost: number; date?: string; time: string; assetEntry?: string; assetStop?: string; }
export interface PartialExit { id: number; executionId?: string; cost?: number; qty: number; price: number; date?: string; time: string; assetExit?: string; exitType?: string; }

/**
 * One position and its entry/add/exit lifecycle. Each saved exit creates a
 * separate realised trade in the shared ledger; this card remains the position.
 */
export interface TradeCard {
  id: string;
  date: string;
  sequence: number;
  draftSavedAt?: string | null;
  committedAt?: string | null;
  dbId: string | null;
  positionId?: string;
  positionRevision?: number;
  learningId?: string | null;
  side: 'BUY' | 'SELL';
  executionMode?: 'LIVE' | 'BACKTEST' | 'PAPER';
  strategy?: { strategy_id: string; version: string; name?: string };
  setupId?: string;
  setupPlanSnapshot?: {
    values: Partial<Pick<TradeCard, 'underlyingAsset' | 'setupSpotPrice' | 'instrumentKind' | 'assetSuffix' | 'side' | 'entry' | 'sl' | 't1'>>;
    rules: string;
    targetSourceId?: string;
  };
  entryExecutionId?: string;
  exitExecutionId?: string;
  exitCost?: string;
  instrumentKind?: 'CONTRACT' | 'UNDERLYING';
  weapon: string;        // entry-model id this trade was fired under (or 'MANUAL')
  weaponThought: string; // trader's read, written BEFORE asking Maya for a model
  weaponNote: string;    // custom entry strategy when weapon = MANUAL
  weaponPrediction: WeaponPrediction | null;  // Maya's suggestion FOR THIS trade (per-card, not shared)
  underlyingAsset?: string;
  setupSpotPrice?: string;
  underlyingEntry?: string;
  underlyingExit?: string;
  assetSuffix: string;
  entry: string; sl: string; slManual: boolean;
  entryLocked?: boolean;
  qty: string; cost: string;
  t1: string; t2: string; t3: string; t4: string;
  addEntries: AddEntry[];
  partialExits: PartialExit[];
  beTriggered: boolean;
  notes: string;
  exitPrice: string;
  entryTime: string;
  exitDate?: string;
  exitTime: string;
  closed: boolean;
  tradeStatus: string;
  exitType: string;
  weaponSelections?: Record<string, string>;
}
