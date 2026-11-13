import React from 'react';
import { format } from 'date-fns';
import { Employee } from './types';
import {
  getEmployeeStatusConfig,
  getEmploymentTypeConfig,
  getInitials,
} from './utils';

interface EmployeeCardProps {
  employee: Employee;
  onView?: (employee: Employee) => void;
  onEdit?: (employee: Employee) => void;
  onDelete?: (employee: Employee) => void;
  index?: number;
}

export const EmployeeCard: React.FC<EmployeeCardProps> = ({
  employee,
  onView,
  onEdit,
  onDelete,
}) => {
  const [isActionsOpen, setIsActionsOpen] = React.useState(false);
  const statusConfig = getEmployeeStatusConfig(employee.status);
  const employmentConfig = getEmploymentTypeConfig(employee.employmentType);
  const isAvailable = employee.status === 'active';
  const fullName = `${employee.firstName} ${employee.lastName}`.trim() || 'Unnamed employee';

  const runAction = (action?: (employee: Employee) => void) => {
    setIsActionsOpen(false);
    action?.(employee);
  };

  return (
    <article className="ae-card" data-testid="employee-card">
      <div className="ae-card-top">
        <span className={`ae-status${isAvailable ? '' : ' off'}`}>
          <i className={`ae-dot${isAvailable ? ' on' : ''}`} />
          {statusConfig.label}
        </span>
        <div className="ae-menu-wrap">
          <button
            type="button"
            className="ae-dots-sm"
            title="More actions"
            aria-label={`Actions for ${fullName}`}
            aria-expanded={isActionsOpen}
            onClick={() => setIsActionsOpen((current) => !current)}
          >
            <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
          </button>
          <div className={`ae-menu${isActionsOpen ? ' open' : ''}`} role="menu">
            <button type="button" role="menuitem" onClick={() => runAction(onView)}>
              <i className="fa-regular fa-eye" aria-hidden="true" /> View Profile
            </button>
            <button type="button" role="menuitem" onClick={() => runAction(onEdit)}>
              <i className="fa-regular fa-pen-to-square" aria-hidden="true" /> Edit Employee
            </button>
            <button
              type="button"
              role="menuitem"
              className="ae-menu-danger"
              onClick={() => runAction(onDelete)}
            >
              <i className="fa-regular fa-trash-can" aria-hidden="true" /> Remove Employee
            </button>
          </div>
        </div>
      </div>

      <div className="ae-avatar">
        {employee.avatar ? (
          <img
            src={employee.avatar}
            alt={fullName}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <span
            style={{
              display: 'grid',
              placeItems: 'center',
              width: '100%',
              height: '100%',
              background: 'linear-gradient(135deg, #8a6cf6, #6c5ce7)',
              color: '#fff',
              fontSize: 30,
              fontWeight: 800,
            }}
          >
            {getInitials(employee.firstName, employee.lastName)}
          </span>
        )}
      </div>

      <h3>{fullName}</h3>
      <p className="ae-role">{employee.position || 'Team member'}</p>
      <span className="ae-dept-pill">{employee.departmentName || 'Unassigned'}</span>

      <div className="ae-contact">
        <span title={employee.email}>
          <i className="fa-regular fa-envelope" aria-hidden="true" />
          {employee.email || 'No email'}
        </span>
        <span title={employee.phone}>
          <i className="fa-solid fa-phone" aria-hidden="true" />
          {employee.phone || 'No phone'}
        </span>
      </div>

      <div className="ae-metrics">
        <div>
          <small>Joined</small>
          <strong>{format(employee.joinDate, 'MMM d, yyyy')}</strong>
        </div>
        <div>
          <small>Type</small>
          <strong>{employmentConfig.label}</strong>
        </div>
      </div>

      <div className="ae-card-actions">
        <button type="button" className="ae-view-btn" onClick={() => onView?.(employee)}>
          View Profile
        </button>
        <button
          type="button"
          className="ae-dots-sm"
          title="More actions"
          aria-label={`Actions for ${fullName}`}
          onClick={() => setIsActionsOpen((current) => !current)}
        >
          <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
};
