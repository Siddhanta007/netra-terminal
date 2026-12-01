import { useNetra } from '@/context/NetraContext';
import AnalystHypothesisInput from '@/components/Templates/AnalystHypothesisInput';

export default function OperatorHypothesisInput({ phase }: { phase: 'context' | 'regime' | 'environment' }) {
  const { notes, setNotes, isGeneratingH1, isGeneratingRegime, isEvaluating } = useNetra();
  const isContext = phase === 'context';
  const isRegime = phase === 'regime';
  const field = isContext ? 'htfStructure' : isRegime ? 'marketRegime' : 'marketPulse';
  return <div className="operator-initial-hypotheses">
    <section className="maya-flow-section maya-flow-input">
      <div className="maya-flow-section-heading">
        <strong>Initial Hypothesis</strong>
      </div>
      <AnalystHypothesisInput
        title={isContext ? 'Structural Context Hypothesis' : isRegime ? 'Regime Hypothesis' : 'Environment Hypothesis'}
        value={notes[field] || ''}
        onChange={value => setNotes({ ...notes, [field]: value })}
        disabled={isContext ? isGeneratingH1 : isRegime ? isGeneratingRegime : isEvaluating}
        placeholder={isContext ? 'State your directional-context hypothesis, expected path, and invalidation…' : isRegime ? 'State the active HTF/MTF regime, controlling condition, and transition risk…' : 'State the expected environment, interaction resolution, and invalidation…'}
      />
    </section>
  </div>;
}
