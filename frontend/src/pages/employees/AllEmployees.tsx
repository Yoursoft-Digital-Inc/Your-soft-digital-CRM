import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { localDateStamp } from "@/pages/reports/report-dates";
import { format } from 'date-fns';
import { Avatar, Card, Checkbox as TplCheckbox, Chip, Menu, Ring } from '@/components/planora/tpl/ui';
import Illustration from '@/components/planora/tpl/Illustrations';
import { hueFrom } from '@/components/planora/utils';
import { Icon, TplEmpty, TplKpis, TplLoading, TplPage } from '@/pages/workspace-tpl/parts';
import { TeamCardHead, TeamHead } from './team-kit';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useCanPerformAction } from '@/hooks/usePermissionAccess';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  EmployeeTable,
  EmployeeFilters,
  AddEmployeeDialog,
  EmployeeDetailPanel,
  Department,
  Employee,
  EmployeeStatus,
  EmploymentType,
  getEmployeeStatusConfig,
  getEmploymentTypeConfig,
} from '@/components/employees';
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from '@/features/clients/components/responsive-helpers';
import { getDepartments, getEmployees } from '@/features/users';
import { isDemoPath } from '@/features/demo/demo-safety';
import { demoEmployees } from '@/features/demo/demo-data';
import './team-planora.css';
import api from '@/lib/axios';
import { API_ORIGIN } from '@/services/api/config';
import {
  normalizeCanadianPostalCode,
  normalizeEmailAddress,
  normalizeWhitespace,
} from '@contracts/contact';

interface FilterState {
  departments: string[];
  statuses: EmployeeStatus[];
  employmentTypes: EmploymentType[];
}

type ApiDepartment = {
  id: string;
  name?: string;
  code?: string;
  description?: string;
  headId?: string | null;
  headName?: string;
  headAvatar?: string | null;
  employeeCount?: number;
  budget?: number;
  color?: string;
  createdAt?: string;
  isActive?: boolean;
};

type ApiEmployee = {
  id: string;
  employeeNumber?: string;
  employeeId?: string;
  phone?: string;
  position?: string;
  jobTitle?: string;
  departmentId?: string;
  department?: string | { name?: string };
  isActive?: boolean;
  employmentStatus?: string;
  status?: string;
  employmentType?: string;
  hireDate?: string;
  createdAt?: string;
  salary?: number | null;
  skills?: string[];
  managerId?: string | null;
  managerName?: string | null;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  documents?: {
    id: string;
    name?: string;
    type?: string;
    fileUrl?: string;
    uploadedAt?: string;
  }[];
  user?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    avatar?: string | null;
  };
};

type EmployeeFormPayload = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  departmentId: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinDate: string;
  salary: string;
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  emergencyName?: string;
  emergencyRelationship?: string;
  emergencyPhone?: string;
  skills?: string;
  portalEmail?: string;
  portalPassword?: string;
};

const normalizeDepartmentName = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
const normalizeEmploymentType = (value?: string | null): EmploymentType => {
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === 'full-time'
    || normalized === 'part-time'
    || normalized === 'contract'
    || normalized === 'intern'
  ) {
    return normalized;
  }

  return 'full-time';
};

const normalizeEmployeeStatus = (value?: string | null, isActive?: boolean): EmployeeStatus => {
  // A suspended membership (isActive false) keeps its old employmentStatus; it must
  // not be shown or counted as Active.
  if (isActive === false) return 'inactive';
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === 'active'
    || normalized === 'inactive'
    || normalized === 'on-leave'
    || normalized === 'probation'
  ) {
    return normalized;
  }

  return 'active';
};

const parseSkills = (value?: string) =>
  (value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const normalizeEmployeeAvatar = (value?: string | null) => {
  if (!value) {
    return undefined;
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `${API_ORIGIN}${value.startsWith('/') ? value : `/${value}`}`;
};

const buildEmployeePayload = (data: EmployeeFormPayload, departmentName?: string) => ({
  firstName: normalizeWhitespace(data.firstName),
  lastName: normalizeWhitespace(data.lastName),
  email: normalizeEmailAddress(data.email),
  phone: data.phone.trim() || null,
  department: departmentName || null,
  position: data.position.trim(),
  hireDate: data.joinDate ? new Date(`${data.joinDate}T00:00:00.000Z`).toISOString() : null,
  employmentType: data.employmentType,
  employmentStatus: data.status,
  isActive: data.status !== 'inactive',
  salary: data.salary ? Number(data.salary) : null,
  skills: parseSkills(data.skills),
  address: {
    street: data.street?.trim() || null,
    city: data.city?.trim() || null,
    state: data.state?.trim() || null,
    zipCode: data.zipCode?.trim() ? normalizeCanadianPostalCode(data.zipCode) : null,
    country: data.country?.trim() || null,
  },
  emergencyContact: {
    name: data.emergencyName?.trim() ? normalizeWhitespace(data.emergencyName) : null,
    relationship: data.emergencyRelationship?.trim() || null,
    phone: data.emergencyPhone?.trim() || null,
  },
});

const getErrorMessage = (error: unknown, fallback: string) => {
  if (
    error
    && typeof error === 'object'
    && 'response' in error
  ) {
    const response = (error as { response?: { data?: { message?: string } } }).response;
    if (response?.data?.message) {
      return response.data.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
};

const STATUS_TONE: Record<EmployeeStatus, string> = {
  active: 'green',
  inactive: 'muted',
  'on-leave': 'amber',
  probation: 'blue',
};

const DEPARTMENT_TONES = ['var(--accent)', 'var(--teal)', 'var(--amber)', 'var(--pink)', 'var(--blue)', 'var(--green)'];

/** Template company card (Companies.jsx `.co-card`) for one crew or office employee. */
const EmployeeDirectoryCard = ({
  employee,
  index,
  selected,
  onSelect,
  onView,
  onEdit,
  onDelete,
}: {
  employee: Employee;
  index: number;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onView: (employee: Employee) => void;
  /** Left out when the role cannot edit / delete employees. */
  onEdit?: (employee: Employee) => void;
  onDelete?: (employee: Employee) => void;
}) => {
  const fullName = `${employee.firstName} ${employee.lastName}`.trim() || 'Unnamed employee';
  const status = getEmployeeStatusConfig(employee.status);
  const employment = getEmploymentTypeConfig(employee.employmentType);
  const joined = employee.joinDate instanceof Date && !Number.isNaN(employee.joinDate.getTime())
    ? format(employee.joinDate, 'MMM d, yyyy')
    : '—';
  const hue = hueFrom(fullName);
  // A photo that cannot be loaded falls back to the initials avatar.
  const [failedAvatar, setFailedAvatar] = React.useState<string | null>(null);
  return (
    <Card
      as="article"
      className={`co-card tm-emp-card${selected ? ' hl' : ''}`}
      d={240 + Math.min(index, 8) * 50}
      style={{ '--lc': `hsl(${hue} 70% 58%)` } as React.CSSProperties}
      data-testid="employee-card"
    >
      <span className="co-band" aria-hidden="true" />
      <div className="co-top rv" style={{ '--i': 0 } as React.CSSProperties}>
        {employee.avatar && failedAvatar !== employee.avatar ? (
          <span className="avatar tm-emp-photo">
            <img src={employee.avatar} alt={fullName} onError={() => setFailedAvatar(employee.avatar || null)} />
          </span>
        ) : (
          <Avatar name={fullName} hue={hue} size={50} online={employee.status === 'active'} />
        )}
        <div className="co-name">
          <h3>{fullName}</h3>
          <small>{employee.position || 'Crew member'}</small>
        </div>
        <span className="tm-emp-tools">
          <TplCheckbox checked={selected} onChange={onSelect} label={`Select ${fullName}`} />
          <Menu
            icon="dotsV"
            label={`Actions for ${fullName}`}
            items={[
              { label: 'View Profile', icon: 'eye', run: () => onView(employee) },
              ...(onEdit ? [{ label: 'Edit Employee', icon: 'pencil', run: () => onEdit(employee) }] : []),
              ...(onDelete ? ['divider', { label: 'Delete', icon: 'trash', tone: 'danger', run: () => onDelete(employee) }] : []),
            ]}
          />
        </span>
      </div>
      <div className="wtp-row rv" style={{ '--i': 1 } as React.CSSProperties}>
        <span className="co-tag" style={{ '--hc': 'var(--accent)' } as React.CSSProperties}><i /> {employee.departmentName || 'Unassigned'}</span>
        <Chip tone={STATUS_TONE[employee.status] || 'muted'} dot>{status?.label || employee.status}</Chip>
      </div>
      <ul className="tm-emp-contact rv" style={{ '--i': 2 } as React.CSSProperties}>
        <li title={employee.email}><Icon name="mail" size={14} /><span>{employee.email || 'No email'}</span></li>
        <li title={employee.phone}><Icon name="phone" size={14} /><span>{employee.phone || 'No phone'}</span></li>
      </ul>
      <dl className="co-stats co-stats-2 rv" style={{ '--i': 3 } as React.CSSProperties}>
        <div><dt>Joined</dt><dd>{joined}</dd></div>
        <div><dt>Type</dt><dd>{employment?.label || '—'}</dd></div>
      </dl>
      <div className="co-foot rv" style={{ '--i': 4 } as React.CSSProperties}>
        <span className="co-owner wtp-muted wtp-ellipsis">{employee.employeeId || 'No staff ID'}</span>
        <button type="button" className="co-go tm-link" onClick={() => onView(employee)}>
          View profile <Icon name="arrowRight" size={14} stroke={2.2} />
        </button>
      </div>
    </Card>
  );
};

const EmployeeOverviewRail = ({
  employees,
  departments,
  onViewDepartments,
  onSelectDepartment,
  onAddEmployee,
  onExport,
}: {
  employees: Employee[];
  departments: Department[];
  onViewDepartments: () => void;
  onSelectDepartment: (id: string) => void;
  onAddEmployee: () => void;
  onExport: () => void;
}) => {
  const active = employees.filter((employee) => employee.status === 'active').length;
  const onLeave = employees.filter((employee) => employee.status === 'on-leave').length;
  const activeShare = employees.length ? active / employees.length : 0;

  return (
    <aside className="tm-stack tm-aside" aria-label="Employee overview">
      <Card className="tm-side-card" d={260}>
        <TeamCardHead title="Team Overview" sub="Crew and office headcount" />
        <div className="tm-overview-body">
          <Ring value={activeShare} size={92} stroke={9} color="var(--accent)">
            <b className="tm-ring-val">{Math.round(activeShare * 100)}%</b>
            <small className="tm-ring-sub">Active</small>
          </Ring>
          <ul className="tm-legend">
            <li><i style={{ background: 'var(--accent)' }} />Total Employees <b>{employees.length}</b></li>
            <li><i style={{ background: 'var(--green)' }} />Active Employees <b>{active}</b></li>
            <li><i style={{ background: 'var(--teal)' }} />Departments <b>{departments.length}</b></li>
            <li><i style={{ background: 'var(--amber)' }} />On Leave <b>{onLeave}</b></li>
          </ul>
        </div>
      </Card>

      <Card className="tm-side-card" d={320}>
        <TeamCardHead title="Departments">
          <button type="button" className="link-btn" onClick={onViewDepartments}>
            View All <Icon name="arrowRight" size={14} />
          </button>
        </TeamCardHead>
        <div className="tm-dept-list">
          {departments.slice(0, 6).map((department, index) => {
            const count = department.employeeCount || 0;
            return (
              <button
                key={department.id}
                type="button"
                className="tm-dept-row"
                aria-label={`${department.name} ${count} ${count === 1 ? 'employee' : 'employees'}`}
                onClick={() => onSelectDepartment(department.id)}
                style={{ '--dc': DEPARTMENT_TONES[index % DEPARTMENT_TONES.length] } as React.CSSProperties}
              >
                <span className="tm-dept-ic"><Icon name="briefcase" size={15} /></span>
                <span className="tm-dept-name">{department.name}</span>
                <em>{count} {count === 1 ? 'employee' : 'employees'}</em>
                <Icon name="chevRight" size={14} />
              </button>
            );
          })}
          {departments.length === 0 && <p className="tm-muted-note">No departments yet.</p>}
        </div>
      </Card>

      <Card className="tm-side-card" d={380}>
        <TeamCardHead title="Quick Actions" />
        <div className="tm-quick">
          <button type="button" className="tm-quick-btn" onClick={onAddEmployee}>
            <Icon name="userPlus" size={16} /> <span>Add New Employee</span>
          </button>
          <button type="button" className="tm-quick-btn" onClick={onExport}>
            <Icon name="download" size={16} /> <span>Download Directory</span>
          </button>
        </div>
      </Card>

      <Card className="tm-side-card tm-help" d={440}>
        <Illustration name="crewLadder" className="tm-help-art" />
        <div>
          <strong>Need Help?</strong>
          <small>Contact HR Support</small>
        </div>
        <a
          className="icon-btn"
          href={`mailto:support@zodo.com?subject=${encodeURIComponent('HR support request')}`}
          title="Contact HR Support"
          aria-label="Contact HR Support"
        >
          <Icon name="help" size={18} />
        </a>
      </Card>
    </aside>
  );
};

const mapDepartmentData = (data: ApiDepartment[]): Department[] =>
  data.map((department) => ({
    id: department.id,
    name: department.name || '',
    code: department.code || '',
    description: department.description || '',
    headId: department.headId || undefined,
    headName: department.headName || undefined,
    headAvatar: department.headAvatar || undefined,
    employeeCount: Number(department.employeeCount || 0),
    budget: Number(department.budget || 0),
    color: department.color || '#8b5cf6',
    createdAt: new Date(department.createdAt || Date.now()),
    isActive: department.isActive !== false,
  }));

const mapEmployeeData = (data: ApiEmployee[], departments: Department[]): Employee[] => {
  const departmentMap = new Map(
    departments.map((department) => [normalizeDepartmentName(department.name), department]),
  );

  return data.map((employee) => {
    const departmentName = typeof employee.department === 'string'
      ? employee.department
      : employee.department?.name || '';
    const matchedDepartment = departmentMap.get(normalizeDepartmentName(departmentName));

    return {
      id: employee.id,
      employeeId: employee.employeeNumber || employee.employeeId || `EMP${String(employee.id || '').slice(0, 4)}`,
      firstName: employee.user?.firstName || '',
      lastName: employee.user?.lastName || '',
      email: employee.user?.email || '',
      phone: employee.phone || '',
      avatar: normalizeEmployeeAvatar(employee.user?.avatar),
      position: employee.jobTitle || employee.position || '',
      departmentId: matchedDepartment?.id || employee.departmentId || '',
      departmentName,
      managerId: employee.managerId || undefined,
      managerName: employee.managerName || undefined,
      status: normalizeEmployeeStatus(employee.employmentStatus || employee.status, employee.isActive),
      employmentType: normalizeEmploymentType(employee.employmentType),
      joinDate: new Date(employee.hireDate || employee.createdAt || Date.now()),
      salary: Number(employee.salary || 0),
      skills: employee.skills || [],
      address: {
        street: employee.address?.street || '',
        city: employee.address?.city || '',
        state: employee.address?.state || '',
        zipCode: employee.address?.zipCode || '',
        country: employee.address?.country || '',
      },
      emergencyContact: {
        name: employee.emergencyContact?.name || '',
        relationship: employee.emergencyContact?.relationship || '',
        phone: employee.emergencyContact?.phone || '',
      },
      documents: (employee.documents || []).map((document) => ({
        id: document.id,
        name: document.name || 'Document',
        type: document.type || 'file',
        fileUrl: document.fileUrl ? normalizeEmployeeAvatar(document.fileUrl) : undefined,
        uploadedAt: new Date(document.uploadedAt || Date.now()),
      })),
      performance: { rating: 0, lastReviewDate: new Date(), nextReviewDate: new Date() },
    } as Employee;
  });
};

const demoDepartmentNames = [...new Set(demoEmployees.map((employee) => employee.department))];
const demoDepartments: Department[] = demoDepartmentNames.map((name) => ({
  id: `demo-${name.toLowerCase().replace(/\s+/g, '-')}`,
  name,
  code: '',
  description: '',
  employeeCount: demoEmployees.filter((employee) => employee.department === name).length,
  budget: 0,
  color: 'hsl(var(--primary))',
  createdAt: new Date('2025-01-01'),
  isActive: true,
}));
const demoDirectoryEmployees: Employee[] = demoEmployees.map((employee) => {
  const [firstName, ...lastNameParts] = employee.name.split(' ');
  const joinDate = new Date(employee.joinedAt);
  return {
    id: employee.id,
    employeeId: employee.id.toUpperCase(),
    firstName,
    lastName: lastNameParts.join(' '),
    email: employee.email,
    phone: '',
    position: employee.role,
    departmentId: demoDepartments.find((department) => department.name === employee.department)?.id || '',
    departmentName: employee.department,
    status: employee.status.toLowerCase() as EmployeeStatus,
    employmentType: 'full-time',
    joinDate,
    salary: 0,
    skills: [],
    address: { street: '', city: '', state: '', zipCode: '', country: '' },
    emergencyContact: { name: '', relationship: '', phone: '' },
    documents: [],
    performance: { rating: 0, lastReviewDate: joinDate, nextReviewDate: joinDate },
  };
});

const AllEmployeesPage: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demoMode = isDemoPath(pathname);
  const { isMobile } = useIsMobile();
  // Gate on the employees.view permission (what the server checks), not on the
  // role being literally named Owner/Admin, so a Manager given access can open it.
  const canViewEmployees = useCanPerformAction('employees', 'view');
  const isAdminUser = demoMode || canViewEmployees;
  const canCreateEmployee = useCanPerformAction('employees', 'create');
  const productionCanUpdateEmployee = useCanPerformAction('employees', 'update');
  const productionCanDeleteEmployee = useCanPerformAction('employees', 'delete');
  const canUpdateEmployee = demoMode || productionCanUpdateEmployee;
  const canDeleteEmployee = demoMode || productionCanDeleteEmployee;
  const [searchParams] = useSearchParams();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [sortBy, setSortBy] = useState('name-asc');
  const [filters, setFilters] = useState<FilterState>({
    departments: [],
    statuses: [],
    employmentTypes: [],
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | undefined>();
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
  const effectiveViewMode = isMobile ? 'grid' : viewMode;

  const openCreateEmployee = useCallback(() => {
    if (demoMode) {
      toast.info('Employee changes are unavailable in the public demo.');
      return;
    }
    if (!isAdminUser || !canCreateEmployee) {
      toast.error('You do not have permission to add employees.');
      return;
    }
    setEditingEmployee(undefined);
    setIsAddDialogOpen(true);
  }, [demoMode, isAdminUser, canCreateEmployee]);

  useEffect(() => {
    window.addEventListener('zodo:employees-create', openCreateEmployee);
    return () => window.removeEventListener('zodo:employees-create', openCreateEmployee);
  }, [openCreateEmployee]);

  useEffect(() => {
    if (!isAdminUser && !demoMode) {
      navigate('/employees/attendance', { replace: true });
    }
  }, [isAdminUser, demoMode, navigate]);

  const refreshData = useCallback(async (showErrorToast = true) => {
    if (demoMode) {
      setDepartments(demoDepartments);
      setEmployees(demoDirectoryEmployees);
      return { mappedDepartments: demoDepartments, mappedEmployees: demoDirectoryEmployees };
    }
    if (!isAdminUser) {
      return null;
    }

    try {
      const [departmentData, employeeData] = await Promise.all([
        getDepartments(),
        getEmployees(),
      ]);
      const mappedDepartments = mapDepartmentData(departmentData as ApiDepartment[]);
      const mappedEmployees = mapEmployeeData(employeeData as ApiEmployee[], mappedDepartments);
      setDepartments(mappedDepartments);
      setEmployees(mappedEmployees);
      return { mappedDepartments, mappedEmployees };
    } catch (error) {
      console.error('Failed to fetch employees:', error);
      if (showErrorToast) {
        toast.error('Failed to load employees');
      }
      return null;
    }
  }, [demoMode, isAdminUser]);

  useEffect(() => {
    if (!isAdminUser) {
      return;
    }

    const load = async () => {
      setIsLoading(true);
      await refreshData(false);
      setIsLoading(false);
    };
    load();
  }, [isAdminUser, refreshData]);

  useEffect(() => {
    const requestedDepartment = searchParams.get('department');
    if (!requestedDepartment || departments.length === 0) {
      return;
    }

    const matchedDepartment = departments.find(
      (department) => normalizeDepartmentName(department.name) === normalizeDepartmentName(requestedDepartment),
    );
    if (!matchedDepartment) {
      return;
    }

    setFilters((current) => {
      if (
        current.departments.length === 1
        && current.departments[0] === matchedDepartment.id
      ) {
        return current;
      }

      return {
        ...current,
        departments: [matchedDepartment.id],
      };
    });
  }, [departments, searchParams]);

  const stats = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return {
      totalEmployees: employees.length,
      activeEmployees: employees.filter((employee) => employee.status === 'active').length,
      onLeave: employees.filter((employee) => employee.status === 'on-leave').length,
      newHires: employees.filter((employee) => new Date(employee.joinDate) >= thirtyDaysAgo).length,
    };
  }, [employees]);

  const selectedDepartmentNames = useMemo(() => new Set(
    departments
      .filter((department) => filters.departments.includes(department.id))
      .map((department) => normalizeDepartmentName(department.name)),
  ), [departments, filters.departments]);

  const filteredEmployees = useMemo(() => {
    let result = [...employees];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (employee) =>
          `${employee.firstName} ${employee.lastName}`.toLowerCase().includes(query)
          || employee.email.toLowerCase().includes(query)
          || employee.employeeId.toLowerCase().includes(query)
          || employee.position.toLowerCase().includes(query)
          || employee.departmentName.toLowerCase().includes(query),
      );
    }

    if (filters.departments.length > 0) {
      result = result.filter((employee) => (
        filters.departments.includes(employee.departmentId)
        || selectedDepartmentNames.has(normalizeDepartmentName(employee.departmentName))
      ));
    }

    if (filters.statuses.length > 0) {
      result = result.filter((employee) => filters.statuses.includes(employee.status));
    }

    if (filters.employmentTypes.length > 0) {
      result = result.filter((employee) => filters.employmentTypes.includes(employee.employmentType));
    }

    switch (sortBy) {
      case 'name-asc':
        result.sort((a, b) =>
          `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
        );
        break;
      case 'name-desc':
        result.sort((a, b) =>
          `${b.firstName} ${b.lastName}`.localeCompare(`${a.firstName} ${a.lastName}`),
        );
        break;
      case 'joinDate-desc':
        result.sort((a, b) => new Date(b.joinDate).getTime() - new Date(a.joinDate).getTime());
        break;
      case 'joinDate-asc':
        result.sort((a, b) => new Date(a.joinDate).getTime() - new Date(b.joinDate).getTime());
        break;
      case 'department':
        result.sort((a, b) => a.departmentName.localeCompare(b.departmentName));
        break;
      default:
        break;
    }

    return result;
  }, [employees, searchQuery, filters, sortBy, selectedDepartmentNames]);

  const handleSelectAll = (selected: boolean) => {
    setSelectedIds(selected ? filteredEmployees.map((employee) => employee.id) : []);
  };

  const handleSelectOne = (id: string, selected: boolean) => {
    setSelectedIds((current) => (
      selected ? [...current, id] : current.filter((currentId) => currentId !== id)
    ));
  };

  const handleViewEmployee = (employee: Employee) => {
    setSelectedEmployee(employee);
    setIsDetailPanelOpen(true);
  };

  const handleEmployeeUpdated = (employee: Employee) => {
    setEmployees((current) => current.map((entry) => (entry.id === employee.id ? employee : entry)));
    setEditingEmployee(employee);
    setSelectedEmployee((current) => (current?.id === employee.id ? employee : current));
  };

  const handleEditEmployee = (employee: Employee) => {
    if (demoMode) {
      toast.info('Employee changes are unavailable in the public demo.');
      return;
    }
    setEditingEmployee(employee);
    setIsAddDialogOpen(true);
  };

  const handleDeleteEmployee = (employee: Employee) => {
    if (demoMode) {
      toast.info('Employee changes are unavailable in the public demo.');
      return;
    }
    setEmployeeToDelete(employee);
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteEmployee = async () => {
    if (demoMode) return;
    if (!employeeToDelete) {
      return;
    }

    try {
      await api.delete(`/employees/${employeeToDelete.id}`);
      toast.success(`${employeeToDelete.firstName} ${employeeToDelete.lastName} has been removed`);
      setEmployeeToDelete(null);
      setIsDeleteDialogOpen(false);
      if (selectedEmployee?.id === employeeToDelete.id) {
        setIsDetailPanelOpen(false);
        setSelectedEmployee(null);
      }
      await refreshData();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete employee'));
    }
  };

  const handleBulkDelete = () => {
    if (demoMode) {
      toast.info('Employee changes are unavailable in the public demo.');
      return;
    }
    setIsBulkDeleteDialogOpen(true);
  };

  const confirmBulkDelete = async () => {
    if (demoMode) return;
    const idsToDelete = [...selectedIds];
    if (idsToDelete.length === 0) {
      return;
    }

    try {
      await Promise.all(idsToDelete.map((id) => api.delete(`/employees/${id}`)));
      toast.success(`${idsToDelete.length} employee${idsToDelete.length !== 1 ? 's' : ''} have been removed`);
      setSelectedIds([]);
      setIsBulkDeleteDialogOpen(false);
      if (selectedEmployee && idsToDelete.includes(selectedEmployee.id)) {
        setIsDetailPanelOpen(false);
        setSelectedEmployee(null);
      }
      await refreshData();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete employees'));
    }
  };

  const handleAddEmployee = async (data: EmployeeFormPayload) => {
    if (demoMode) {
      toast.info('Employee changes are unavailable in the public demo.');
      return false;
    }
    const department = departments.find((item) => item.id === data.departmentId);
    const payload = buildEmployeePayload(data, department?.name);

    // The crew portal login defaults to the Basic Info email when no separate portal email is given.
    const portalEmail = data.portalEmail?.trim() || data.email;
    if (portalEmail && data.portalPassword && !editingEmployee) {
      try {
        await api.post('/employees/create-portal-access', {
          email: normalizeEmailAddress(portalEmail),
          password: data.portalPassword,
          phone: payload.phone,
          firstName: payload.firstName,
          lastName: payload.lastName,
          position: payload.position || 'Crew Member',
          department: payload.department,
          hireDate: payload.hireDate,
          salary: payload.salary,
          employmentStatus: payload.employmentStatus,
          employmentType: payload.employmentType,
          skills: payload.skills,
          address: payload.address,
          emergencyContact: payload.emergencyContact,
        });
        toast.success(`${data.firstName} ${data.lastName} added with Crew Portal access`);
        await refreshData();
        return true;
      } catch (error) {
        toast.error(`Portal creation failed: ${getErrorMessage(error, 'Unknown error')}`);
        return false;
      }
    }

    if (editingEmployee) {
      try {
        await api.put(`/employees/${editingEmployee.id}`, {
          ...payload,
        });
        toast.success(`${data.firstName} ${data.lastName}'s profile has been updated`);
        const refreshed = await refreshData();
        if (selectedEmployee?.id === editingEmployee.id) {
          const updatedEmployee = refreshed?.mappedEmployees.find((employee) => employee.id === editingEmployee.id) || null;
          setSelectedEmployee(updatedEmployee);
        }
        setEditingEmployee(undefined);
        return true;
      } catch (error) {
        toast.error(`Update failed: ${getErrorMessage(error, 'Unknown error')}`);
        return false;
      }
    }

    toast.error('Crew Portal email and password are required to create a new employee.');
    return false;
  };

  const handleDialogClose = (open: boolean) => {
    setIsAddDialogOpen(open);
    if (!open) {
      setEditingEmployee(undefined);
    }
  };

  const handleExport = () => {
    const dataToExport = selectedIds.length > 0
      ? employees.filter((employee) => selectedIds.includes(employee.id))
      : filteredEmployees;

    const headers = ['ID', 'Name', 'Email', 'Phone', 'Position', 'Department', 'Status', 'Join Date'];
    const rows = dataToExport.map((employee) => [
      employee.employeeId,
      `${employee.firstName} ${employee.lastName}`,
      employee.email,
      employee.phone,
      employee.position,
      employee.departmentName,
      employee.status,
      new Date(employee.joinDate).toLocaleDateString(),
    ]);

    const csvContent = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `employees-${localDateStamp()}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);

    toast.success(`Exported ${dataToExport.length} employee${dataToExport.length !== 1 ? 's' : ''}`);
  };

  const handleBulkEmail = () => {
    if (demoMode) {
      toast.info('Emailing sample employees is unavailable in the public demo.');
      return;
    }
    const selectedEmployees = employees.filter((employee) => selectedIds.includes(employee.id));
    const emails = selectedEmployees.map((employee) => employee.email).join(',');
    window.location.href = `mailto:${emails}`;
    toast.info(`Opening email client for ${selectedIds.length} recipients`);
  };

  const { handlers: pullHandlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile && !isLoading,
    onRefresh: async () => {
      await refreshData(false);
    },
  });

  const hasActiveFilters = filters.departments.length > 0
    || filters.statuses.length > 0
    || filters.employmentTypes.length > 0;

  return (
    <TplPage rootClass="tm-page tm-employees" testId="employees-page">
      <div className="tm-pull" data-workspace-create-event="zodo:employees-create" {...pullHandlers}>
        <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
        <TeamHead title="All Employees" eyebrow="Team" sub="Crew leads, installers and office staff in one directory." />

        <TplKpis
          tiles={[
            { id: 'total', label: 'Total Employees', value: stats.totalEmployees, icon: 'users', tone: 'accent', note: `${stats.newHires} new in 30 days` },
            { id: 'active', label: 'Active', value: stats.activeEmployees, icon: 'checkCircle', tone: 'green' },
            { id: 'leave', label: 'On Leave', value: stats.onLeave, icon: 'calendar', tone: 'amber' },
            { id: 'departments', label: 'Departments', value: departments.length, icon: 'building', tone: 'teal' },
          ]}
        />

        <div className="tm-split">
          <div className="tm-stack">
            <Card className="tm-toolbar-card tm-ae-filters" d={200}>
              <EmployeeFilters
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                viewMode={effectiveViewMode}
                onViewModeChange={setViewMode}
                departments={departments}
                filters={filters}
                onFiltersChange={setFilters}
                sortBy={sortBy}
                onSortChange={setSortBy}
                toolbarActions={(
                  <button type="button" className="btn outline sm" onClick={handleExport}>
                    <Icon name="download" size={15} /> Export
                  </button>
                )}
              />
            </Card>

            {selectedIds.length > 0 && (
              <div className="tm-bulk" role="region" aria-label="Selected employees">
                <span className="tm-bulk-ic"><Icon name="users" size={18} /></span>
                <div className="tm-bulk-copy">
                  <strong>
                    {selectedIds.length} employee{selectedIds.length !== 1 ? 's' : ''} selected
                  </strong>
                  <small>Select actions to perform on selected employees</small>
                </div>
                <div className="tm-bulk-actions">
                  <button type="button" className="btn ghost sm" onClick={() => setSelectedIds([])}>Clear Selection</button>
                  <button type="button" className="btn outline sm" onClick={handleBulkEmail}>
                    <Icon name="mail" size={15} /> Send Email
                  </button>
                  <button type="button" className="btn outline sm" onClick={handleExport}>
                    <Icon name="download" size={15} /> Export
                  </button>
                  {canDeleteEmployee ? (
                    <button type="button" className="btn sm tm-danger" onClick={handleBulkDelete}>
                      <Icon name="trash" size={15} /> Delete
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {isLoading ? (
              <Card d={240}>
                <TplLoading label="Loading employees…" />
              </Card>
            ) : null}

            {!isLoading && filteredEmployees.length > 0 ? (
              effectiveViewMode === 'grid' ? (
                <div className="co-grid tm-emp-grid" data-testid="employee-card-grid">
                  {filteredEmployees.map((employee, index) => {
                    const card = (
                      <EmployeeDirectoryCard
                        key={employee.id}
                        employee={employee}
                        index={index}
                        selected={selectedIds.includes(employee.id)}
                        onSelect={(selected) => handleSelectOne(employee.id, selected)}
                        onView={handleViewEmployee}
                        onEdit={canUpdateEmployee ? handleEditEmployee : undefined}
                        onDelete={canDeleteEmployee ? handleDeleteEmployee : undefined}
                      />
                    );
                    return isMobile ? (
                      <SwipeActionCard
                        key={employee.id}
                        onView={() => handleViewEmployee(employee)}
                        onDelete={() => handleDeleteEmployee(employee)}
                        onLongPress={() => handleSelectOne(employee.id, !selectedIds.includes(employee.id))}
                        primaryLabel="View"
                        secondaryLabel="Delete"
                      >
                        {card}
                      </SwipeActionCard>
                    ) : card;
                  })}
                </div>
              ) : (
                <Card className="tm-list-card" d={240}>
                  <EmployeeTable
                    employees={filteredEmployees}
                    selectedIds={selectedIds}
                    onSelectAll={handleSelectAll}
                    onSelectOne={handleSelectOne}
                    onView={handleViewEmployee}
                    onEdit={canUpdateEmployee ? handleEditEmployee : undefined}
                    onDelete={canDeleteEmployee ? handleDeleteEmployee : undefined}
                  />
                </Card>
              )
            ) : !isLoading ? (
              <Card d={240}>
                <TplEmpty
                  icon="users"
                  title="No employees found"
                  body={searchQuery || hasActiveFilters
                    ? 'No employees match your current filters. Try adjusting your search criteria.'
                    : 'Get started by adding your first crew or office team member.'}
                  action={searchQuery || hasActiveFilters ? (
                    <button
                      type="button"
                      className="btn outline sm"
                      onClick={() => {
                        setSearchQuery('');
                        setFilters({ departments: [], statuses: [], employmentTypes: [] });
                      }}
                    >
                      <Icon name="filter" size={15} /> Clear All Filters
                    </button>
                  ) : (
                    <button type="button" className="btn accent sm" onClick={openCreateEmployee}>
                      <Icon name="userPlus" size={15} /> Add Your First Employee
                    </button>
                  )}
                />
              </Card>
            ) : null}

            {!isLoading && filteredEmployees.length > 0 && (
              <div className="tm-results">
                <p>
                  Showing {filteredEmployees.length} of {employees.length} employees
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setFilters({ departments: [], statuses: [], employmentTypes: [] })}
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <EmployeeOverviewRail
            employees={employees}
            departments={departments}
            onViewDepartments={() => navigate(demoMode ? '/demo/employees/departments' : '/employees/departments')}
            onSelectDepartment={(id) => setFilters((current) => ({ ...current, departments: [id] }))}
            onAddEmployee={openCreateEmployee}
            onExport={handleExport}
          />
        </div>
      </div>

      {isMobile && canCreateEmployee && (
        <button
          type="button"
          onClick={openCreateEmployee}
          className="btn accent mobile-create-fab wtp-fab"
          aria-label="Add Employee"
        >
          <Icon name="plus" size={20} />
        </button>
      )}

      <AddEmployeeDialog
        open={isAddDialogOpen}
        onOpenChange={handleDialogClose}
        departments={departments}
        onSubmit={handleAddEmployee}
        editingEmployee={editingEmployee}
        onEmployeeUpdated={handleEmployeeUpdated}
      />

      <EmployeeDetailPanel
        employee={selectedEmployee}
        readOnly={demoMode || !canUpdateEmployee}
        isOpen={isDetailPanelOpen}
        onClose={() => {
          setIsDetailPanelOpen(false);
          setSelectedEmployee(null);
        }}
        onEdit={handleEditEmployee}
        onDelete={canDeleteEmployee ? handleDeleteEmployee : undefined}
        onRefresh={async () => {
          const refreshed = await refreshData();
          if (selectedEmployee) {
            const updatedEmployee = refreshed?.mappedEmployees.find((employee) => employee.id === selectedEmployee.id) || null;
            setSelectedEmployee(updatedEmployee);
          }
        }}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{' '}
              <span className="font-semibold text-foreground">
                {employeeToDelete?.firstName} {employeeToDelete?.lastName}
              </span>
              's profile and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteEmployee}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Employee
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.length} employees?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{' '}
              <span className="font-semibold text-foreground">
                {selectedIds.length} employee{selectedIds.length !== 1 ? 's' : ''}
              </span>{' '}
              and all their associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmBulkDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete {selectedIds.length} Employee{selectedIds.length !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TplPage>
  );
};

export default AllEmployeesPage;
