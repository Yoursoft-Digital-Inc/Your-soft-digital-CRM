import { CRMS, currentCrmId, isCrmId, switchCrm } from './crm';
import './crm-selector.css';

export default function CrmSelector({ disabled = false }: { disabled?: boolean }) {
  return <label className="crm-selector">
    <span className="sr-only">CRM workspace</span>
    <select aria-label="CRM workspace" value={currentCrmId} disabled={disabled} onChange={event => {
      if (isCrmId(event.target.value)) switchCrm(event.target.value);
    }}>
      {Object.entries(CRMS).map(([id, crm]) => <option value={id} key={id}>{crm.label}</option>)}
    </select>
  </label>;
}
