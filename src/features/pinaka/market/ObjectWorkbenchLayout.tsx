import type {ReactNode} from 'react';
import type {MarketObject,ObjectDefinition} from './types';

/** The same information rail stays beside the form in create, view and event modes. */
export default function ObjectWorkbenchLayout({sidebar,heading,children,footer,label}: {
  sidebar:ReactNode;heading:ReactNode;children:ReactNode;footer?:ReactNode;label:string;
}) {
  return <div className="pm-object-workbench">
    <aside className="pm-object-information" aria-label={`${label} information`}>{sidebar}</aside>
    <div className="pm-object-workbench-main">
      {heading}
      <div className="pm-object-workbench-scroll" role="region" aria-label={label}>{children}</div>
      {footer&&<div className="pm-object-footer">{footer}</div>}
    </div>
  </div>;
}

export function ObjectEventHistory({object,definition}: {object:MarketObject;definition?:ObjectDefinition}) {
  const events=object.events||[];
  return <section className="pm-information-events" aria-label="Object events">
    <h4>Events <span>{events.length}</span></h4>
    {events.length?[...events].reverse().map(event=><details key={event.id}>
      <summary>{definition?.methods.find(method=>method.id===event.method)?.label||event.method}<time>{event.eventTime.replace('T',' ')}</time></summary>
      {event.evidence&&<p>{event.evidence}</p>}
      {event.previousState.status!==event.updatedState.status&&<p>{String(event.previousState.status||'—')} → {String(event.updatedState.status||'—')}</p>}
    </details>):<p className="pm-view-muted">No events recorded.</p>}
  </section>;
}

export function ObjectInformation({object,definition}: {object:MarketObject;definition?:ObjectDefinition}) {
  const identityFields=definition?.groups.flatMap(group=>group.fields).filter(field=>field.id==='identity'||field.id===definition.card?.summaryFields[0])||[];
  return <>
    <dl className="pm-information-values">
      <div><dt>Name</dt><dd>{object.name||definition?.name}</dd></div>
      <div><dt>Timeframe</dt><dd>{object.timeframe}</dd></div>
      <div><dt>Status</dt><dd>{object.status}</dd></div>
      {object.chartTime&&<div><dt>Chart time</dt><dd>{object.chartTime.replace('T',' ')}</dd></div>}
      {identityFields.map(field=>object.properties[field.id]!==undefined&&object.properties[field.id]!==''&&<div key={field.id}><dt>{field.label}</dt><dd>{String(object.properties[field.id])}</dd></div>)}
    </dl>
    <ObjectEventHistory object={object} definition={definition}/>
  </>;
}
