export default function ProjectedMoveSwitch({checked,onChange}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return <label className="pm-projected-move">
    <span>Projected Move</span>
    <span className="pm-projected-move-control">
      <span aria-hidden="true">No</span>
      <input type="checkbox" role="switch" aria-label="Projected Move" checked={checked}
        onChange={event=>onChange(event.target.checked)}/>
      <span aria-hidden="true">Yes</span>
    </span>
  </label>;
}
