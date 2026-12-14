import type { MarketGraph, MarketRelationship } from './types';

export type CanvasTrace = { objects: Set<string>; edges: Set<string> };
export const MAX_MAYA_CARDS = 30;

export function canvasEndpoints(edge: MarketRelationship): [string, string] {
  return edge.type === 'uses_strategy' ? [edge.targetId, edge.sourceId] : [edge.sourceId, edge.targetId];
}

export function selectedCardTrace(graph: MarketGraph, ids: Iterable<string>): CanvasTrace {
  const objects = new Set(ids);
  const edges = new Set(graph.relationships
    .filter(edge => objects.has(edge.sourceId) && objects.has(edge.targetId))
    .map(edge => edge.id));
  return { objects, edges };
}

export type CanvasPoint = { x: number; y: number };
export type CanvasRect = CanvasPoint & { width: number; height: number };

export function selectionBounds(start: CanvasPoint, end: CanvasPoint): CanvasRect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(start.x - end.x),
    height: Math.abs(start.y - end.y),
  };
}

export function intersectsSelection(selection: CanvasRect, card: CanvasRect): boolean {
  return card.x < selection.x + selection.width && card.x + card.width > selection.x &&
    card.y < selection.y + selection.height && card.y + card.height > selection.y;
}
