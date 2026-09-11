import { Building2, ChevronDown } from 'lucide-react';
import { CRMS, currentCrm, currentCrmId, isCrmId, switchCrm } from './crm';
import './crm-selector.css';

export default function CrmSelector({ disabled = false }: { disabled?: boolean }) {
  return <label className="workspace-label crm-selector">
    <span className="workspace-avatar" aria-hidden="true"><Building2 size={17} /></span>
    <span className="crm-selector-copy" aria-hidden="true"><strong>{currentCrm.label}</strong><span>Platform administration</span></span>
    <ChevronDown className="crm-selector-chevron" size={15} aria-hidden="true" />
    <select aria-label="CRM workspace" title={`Switch CRM: ${currentCrm.label}`} value={currentCrmId} disabled={disabled} onChange={event => {
      if (isCrmId(event.target.value)) switchCrm(event.target.value);
    }}>
      {Object.entries(CRMS).map(([id, crm]) => <option value={id} key={id}>{crm.label}</option>)}
    </select>
  </label>;
}
