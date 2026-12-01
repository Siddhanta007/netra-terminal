interface MayaReply {
  heading: string;
  text: string;
  confidence?: number | string;
  band?: string;
}

interface MayaReplyStreamProps {
  replies: MayaReply[];
  trace?: Array<{ agent: string; content: unknown }>;
}

function readable(content: unknown): string {
  if (Array.isArray(content)) {
    return content.map(item => readable(item)).filter(Boolean).join('\n');
  }
  if (content && typeof content === 'object') {
    if ('text' in content) return String((content as { text?: unknown }).text || '');
    if ('content' in content) return readable((content as { content?: unknown }).content);
  }
  return String(content || '');
}

export default function MayaReplyStream({ replies, trace = [] }: MayaReplyStreamProps) {
  return (
    <div className="maya-reply-stream">
      {replies.filter(reply => reply.text.trim()).map((reply, index) => (
        <section className="maya-reply" key={`${reply.heading}-${index}`}>
          <div className="maya-reply-heading">
            <strong>{reply.heading}</strong>
            <span />
            {reply.confidence !== undefined && reply.confidence !== '' && <b>{reply.confidence}%</b>}
            {reply.band && <em>{reply.band}</em>}
          </div>
          <p>{reply.text}</p>
        </section>
      ))}

      {trace.length > 0 && (
        <section className="maya-reply-trace">
          <div className="maya-reply-trace-title">Agent Trace · {trace.length} Steps</div>
          {trace.map((step, index) => (
            <article key={`${step.agent}-${index}`}>
              <strong>{String(step.agent || `Step ${index + 1}`)}</strong>
              <p>{readable(step.content)}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
