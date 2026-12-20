import React from 'react';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Employee } from './types';
import { getEmployeeStatusConfig, getInitials } from './utils';

interface EmployeeTableProps {
  employees: Employee[];
  selectedIds: string[];
  onSelectAll: (selected: boolean) => void;
  onSelectOne: (id: string, selected: boolean) => void;
  onView?: (employee: Employee) => void;
  onEdit?: (employee: Employee) => void;
  onDelete?: (employee: Employee) => void;
  onSort?: (field: string) => void;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
}

export const EmployeeTable: React.FC<EmployeeTableProps> = ({
  employees,
  selectedIds,
  onSelectAll,
  onSelectOne,
  onView,
  onEdit,
  onDelete,
  onSort,
}) => {
  const allSelected = employees.length > 0 && selectedIds.length === employees.length;

  return (
    <div className="at-card at-table-card" style={{ marginBottom: 18 }}>
      <div className="at-card-head">
        <strong>Employee Directory</strong>
        <span className="at-card-sub">{employees.length} records</span>
      </div>
      <div className="at-table-wrap">
        <table className="at-table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <Checkbox checked={allSelected} onCheckedChange={onSelectAll} aria-label="Select all employees" />
              </th>
              <th><button type="button" className="ae-view-all" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }} onClick={() => onSort?.('name')}>Employee</button></th>
              <th>Department</th>
              <th>Status</th>
              <th>Type</th>
              <th>Join Date</th>
              <th>Contact</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {employees.map((employee) => {
              const statusConfig = getEmployeeStatusConfig(employee.status);
              const isSelected = selectedIds.includes(employee.id);

              return (
                <tr key={employee.id} style={isSelected ? { background: 'hsl(var(--soft))' } : undefined}>
                  <td>
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(checked) => onSelectOne(employee.id, checked as boolean)}
                      aria-label={`Select ${employee.firstName} ${employee.lastName}`}
                    />
                  </td>
                  <td>
                    <div className="at-emp">
                      <span className="at-avatar" style={{ background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}>
                        {getInitials(employee.firstName, employee.lastName)}
                      </span>
                      <div>
                        <strong>{employee.firstName} {employee.lastName}</strong>
                        <small>{employee.position || 'Team member'}</small>
                      </div>
                    </div>
                  </td>
                  <td>{employee.departmentName || 'Unassigned'}</td>
                  <td>
                    <span className={`at-status ${employee.status === 'active' ? 'excellent' : employee.status === 'on-leave' ? 'average' : 'good'}`}>
                      {statusConfig.label}
                    </span>
                  </td>
                  <td>{employee.employmentType}</td>
                  <td>{format(employee.joinDate, 'MMM d, yyyy')}</td>
                  <td>
                    <div className="at-emp">
                      <a href={`mailto:${employee.email}`} aria-label={`Email ${employee.firstName}`} style={{ color: 'hsl(var(--primary))' }}>
                        <i className="fa-regular fa-envelope" aria-hidden="true" />
                      </a>
                      {employee.phone ? (
                        <a href={`tel:${employee.phone}`} aria-label={`Call ${employee.firstName}`} style={{ color: 'hsl(var(--primary))' }}>
                          <i className="fa-solid fa-phone" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className="at-row-menu-btn" aria-label="Row actions">
                          <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onView?.(employee)}>
                          <i className="fa-regular fa-eye" aria-hidden="true" style={{ marginRight: 8 }} />
                          View Profile
                        </DropdownMenuItem>
                        {onEdit ? (
                          <DropdownMenuItem onClick={() => onEdit(employee)}>
                            <i className="fa-regular fa-pen-to-square" aria-hidden="true" style={{ marginRight: 8 }} />
                            Edit
                          </DropdownMenuItem>
                        ) : null}
                        {onDelete ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onDelete(employee)} className="text-red-600">
                              <i className="fa-regular fa-trash-can" aria-hidden="true" style={{ marginRight: 8 }} />
                              Delete
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
            {employees.length === 0 && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', color: 'hsl(var(--muted-foreground))', padding: '28px 12px' }}>
                  No employees to display.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
