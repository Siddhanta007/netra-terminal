import { useNetra } from '@/context/NetraContext';
import { useMarketMap } from './MarketMapContext';

export default function PositionPathButton({ objectId, onTrace }: { objectId: string; onTrace: () => void }) {
  const { operate, setPositionTrace, busy, saving } = useMarketMap();
  const { showToast } = useNetra();

  const trace = async () => {
    const result = await operate({ action: 'evaluate_position_path', objectId });
    if (!result) return;
    if (!result.path) {
      showToast('Connect a Setup to this Position to trace its path.', 'error');
      return;
    }
    setPositionTrace({
      objects: new Set(result.path.objects.map(object => object.id)),
      edges: new Set(result.path.relationships.map(edge => edge.id)),
    });
    onTrace();
  };

  return <button type="button" className="pm-button" disabled={busy || saving} onClick={() => void trace()}>
    Trace Position Path
  </button>;
}
