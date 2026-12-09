import { type ReactNode } from 'react';
import type { MarketObject, ObjectDefinition, PropertyField } from './types';
import ObjectWorkbenchLayout from './ObjectWorkbenchLayout';
import ProjectedMoveSwitch from './ProjectedMoveSwitch';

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
  const propertyGroups = definition.groups.filter(group=>!group.eventLevel && !group.legacy);
  const fields = propertyGroups.filter(group=>!group.sidebar && !group.evidence).flatMap(group=>group.fields);
  const sidebarProperties = propertyGroups.filter(group=>group.sidebar).flatMap(group=>group.fields);
  const evidence = propertyGroups.filter(group=>group.evidence).flatMap(group=>group.fields);
  const labelField = (field: PropertyField, index: number) => definition.editor?.numbered && (!field.derived || field.kind === 'lifecycleStage' || field.kind === 'moveRelationship' || field.kind === 'structureRelationship')
    ? {...field, label: `${index + 1}. ${field.label}`}
    : field;
  const hideObservationStatus = definition.editor?.numbered || definition.editor?.hideObservationStatus;
  const identity=definition.editor?.identityInSidebar===false ? undefined : fields.find(field=>field.id===(definition.identityField||(object.type==='zone'?'family':'identity')))||fields.find(field=>field.id===definition.card?.summaryFields[0]);
  const sidebar=<>{heading}<div className="pm-object-information-fields">{commonFields}{identity&&<div className="pm-information-identity">{identity.kind==='select'?<label>{labelField(identity, fields.indexOf(identity)).label} *<select required value={String(object.properties[identity.id]||'')} onChange={event=>onPatch({properties:{...object.properties,[identity.id]:event.target.value},observations:{...object.observations,[identity.id]:event.target.value?'OBSERVED':'UNEVALUATED'}})}><option value="">{hideObservationStatus ? `Choose ${identity.label.toLowerCase()}` : 'Not evaluated'}</option>{identity.options?.map(option=><option key={option}>{option}</option>)}</select></label>:renderField(labelField(identity, fields.indexOf(identity)))}</div>}{sidebarFields}{sidebarProperties.map(field=>renderField(field))}{identity&&!identity.derived&&!hideObservationStatus&&<label className="pm-identity-evidence-state">{identity.label} observation<select className="pm-observation-status" aria-label={`${identity.label} observation status`} value={object.observations?.[identity.id]||(object.properties[identity.id]?'OBSERVED':'UNEVALUATED')} onChange={event=>onPatch({observations:{...object.observations,[identity.id]:event.target.value}})}><option value="UNEVALUATED">Not evaluated</option><option value="OBSERVED">Observed</option><option value="NOT_APPLICABLE">Not applicable</option><option value="OBSERVED_ABSENCE">Observed absence</option></select></label>}<ProjectedMoveSwitch checked={!!object.hypothetical} onChange={hypothetical=>onPatch({hypothetical})}/></div></>;
  const inlineFields = fields.filter(field=>definition.editor?.inlineFieldIds?.includes(field.id));
  const dimension = (field: PropertyField) => <>
    {field.description&&<p className="pm-dimension-description">{field.description}</p>}
    {renderField(labelField(field, fields.indexOf(field)))}
  </>;
  return <ObjectWorkbenchLayout sidebar={sidebar} heading={rightHeading}
      label={`${definition.name} dimensions`}>
    {referenceFields}

    <div className="pm-continuous-dimensions">{fields.map(field=>{
      if(field.id===identity?.id)return null;
      if(inlineFields.includes(field))return field===inlineFields[0]&&<section key={field.id} className="pm-continuous-dimension pm-dimension-fields-row">
        {inlineFields.map(item=><div key={item.id}>{dimension(item)}</div>)}
      </section>;
      return <section key={field.id} className="pm-continuous-dimension">{dimension(field)}</section>;
    })}</div>
    {evidence.length>0&&<details className="pm-view-section">
      <summary>Supporting measurements</summary>
      {evidence.map(field=>renderField(field))}
    </details>}
    {reviewControl}
    <div className="pm-object-form-end">
      <label className="pm-note pm-object-flow-note">Object notes / evidence<textarea rows={2} value={object.notes} placeholder="Describe what you see…" onChange={event=>onPatch({notes:event.target.value})}/></label>
      {footer}
    </div>
  </ObjectWorkbenchLayout>;
}
