import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Plus,
  Download,
  Upload,
  Trash2,
  Users,
  Mail,
  UserPlus,
  Filter,
  BriefcaseBusiness,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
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
  EmployeeStats,
  EmployeeCard,
  EmployeeTable,
  EmployeeFilters,
  AddEmployeeDialog,
  EmployeeDetailPanel,
  Department,
  Employee,
  EmployeeStatus,
  EmploymentType,
} from '@/components/employees';
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from '@/features/clients/components/responsive-helpers';
import { getStoredEmployee, isStoredEmployeeAdmin } from '@/features/auth/lib/auth-storage';
import { getDepartments, getEmployees } from '@/features/users';
import { isDemoPath } from '@/features/demo/demo-safety';
import { demoEmployees } from '@/features/demo/demo-data';
import './all-employees-rail.css';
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
  const normalized = value?.trim().toLowerCase();
  if (
    normalized === 'active'
    || normalized === 'inactive'
    || normalized === 'on-leave'
    || normalized === 'probation'
  ) {
    return normalized;
  }

  return isActive === false ? 'inactive' : 'active';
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
  phone: data.phone.trim(),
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

const EmployeeReferencePeopleArt = () => (
  <svg viewBox="0 0 200 130" fill="none" aria-hidden="true">
    <circle cx="52" cy="46" r="16" fill="#6c5ce7" /><path d="M28 96q4-26 24-26t24 26Z" fill="#6c5ce7" /><circle cx="128" cy="50" r="13" fill="#8a6cf6" /><path d="M108 92q4-22 20-22t20 22Z" fill="#8a6cf6" /><circle cx="96" cy="42" r="26" fill="#fff" opacity=".35" /><circle cx="96" cy="42" r="20" fill="#b7a8f7" /><circle cx="96" cy="42" r="20" stroke="#5b48d6" strokeWidth="6" /><path d="m112 58 22 24" stroke="#5b48d6" strokeWidth="9" strokeLinecap="round" /><circle cx="90" cy="36" r="5" fill="#fff" opacity=".7" />
  </svg>
);

const EmployeeReferenceBriefcaseArt = () => (
  <svg viewBox="0 0 200 140" fill="none" aria-hidden="true">
    <path d="M20 40q14-18 34-8 16-12 28 4 14 2 10 16H16q-6-8 4-12ZM120 24q12-16 30-7 14-10 24 4 12 2 9 14h-66q-6-7 3-11Z" fill="#fff" opacity=".5" /><rect x="42" y="52" width="96" height="66" rx="10" fill="#6c5ce7" /><rect x="42" y="42" width="96" height="18" rx="9" fill="#8a6cf6" /><path d="M74 42q0-12 16-12t16 12" stroke="#5b48d6" strokeWidth="7" strokeLinecap="round" /><rect x="60" y="76" width="16" height="12" rx="3" fill="#b7a8f7" /><rect x="104" y="76" width="16" height="12" rx="3" fill="#b7a8f7" /><rect x="82" y="70" width="16" height="10" rx="3" fill="#dcd4f8" /><path d="M156 118V88q0-5 5-5h3q5 0 5 5v30Z" fill="#8a6cf6" /><path d="M163 84q-3-24 12-32 5 17-6 27Z" fill="#3aa85c" /><path d="M163 84q3-20-10-28-5 15 5 24Z" fill="#59c96f" /><path d="M163 86V66" stroke="#2f8f4e" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const departmentRailTones = [
  { background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))', icon: 'fa-solid fa-code' },
  { background: 'hsl(var(--success-soft))', color: 'hsl(var(--success-ink))', icon: 'fa-solid fa-pen-ruler' },
  { background: 'hsl(var(--warning-soft))', color: 'hsl(var(--warning-ink))', icon: 'fa-solid fa-briefcase' },
  { background: 'hsl(var(--pink-soft))', color: 'hsl(var(--pink))', icon: 'fa-solid fa-headset' },
  { background: 'hsl(var(--info-soft))', color: 'hsl(var(--info-ink))', icon: 'fa-solid fa-chart-line' },
  { background: 'hsl(var(--warning-soft))', color: 'hsl(var(--warning-ink))', icon: 'fa-solid fa-bullhorn' },
];

const EmployeeReferenceOverview = ({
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
  const activeShare = employees.length ? Math.round(active / employees.length * 100) : 0;
  const leaveShare = employees.length ? Math.round(onLeave / employees.length * 100) : 0;
  const presentDash = `${(activeShare * 2.764).toFixed(1)} 277`;
  const leaveDash = `${(leaveShare * 2.764).toFixed(1)} 277`;
  const leaveOffset = `${-(activeShare * 2.764).toFixed(1)}`;

  return (
    <aside className="ae-rail" aria-label="Employee overview">
      <div className="ae-rail-card">
        <h3 className="ae-rail-title">Team Overview</h3>
        <div className="ae-overview">
          <div className="ae-overview-rows">
            <div>
              <span className="ae-ov-ico" style={{ background: 'hsl(var(--primary-soft))', color: 'hsl(var(--primary))' }}><i className="fa-solid fa-users" aria-hidden="true" /></span>
              <small>Total Employees</small>
              <strong>{employees.length}</strong>
            </div>
            <div>
              <span className="ae-ov-ico" style={{ background: 'hsl(var(--info-soft))', color: 'hsl(var(--info-ink))' }}><i className="fa-regular fa-user" aria-hidden="true" /></span>
              <small>Active Employees</small>
              <strong>{active}</strong>
            </div>
            <div>
              <span className="ae-ov-ico" style={{ background: 'hsl(var(--success-soft))', color: 'hsl(var(--success-ink))' }}><i className="fa-regular fa-square-check" aria-hidden="true" /></span>
              <small>Departments</small>
              <strong>{departments.length}</strong>
            </div>
            <div>
              <span className="ae-ov-ico" style={{ background: 'hsl(var(--warning-soft))', color: 'hsl(var(--warning-ink))' }}><i className="fa-regular fa-circle-check" aria-hidden="true" /></span>
              <small>On Leave</small>
              <strong>{onLeave}</strong>
            </div>
          </div>
          <div className="ae-donut" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="44" fill="none" stroke="#ece9fb" strokeWidth="14" />
              <circle cx="60" cy="60" r="44" fill="none" stroke="#6c5ce7" strokeWidth="14" strokeLinecap="round" strokeDasharray={presentDash} transform="rotate(-90 60 60)" />
              <circle cx="60" cy="60" r="44" fill="none" stroke="#38bdf8" strokeWidth="14" strokeLinecap="round" strokeDasharray={leaveDash} strokeDashoffset={leaveOffset} transform="rotate(-90 60 60)" />
              <circle cx="60" cy="60" r="30" fill="#ffffff" />
              <text x="60" y="58" textAnchor="middle" fontSize="16" fontWeight="800" fill="#1f2a4a">{activeShare}%</text>
              <text x="60" y="72" textAnchor="middle" fontSize="8" fontWeight="600" fill="#8a93a6">Active</text>
            </svg>
          </div>
        </div>
      </div>

      <div className="ae-rail-card">
        <div className="ae-rail-head">
          <h3 className="ae-rail-title">Departments</h3>
          <button type="button" onClick={onViewDepartments} className="ae-view-all" style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
            View All <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
        </div>
        <div className="ae-dept-list">
          {departments.slice(0, 6).map((department, index) => {
            const tone = departmentRailTones[index % departmentRailTones.length];
            return (
              <button
                key={department.id}
                type="button"
                className="ae-dept-row"
                onClick={() => onSelectDepartment(department.id)}
              >
                <span className="ae-dept-ico" style={{ background: tone.background, color: tone.color }}>
                  <i className={tone.icon} aria-hidden="true" />
                </span>
                <small>{department.name}</small>
                <em>{department.employeeCount || 0} employees</em>
                <i className="fa-solid fa-chevron-right ae-dept-chev" aria-hidden="true" />
              </button>
            );
          })}
          {departments.length === 0 && <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>No departments yet.</p>}
        </div>
      </div>

      <div className="ae-rail-card">
        <h3 className="ae-rail-title">Quick Actions</h3>
        <div className="ae-quick">
          <button type="button" className="ae-quick-btn" onClick={onAddEmployee}>
            <i className="fa-regular fa-user-plus" aria-hidden="true" /> Add New Employee
          </button>
          <button type="button" className="ae-quick-btn" onClick={onExport}>
            <i className="fa-regular fa-circle-down" aria-hidden="true" /> Download Directory
          </button>
        </div>
      </div>

      <div className="ae-help-card">
        <div className="ae-help-art" aria-hidden="true">
          <svg viewBox="0 0 70 70" fill="none">
            <path d="M15 40a20 20 0 0 1 40 0" stroke="#6c5ce7" strokeWidth="6" strokeLinecap="round" fill="none" />
            <rect x="11" y="38" width="10" height="16" rx="5" fill="#6c5ce7" />
            <rect x="49" y="38" width="10" height="16" rx="5" fill="#6c5ce7" />
            <path d="M55 52q0 10-14 10" stroke="#6c5ce7" strokeWidth="4" strokeLinecap="round" fill="none" />
            <circle cx="40" cy="62" r="4" fill="#8a6cf6" />
            <circle cx="26" cy="30" r="3" fill="#b7a8f7" />
            <circle cx="44" cy="28" r="3" fill="#b7a8f7" />
          </svg>
        </div>
        <div className="ae-help-tt">
          <strong>Need Help?</strong>
          <small>Contact HR Support</small>
        </div>
        <a
          className="ae-help-btn"
          href={`mailto:support@zodo.com?subject=${encodeURIComponent('HR support request')}`}
          title="Contact HR Support"
          aria-label="Contact HR Support"
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}
        >
          <i className="fa-solid fa-headset" aria-hidden="true" />
        </a>
      </div>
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
  const isAdminUser = demoMode || isStoredEmployeeAdmin(getStoredEmployee());
  const canCreateEmployee = useCanPerformAction('employees', 'create');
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

    if (data.portalEmail && data.portalPassword && !editingEmployee) {
      try {
        await api.post('/employees/create-portal-access', {
          email: normalizeEmailAddress(data.portalEmail),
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
    link.download = `employees-${new Date().toISOString().split('T')[0]}.csv`;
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

  return (
    <div className="content-area ae-page" data-testid="employees-page" data-workspace-create-event="zodo:employees-create" {...pullHandlers}>
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="ae-body">
        <div className="ae-main">
        <section className="ae-hero">
          <div className="ae-hero-art-left"><EmployeeReferencePeopleArt /></div>
          <div className="ae-hero-copy">
            <h1>All Employees</h1>
            <p>Manage your team members and their information</p>
          </div>
          <div className="ae-hero-art-right"><EmployeeReferenceBriefcaseArt /></div>
        </section>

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
          <>
            <button type="button" className="ae-filters-btn" onClick={handleExport}>
              <i className="fa-solid fa-download" aria-hidden="true" /> Export
            </button>
            <button type="button" className="ae-primary" onClick={openCreateEmployee}>
              <i className="fa-solid fa-plus" aria-hidden="true" /> Add Employee
            </button>
          </>
        )}
      />

      <div className="all-employees-reference-stats">
        <EmployeeStats
          totalEmployees={stats.totalEmployees}
          activeEmployees={stats.activeEmployees}
          onLeave={stats.onLeave}
          departmentCount={departments.length}
        />
      </div>

      {selectedIds.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="rounded-md border border-primary/20 bg-primary/10 p-4"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/20">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-medium text-foreground">
                {selectedIds.length} employee{selectedIds.length !== 1 ? 's' : ''} selected
              </p>
              <p className="text-sm text-ink-2">
                Select actions to perform on selected employees
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelectedIds([])}>
              Clear Selection
            </Button>
            <Button variant="outline" size="sm" className="gap-1" onClick={handleBulkEmail}>
              <Mail className="w-4 h-4" />
              Send Email
            </Button>
            <Button variant="outline" size="sm" className="gap-1" onClick={handleExport}>
              <Download className="w-4 h-4" />
              Export
            </Button>
            <Button variant="destructive" size="sm" className="gap-1" onClick={handleBulkDelete}>
              <Trash2 className="w-4 h-4" />
              Delete
            </Button>
          </div>
          </div>
        </motion.div>
      )}

      {!isLoading && filteredEmployees.length > 0 ? (
        effectiveViewMode === 'grid' ? (
          <div className="ae-employee-grid" data-testid="employee-card-grid">
            {filteredEmployees.map((employee, index) => (
              isMobile ? (
                <SwipeActionCard
                  key={employee.id}
                  onView={() => handleViewEmployee(employee)}
                  onDelete={() => handleDeleteEmployee(employee)}
                  onLongPress={() => handleSelectOne(employee.id, !selectedIds.includes(employee.id))}
                  className={selectedIds.includes(employee.id) ? 'rounded-2xl ring-2 ring-primary/30' : undefined}
                  primaryLabel="View"
                  secondaryLabel="Delete"
                >
                  <EmployeeCard
                    employee={employee}
                    onView={handleViewEmployee}
                    onEdit={handleEditEmployee}
                    onDelete={handleDeleteEmployee}
                    index={index}
                  />
                </SwipeActionCard>
              ) : (
                <EmployeeCard
                  key={employee.id}
                  employee={employee}
                  onView={handleViewEmployee}
                  onEdit={handleEditEmployee}
                  onDelete={handleDeleteEmployee}
                  index={index}
                />
              )
            ))}
          </div>
        ) : (
          <EmployeeTable
            employees={filteredEmployees}
            selectedIds={selectedIds}
            onSelectAll={handleSelectAll}
            onSelectOne={handleSelectOne}
            onView={handleViewEmployee}
            onEdit={handleEditEmployee}
            onDelete={handleDeleteEmployee}
          />
        )
      ) : !isLoading ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-16 bg-card rounded-md border border-[rgba(15,23,42,0.06)]"
        >
          <div className="w-20 h-20 bg-soft rounded-full flex items-center justify-center mx-auto mb-4">
            <Users className="w-10 h-10 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold text-foreground mb-2">
            No employees found
          </h3>
          <p className="text-ink-2 mb-6 max-w-md mx-auto">
            {searchQuery
            || filters.departments.length > 0
            || filters.statuses.length > 0
            || filters.employmentTypes.length > 0
              ? 'No employees match your current filters. Try adjusting your search criteria.'
              : 'Get started by adding your first team member to the organization.'}
          </p>
          {!searchQuery
          && filters.departments.length === 0
          && filters.statuses.length === 0
          && filters.employmentTypes.length === 0 && (
            <Button
              onClick={openCreateEmployee}
              className="gap-2 bg-primary hover:bg-primary/90 text-white"
            >
              <UserPlus className="w-4 h-4" />
              Add Your First Employee
            </Button>
          )}
          {(searchQuery
            || filters.departments.length > 0
            || filters.statuses.length > 0
            || filters.employmentTypes.length > 0) && (
            <Button
              variant="outline"
              onClick={() => {
                setSearchQuery('');
                setFilters({ departments: [], statuses: [], employmentTypes: [] });
              }}
              className="gap-2"
            >
              <Filter className="w-4 h-4" />
              Clear All Filters
            </Button>
          )}
        </motion.div>
      ) : null}

      {!isLoading && filteredEmployees.length > 0 && (
        <div className="flex items-center justify-between text-sm text-ink-2">
          <p>
            Showing {filteredEmployees.length} of {employees.length} employees
          </p>
          {filters.departments.length > 0
          || filters.statuses.length > 0
          || filters.employmentTypes.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilters({ departments: [], statuses: [], employmentTypes: [] })}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      )}

      </div>
      <EmployeeReferenceOverview
        employees={employees}
        departments={departments}
        onViewDepartments={() => navigate(demoMode ? '/demo/employees/departments' : '/employees/departments')}
        onSelectDepartment={(id) => setFilters((current) => ({ ...current, departments: [id] }))}
        onAddEmployee={openCreateEmployee}
        onExport={handleExport}
      />
      </div>

      {isMobile && (
        <Button
          onClick={openCreateEmployee}
          size="icon"
          className="mobile-create-fab fixed bottom-24 right-4 z-30 h-14 w-14 rounded-full bg-primary text-white shadow-lg hover:bg-primary/90 md:hidden"
          aria-label="Add Employee"
        >
          <Plus className="h-5 w-5" />
        </Button>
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
        readOnly={demoMode}
        isOpen={isDetailPanelOpen}
        onClose={() => {
          setIsDetailPanelOpen(false);
          setSelectedEmployee(null);
        }}
        onEdit={handleEditEmployee}
        onDelete={handleDeleteEmployee}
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
              className="bg-red-600 hover:bg-red-700"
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
              className="bg-red-600 hover:bg-red-700"
            >
              Delete {selectedIds.length} Employee{selectedIds.length !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AllEmployeesPage;
