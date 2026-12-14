import type { ReactNode } from 'react';
import './pinaka-terminal-header.css';

type Props = {
  canvasWidth: number;
  mayaVisible: boolean;
  onToggleMaya: () => void;
  toolbarRef: (element: HTMLDivElement | null) => void;
  mayaControlsRef: (element: HTMLDivElement | null) => void;
  asset: string;
  identity: string;
  editable: boolean;
  renaming: 'asset' | 'trade' | null;
  renameValue: string;
  onRename: (field: 'asset' | 'trade') => void;
  onRenameValue: (value: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  stats: Array<[string, string | number]>;
  onCut: () => void;
  cutting: boolean;
};
function HeaderIcon({children}: {children: ReactNode}) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}
export default function PinakaTerminalHeader(props: Props) {
  const field=(kind:'asset'|'trade',label:string,value:string)=><div className={`pk-header-identity is-${kind}`}>
    <span>{label}</span>
    {props.renaming===kind?<input autoFocus aria-label={kind==='asset'?'Edit asset name':'Edit trade identity'} value={props.renameValue} onChange={event=>props.onRenameValue(event.target.value)} onBlur={props.onCommitRename} onKeyDown={event=>{if(event.key==='Enter')props.onCommitRename();if(event.key==='Escape')props.onCancelRename();}}/>:<button type="button" disabled={!props.editable} aria-label={kind==='asset'?'Edit asset name':'Edit trade identity'} title={`${kind==='asset'?'Edit asset':'Edit identity'}: ${value}`} onClick={()=>props.onRename(kind)}><strong>{value}</strong><HeaderIcon><path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m13 6 5 5"/></HeaderIcon></button>}
  </div>;
  return <div className={`pk-terminal-header${props.mayaVisible?'':' is-maya-hidden'}`} style={{gridTemplateColumns:props.mayaVisible?`${props.canvasWidth}% 1px minmax(0, 1fr)`:'minmax(0, 1fr) 0px 0px'}} role="group" aria-label="Netra Terminal controls">
    <div className="pk-header-canvas">
    <strong className="pk-header-brand" title="Netra Terminal">Terminal</strong>
    <div className="pk-header-identities">{field('asset','Asset',props.asset)}{field('trade','Identity',props.identity)}</div>
    <div ref={props.toolbarRef} className="pk-header-tools pinaka-market-workspace pm-canvas-workspace"/>
    <div className="pk-header-utilities">
    <details className="terminal-session-stats pk-header-stats" onKeyDown={event=>{if(event.key==='Escape')event.currentTarget.open=false;}}><summary title="Session statistics" aria-label="Session statistics"><HeaderIcon><path d="M5 20V10M12 20V4M19 20v-7"/></HeaderIcon></summary><dl>{props.stats.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
    <button type="button" className="pk-header-icon pk-header-cut" aria-label="Cut" title="Close terminal" onClick={props.onCut} disabled={props.cutting}><HeaderIcon><path d="m6 6 12 12M18 6 6 18"/></HeaderIcon></button>
    <button type="button" className="pk-header-maya-toggle" aria-label={props.mayaVisible?'Hide Maya':'Show Maya'} title={props.mayaVisible?'Hide Maya':'Show Maya'} aria-expanded={props.mayaVisible} aria-controls="pinaka-maya-panel" onClick={props.onToggleMaya}><span>Maya</span><span aria-hidden="true">✦</span></button>
    </div>
    </div>
    <div className="pk-header-divider" aria-hidden="true" hidden={!props.mayaVisible}/>
    <div className="pk-header-maya" aria-label="Maya controls" hidden={!props.mayaVisible}>
      <strong className="pk-header-maya-title"><span aria-hidden="true">✦</span>Maya</strong>
      <div ref={props.mayaControlsRef} className="pk-header-maya-actions"/>
    </div>
  </div>;
}
