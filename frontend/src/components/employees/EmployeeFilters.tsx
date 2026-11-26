 import React from 'react';
import { Search, Filter, LayoutGrid, List, X, SlidersHorizontal } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Department, EmployeeStatus, EmploymentType } from './types';

interface FilterState {
  departments: string[];
  statuses: EmployeeStatus[];
  employmentTypes: EmploymentType[];
}

interface EmployeeFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  viewMode: 'grid' | 'table';
  onViewModeChange: (mode: 'grid' | 'table') => void;
  departments: Department[];
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  toolbarActions?: React.ReactNode;
}

export const EmployeeFilters: React.FC<EmployeeFiltersProps> = ({
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
  departments,
  filters,
  onFiltersChange,
  sortBy,
  onSortChange,
  toolbarActions,
}) => {
  const { isMobile } = useIsMobile();
  const statusOptions: { value: EmployeeStatus; label: string }[] = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'on-leave', label: 'On Leave' },
    { value: 'probation', label: 'Probation' },
  ];

  const employmentTypeOptions: { value: EmploymentType; label: string }[] = [
    { value: 'full-time', label: 'Full Time' },
    { value: 'part-time', label: 'Part Time' },
    { value: 'contract', label: 'Contract' },
    { value: 'intern', label: 'Intern' },
  ];

  const activeFiltersCount = 
    filters.departments.length + 
    filters.statuses.length + 
    filters.employmentTypes.length;

  const handleDepartmentToggle = (deptId: string) => {
    const newDepartments = filters.departments.includes(deptId)
      ? filters.departments.filter(d => d !== deptId)
      : [...filters.departments, deptId];
    onFiltersChange({ ...filters, departments: newDepartments });
  };

  const handleStatusToggle = (status: EmployeeStatus) => {
    const newStatuses = filters.statuses.includes(status)
      ? filters.statuses.filter(s => s !== status)
      : [...filters.statuses, status];
    onFiltersChange({ ...filters, statuses: newStatuses });
  };

  const handleEmploymentTypeToggle = (type: EmploymentType) => {
    const newTypes = filters.employmentTypes.includes(type)
      ? filters.employmentTypes.filter(t => t !== type)
      : [...filters.employmentTypes, type];
    onFiltersChange({ ...filters, employmentTypes: newTypes });
  };

  const clearFilters = () => {
    onFiltersChange({
      departments: [],
      statuses: [],
      employmentTypes: [],
    });
  };

  const filterPanel = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-[#0F172A]">Filters</h4>
        {activeFiltersCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 text-[#475569] hover:text-[#0F172A]"
          >
            Clear all
          </Button>
        )}
      </div>

      <Separator />

      <div className="space-y-3">
        <Label className="text-sm font-medium">Department</Label>
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {departments.map((dept) => (
            <div key={dept.id} className="flex items-center space-x-2">
              <Checkbox
                id={`dept-${dept.id}`}
                checked={filters.departments.includes(dept.id)}
                onCheckedChange={() => handleDepartmentToggle(dept.id)}
              />
              <label
                htmlFor={`dept-${dept.id}`}
                className="cursor-pointer text-sm text-[#475569]"
              >
                {dept.name}
              </label>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <Label className="text-sm font-medium">Status</Label>
        <div className="space-y-2">
          {statusOptions.map((option) => (
            <div key={option.value} className="flex items-center space-x-2">
              <Checkbox
                id={`status-${option.value}`}
                checked={filters.statuses.includes(option.value)}
                onCheckedChange={() => handleStatusToggle(option.value)}
              />
              <label
                htmlFor={`status-${option.value}`}
                className="cursor-pointer text-sm text-[#475569]"
              >
                {option.label}
              </label>
            </div>
          ))}
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <Label className="text-sm font-medium">Employment Type</Label>
        <div className="space-y-2">
          {employmentTypeOptions.map((option) => (
            <div key={option.value} className="flex items-center space-x-2">
              <Checkbox
                id={`type-${option.value}`}
                checked={filters.employmentTypes.includes(option.value)}
                onCheckedChange={() => handleEmploymentTypeToggle(option.value)}
              />
              <label
                htmlFor={`type-${option.value}`}
                className="cursor-pointer text-sm text-[#475569]"
              >
                {option.label}
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div>
      <div className="ae-toolbar">
        {/* Search Input */}
        <div className="ae-search">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search employees by name, email, role..."
            aria-label="Search employees"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <button type="button" className="ae-search-btn" title="Search" aria-label="Search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
          </button>
        </div>

        {/* Department Select */}
        <label className="ae-select">
          <select
            value={filters.departments.length === 1 ? filters.departments[0] : 'all'}
            aria-label="Filter by department"
            onChange={(event) => {
              const value = event.target.value;
              onFiltersChange({
                ...filters,
                departments: value === 'all' ? [] : [value],
              });
            }}
          >
            <option value="all">All Departments</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
          <i className="fa-solid fa-chevron-down" aria-hidden="true" />
        </label>

        {/* Sort Select */}
        <label className="ae-select">
          <select value={sortBy} onChange={(event) => onSortChange(event.target.value)} aria-label="Sort employees">
            <option value="name-asc">Name (A-Z)</option>
            <option value="name-desc">Name (Z-A)</option>
            <option value="joinDate-desc">Newest First</option>
            <option value="joinDate-asc">Oldest First</option>
            <option value="department">Department</option>
          </select>
          <i className="fa-solid fa-chevron-down" aria-hidden="true" />
        </label>

        {isMobile ? (
          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className="ae-filters-btn">
                <i className="fa-solid fa-filter" aria-hidden="true" />
                Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
              </button>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="max-h-[85vh] overflow-y-auto rounded-t-3xl border-[rgba(15,23,42,0.06)] px-5 pb-8 pt-10"
            >
              <SheetHeader className="mb-4 text-left">
                <SheetTitle>Employee Filters</SheetTitle>
                <SheetDescription>
                  Filter employees by department, status, and employment type.
                </SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto pr-1">
                {filterPanel}
              </div>
            </SheetContent>
          </Sheet>
        ) : (
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className="ae-filters-btn">
                <i className="fa-solid fa-filter" aria-hidden="true" />
                Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
                <i className="fa-solid fa-chevron-down" style={{ fontSize: 10 }} aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="end">
              {filterPanel}
            </PopoverContent>
          </Popover>
        )}

        {/* View Mode Toggle */}
        {!isMobile && (
          <div style={{ display: 'inline-flex', gap: 6 }}>
            <button
              type="button"
              className="ae-filters-btn"
              style={{ padding: '12px 13px' }}
              onClick={() => onViewModeChange('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              title="Grid view"
            >
              <i className="fa-solid fa-table-cells-large" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ae-filters-btn"
              style={{ padding: '12px 13px' }}
              onClick={() => onViewModeChange('table')}
              aria-label="Table view"
              aria-pressed={viewMode === 'table'}
              title="Table view"
            >
              <i className="fa-solid fa-list" aria-hidden="true" />
            </button>
          </div>
        )}

        {toolbarActions}
      </div>

      {/* Active Filters Display */}
      {activeFiltersCount > 0 && (
        <div className="flex flex-wrap gap-2">
          {filters.departments.map((deptId) => {
            const dept = departments.find(d => d.id === deptId);
            return dept ? (
              <button
                key={deptId}
                type="button"
                className="ae-dept-pill"
                style={{ border: 'none', cursor: 'pointer', marginBottom: 0 }}
                onClick={() => handleDepartmentToggle(deptId)}
              >
                {dept.name} <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            ) : null;
          })}
          {filters.statuses.map((status) => {
            const option = statusOptions.find(o => o.value === status);
            return option ? (
              <button
                key={status}
                type="button"
                className="ae-dept-pill"
                style={{ border: 'none', cursor: 'pointer', marginBottom: 0 }}
                onClick={() => handleStatusToggle(status)}
              >
                {option.label} <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            ) : null;
          })}
          {filters.employmentTypes.map((type) => {
            const option = employmentTypeOptions.find(o => o.value === type);
            return option ? (
              <button
                key={type}
                type="button"
                className="ae-dept-pill"
                style={{ border: 'none', cursor: 'pointer', marginBottom: 0 }}
                onClick={() => handleEmploymentTypeToggle(type)}
              >
                {option.label} <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
};
