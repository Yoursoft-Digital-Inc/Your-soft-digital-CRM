import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { localDateStamp } from "@/pages/reports/report-dates";
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, Ring, SearchInput, Segmented, Select as TplSelect } from '@/components/planora/tpl/ui';
import Illustration from '@/components/planora/tpl/Illustrations';
import { Icon, TplEmpty, TplLoading, TplPage } from '@/pages/workspace-tpl/parts';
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
import { TeamCardHead, TeamHead } from './team-kit';
import { toast } from 'sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useCanPerformAction } from '@/hooks/usePermissionAccess';
import {
  DepartmentStats,
  DepartmentCard,
  DepartmentList,
  AddDepartmentDialog,
  Department,
  Employee,
} from '@/components/employees';
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from '@/features/clients/components/responsive-helpers';
import { isDemoPath, showDemoBlockedToast } from '@/features/demo/demo-safety';
import './team-planora.css';
import {
  getDepartments as fetchDepartments,
  getEmployees,
  createDepartment as createDepartmentRequest,
  updateDepartment as updateDepartmentRequest,
  deleteDepartment as deleteDepartmentRequest,
} from '@/features/users';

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
  department?: string;
  isActive?: boolean;
  hireDate?: string;
  createdAt?: string;
  salary?: number;
  user?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    avatar?: string | null;
  };
};

type DepartmentFormPayload = {
  name: string;
  code: string;
  description: string;
  headId?: string;
  budget: string;
  color: string;
};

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

const mapEmployeeData = (data: ApiEmployee[]): Employee[] =>
  data.map((employee) => ({
    id: employee.id,
    employeeId: employee.employeeNumber || employee.employeeId || `EMP${String(employee.id || '').slice(0, 4)}`,
    firstName: employee.user?.firstName || '',
    lastName: employee.user?.lastName || '',
    email: employee.user?.email || '',
    phone: employee.phone || '',
    avatar: employee.user?.avatar || undefined,
    position: employee.position || employee.jobTitle || '',
    departmentId: employee.departmentId || '',
    departmentName: employee.department || '',
    status: employee.isActive === false ? 'inactive' : 'active',
    employmentType: 'full-time',
    joinDate: new Date(employee.hireDate || employee.createdAt || Date.now()),
    salary: Number(employee.salary || 0),
    skills: [],
    address: { street: '', city: '', state: '', zipCode: '', country: '' },
    emergencyContact: { name: '', relationship: '', phone: '' },
    documents: [],
    performance: { rating: 0, lastReviewDate: new Date(), nextReviewDate: new Date() },
  }));

const DepartmentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demoMode = isDemoPath(pathname);
  const { isMobile } = useIsMobile();
  // Gate on the employees.view permission (what the server checks), not on the
  // role being literally named Owner/Admin, so a Manager given access can open it.
  const canViewEmployees = useCanPerformAction('employees', 'view');
  const isAdminUser = demoMode || canViewEmployees;
  const canCreateDepartment = useCanPerformAction('employees', 'create');
  // Same permissions the server checks on PUT / DELETE /employees/departments/:id.
  const canUpdateDepartment = useCanPerformAction('employees', 'update');
  const canDeleteDepartment = useCanPerformAction('employees', 'delete');
  const editDepartment = demoMode || canUpdateDepartment ? (department: Department) => handleEditDepartment(department) : undefined;
  const deleteDepartment = demoMode || canDeleteDepartment ? (department: Department) => handleDeleteDepartment(department) : undefined;
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [headFilter, setHeadFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'table'>('grid');
  const [sortBy, setSortBy] = useState('name');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | undefined>();
  const [departmentToDelete, setDepartmentToDelete] = useState<Department | null>(null);
  const effectiveViewMode = isMobile ? 'grid' : viewMode;

  const openCreateDepartment = useCallback(() => {
    if (demoMode) {
      showDemoBlockedToast('Demo departments are read only');
      return;
    }
    if (!isAdminUser || !canCreateDepartment) {
      toast.error('You do not have permission to add departments.');
      return;
    }
    setEditingDepartment(undefined);
    setIsAddDialogOpen(true);
  }, [demoMode, isAdminUser, canCreateDepartment]);

  useEffect(() => {
    window.addEventListener('zodo:departments-create', openCreateDepartment);
    return () => window.removeEventListener('zodo:departments-create', openCreateDepartment);
  }, [openCreateDepartment]);

  useEffect(() => {
    if (!isAdminUser) {
      navigate('/employees/attendance', { replace: true });
    }
  }, [isAdminUser, navigate]);

  const refreshData = useCallback(async (showErrorToast = true) => {
    if (!isAdminUser) {
      return;
    }

    try {
      const [departmentData, employeeData] = await Promise.all([
        fetchDepartments(),
        getEmployees(),
      ]);
      setDepartments(mapDepartmentData(departmentData as ApiDepartment[]));
      setEmployees(mapEmployeeData(employeeData as ApiEmployee[]));
    } catch (error) {
      console.error('Failed to fetch departments data:', error);
      if (showErrorToast) {
        toast.error('Failed to load departments');
      }
    }
  }, [isAdminUser]);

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

  const stats = useMemo(() => ({
    totalDepartments: departments.length,
    totalEmployees: departments.reduce((sum, department) => sum + department.employeeCount, 0),
    totalBudget: departments.reduce((sum, department) => sum + department.budget, 0),
    activeManagers: departments.filter((department) => department.headId).length,
  }), [departments]);
  const activeDepartmentCount = departments.filter((department) => department.isActive).length;
  const activeDepartmentShare = departments.length ? Math.round((activeDepartmentCount / departments.length) * 100) : 0;

  const filteredDepartments = useMemo(() => {
    let result = [...departments];

    if (statusFilter !== 'all') {
      result = result.filter((department) => department.isActive === (statusFilter === 'active'));
    }
    if (headFilter !== 'all') {
      result = result.filter((department) => department.headId === headFilter);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (department) =>
          department.name.toLowerCase().includes(query)
          || department.code.toLowerCase().includes(query)
          || department.description.toLowerCase().includes(query),
      );
    }

    switch (sortBy) {
      case 'name':
        result.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'employees':
        result.sort((a, b) => b.employeeCount - a.employeeCount);
        break;
      case 'budget':
        result.sort((a, b) => b.budget - a.budget);
        break;
      case 'created':
        result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      default:
        break;
    }

    return result;
  }, [departments, headFilter, searchQuery, sortBy, statusFilter]);

  const handleEditDepartment = (department: Department) => {
    if (demoMode) return;
    setEditingDepartment(department);
    setIsAddDialogOpen(true);
  };

  const handleDeleteDepartment = (department: Department) => {
    if (demoMode) {
      showDemoBlockedToast('Demo departments are read only');
      return;
    }
    if (department.employeeCount > 0) {
      toast.error(`Cannot delete ${department.name}. It has ${department.employeeCount} employees.`);
      return;
    }
    setDepartmentToDelete(department);
  };

  const confirmDeleteDepartment = async () => {
    const department = departmentToDelete;
    if (!department || demoMode) return;
    try {
      await deleteDepartmentRequest(department.id);
      setDepartments((current) => current.filter((item) => item.id !== department.id));
      toast.success(`${department.name} department has been deleted`);
      setDepartmentToDelete(null);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to delete department'));
    }
  };

  const handleViewEmployees = (department: Department) => {
    navigate(`${demoMode ? '/demo' : ''}/employees?department=${encodeURIComponent(department.name)}`);
  };

  const { handlers: pullHandlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile && !isLoading,
    onRefresh: async () => {
      await refreshData(false);
    },
  });

  const handleAddDepartment = async (data: DepartmentFormPayload) => {
    if (demoMode) {
      showDemoBlockedToast('Demo departments are read only');
      return;
    }
    const payload = {
      ...data,
      budget: Number(data.budget),
      headId: data.headId || null,
    };

    try {
      if (editingDepartment) {
        await updateDepartmentRequest(editingDepartment.id, payload);
        toast.success(`${payload.name} department has been updated`);
      } else {
        await createDepartmentRequest(payload);
        toast.success(`${payload.name} department has been created`);
      }

      setEditingDepartment(undefined);
      await refreshData();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to save department'));
      throw error;
    }
  };

  const handleDialogClose = (open: boolean) => {
    setIsAddDialogOpen(open);
    if (!open) {
      setEditingDepartment(undefined);
    }
  };

  const handleExport = () => {
    const headers = ['Code', 'Department', 'Description', 'Employees', 'Budget', 'Head', 'Status'];
    const rows = filteredDepartments.map((department) => [
      department.code,
      department.name,
      department.description,
      String(department.employeeCount),
      String(department.budget),
      department.headName || '',
      department.isActive ? 'Active' : 'Inactive',
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `departments-${localDateStamp()}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);

    toast.success(`Exported ${filteredDepartments.length} department${filteredDepartments.length === 1 ? '' : 's'}`);
  };

  const headOptions = departments.filter(
    (department, index) => department.headId && departments.findIndex((item) => item.headId === department.headId) === index,
  );

  return (
    <TplPage rootClass="tm-page tm-departments" testId="departments-page">
      <div className="tm-pull" data-workspace-create-event="zodo:departments-create" {...pullHandlers}>
        <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
        <TeamHead title="Departments" eyebrow="Team" sub="Manage organizational structure and departments">
          <button type="button" className="btn outline" onClick={handleExport}>
            <Icon name="download" size={16} /> Export
          </button>
        </TeamHead>

        <div className="tm-summary">
          <div className="tm-summary-stats">
            <DepartmentStats
              totalDepartments={stats.totalDepartments}
              totalEmployees={stats.totalEmployees}
              totalBudget={stats.totalBudget}
              activeManagers={stats.activeManagers}
            />
          </div>
          <Card className="tm-overview" d={260}>
            <TeamCardHead title="Department overview" sub="Crews and office teams" />
            <div className="tm-overview-body">
              <Ring value={departments.length ? activeDepartmentCount / departments.length : 0} size={86} stroke={9} color="var(--accent)">
                <b className="tm-ring-val">{activeDepartmentShare}%</b>
              </Ring>
              <ul className="tm-legend">
                <li><i style={{ background: 'var(--accent)' }} />Active <b>{activeDepartmentCount}</b></li>
                <li><i style={{ background: 'var(--amber)' }} />Inactive <b>{departments.length - activeDepartmentCount}</b></li>
              </ul>
              <Illustration name="crewLadder" className="tm-overview-art" />
            </div>
          </Card>
        </div>

        <Card className="tm-toolbar-card" d={320}>
          <div className="toolbar tm-toolbar">
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search departments..." />
            <span className="grow" />
            <TplSelect
              value={statusFilter}
              onChange={(value: string) => setStatusFilter(value as typeof statusFilter)}
              icon="filter"
              label="Status"
              align="end"
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
            <TplSelect
              value={headFilter}
              onChange={setHeadFilter}
              icon="user"
              label="Department head"
              align="end"
              options={[
                { value: 'all', label: 'All Heads' },
                ...headOptions.map((department) => ({ value: department.headId!, label: department.headName || department.name })),
              ]}
            />
            <TplSelect
              value={sortBy}
              onChange={setSortBy}
              icon="sort"
              label="Sort by"
              align="end"
              options={[
                { value: 'name', label: 'Name' },
                { value: 'employees', label: 'Most Employees' },
                { value: 'budget', label: 'Highest Budget' },
                { value: 'created', label: 'Recently Created' },
              ]}
            />
            <Segmented
              className="tm-view-seg"
              iconOnly
              size="sm"
              label="View"
              value={viewMode === 'list' ? 'list' : 'grid'}
              onChange={(value: string) => setViewMode(value as typeof viewMode)}
              items={[
                { value: 'grid', label: 'Grid view', icon: 'grid' },
                { value: 'list', label: 'List view', icon: 'list' },
              ]}
            />
          </div>
        </Card>

        {isLoading ? (
          <Card d={360}>
            <TplLoading label="Loading departments…" />
          </Card>
        ) : null}

        {!isLoading && effectiveViewMode === 'grid' ? (
          <div className="tm-card-grid">
            {filteredDepartments.map((department, index) => (
              isMobile && deleteDepartment ? (
                <SwipeActionCard
                  key={department.id}
                  onView={() => handleViewEmployees(department)}
                  onDelete={() => handleDeleteDepartment(department)}
                  primaryLabel="View Team"
                  secondaryLabel="Delete"
                >
                  <DepartmentCard
                    department={department}
                    readOnly={demoMode}
                    totalEmployees={stats.totalEmployees}
                    onEdit={editDepartment}
                    onDelete={deleteDepartment}
                    onViewEmployees={handleViewEmployees}
                    index={index}
                  />
                </SwipeActionCard>
              ) : (
                <DepartmentCard
                  key={department.id}
                  department={department}
                  readOnly={demoMode}
                  totalEmployees={stats.totalEmployees}
                  onEdit={editDepartment}
                  onDelete={deleteDepartment}
                  onViewEmployees={handleViewEmployees}
                  index={index}
                />
              )
            ))}
          </div>
        ) : !isLoading ? (
          <Card className="tm-list-card" d={360}>
            <DepartmentList
              departments={filteredDepartments}
              totalEmployees={stats.totalEmployees}
              onEdit={editDepartment}
              onDelete={deleteDepartment}
              onViewEmployees={handleViewEmployees}
              viewMode={effectiveViewMode === 'list' ? 'list' : 'table'}
            />
          </Card>
        ) : null}

        {!isLoading && filteredDepartments.length === 0 && (
          <Card d={360}>
            <TplEmpty
              icon="building"
              title="No departments found"
              body={searchQuery ? 'Try adjusting your search' : 'Create your first department to get started'}
            />
          </Card>
        )}
      </div>

      <AddDepartmentDialog
        open={isAddDialogOpen}
        onOpenChange={handleDialogClose}
        employees={employees}
        onSubmit={handleAddDepartment}
        editingDepartment={editingDepartment}
      />

      <AlertDialog
        open={Boolean(departmentToDelete)}
        onOpenChange={(open) => {
          if (!open) setDepartmentToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete department?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the{' '}
              <span className="font-semibold text-foreground">{departmentToDelete?.name}</span>{' '}
              department. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteDepartment();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Department
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isMobile && (demoMode || canCreateDepartment) && (
        <button
          type="button"
          onClick={openCreateDepartment}
          className="btn accent mobile-create-fab wtp-fab"
          aria-label="Add Department"
        >
          <Icon name="plus" size={20} />
        </button>
      )}
    </TplPage>
  );
};

export default DepartmentsPage;
