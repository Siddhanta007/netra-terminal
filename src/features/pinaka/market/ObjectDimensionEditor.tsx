import { type ReactNode } from 'react';
import type { MarketObject, ObjectDefinition, PropertyField } from './types';
import ObjectWorkbenchLayout,{ObjectEventHistory} from './ObjectWorkbenchLayout';

type Props = {
  definition: ObjectDefinition;
  object: MarketObject;
  heading: ReactNode;
  footer: ReactNode;
  commonFields: ReactNode;
  sidebarFields?: ReactNode;
  rightHeading?: ReactNode;
  referenceFields?: ReactNode;
  reviewControl: ReactNode;
  onPatch: (values: Partial<MarketObject>) => void;
  renderField: (field: PropertyField, showLabel?: boolean) => ReactNode;
};

/** All dimensions share one scrollable form; object information remains alongside it. */
export default function ObjectDimensionEditor({definition,object,heading,footer,commonFields,sidebarFields,rightHeading,referenceFields,reviewControl,onPatch,renderField}: Props) {
  const fields = definition.groups.filter(group=>!group.eventLevel).flatMap(group => group.fields);
  const identity=fields.find(field=>field.id===(definition.identityField||(object.type==='zone'?'family':'identity')))||fields.find(field=>field.id===definition.card?.summaryFields[0]);
  const sidebar=<>{heading}<div className="pm-object-information-fields">{commonFields}{identity&&<div className="pm-information-identity">{identity.kind==='select'?<label>{identity.label} *<select required value={String(object.properties[identity.id]||'')} onChange={event=>onPatch({properties:{...object.properties,[identity.id]:event.target.value},observations:{...object.observations,[identity.id]:event.target.value?'OBSERVED':'UNEVALUATED'}})}><option value="">Not evaluated</option>{identity.options?.map(option=><option key={option}>{option}</option>)}</select></label>:renderField(identity)}</div>}{sidebarFields}{identity&&!identity.derived&&<label className="pm-identity-evidence-state">{identity.label} observation<select className="pm-observation-status" aria-label={`${identity.label} observation status`} value={object.observations?.[identity.id]||(object.properties[identity.id]?'OBSERVED':'UNEVALUATED')} onChange={event=>onPatch({observations:{...object.observations,[identity.id]:event.target.value}})}><option value="UNEVALUATED">Not evaluated</option><option value="OBSERVED">Observed</option><option value="NOT_APPLICABLE">Not applicable</option><option value="OBSERVED_ABSENCE">Observed absence</option></select></label>}</div></>;
  return <ObjectWorkbenchLayout sidebar={sidebar} heading={rightHeading}
      label={`${definition.name} dimensions`}>
    {referenceFields}

    <div className="pm-continuous-dimensions">{fields.filter(field=>field.id!==identity?.id).map(field=><section key={field.id} className="pm-continuous-dimension">
      {field.description&&<p className="pm-dimension-description">{field.description}</p>}
      {renderField(field)}
    </section>)}</div>
    {reviewControl}
    <ObjectEventHistory object={object} definition={definition}/>
    <div className="pm-object-form-end">
      <label className="pm-note pm-object-flow-note">Object notes / evidence<textarea rows={2} value={object.notes} placeholder="Describe what you see…" onChange={event=>onPatch({notes:event.target.value})}/></label>
      {footer}
    </div>
  </ObjectWorkbenchLayout>;
}
