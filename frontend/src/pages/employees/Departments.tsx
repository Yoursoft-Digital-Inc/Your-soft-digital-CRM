import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Download,
  Building2,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { getStoredEmployee, isStoredEmployeeAdmin } from '@/features/auth/lib/auth-storage';
import { isDemoPath, showDemoBlockedToast } from '@/features/demo/demo-safety';
import './departments-reference.css';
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

const DepartmentReferenceArt = () => (
  <svg viewBox="0 0 640 190" fill="none" className="departments-reference-art hidden md:block" aria-hidden="true">
    <g fill="#efeaff"><ellipse cx="90" cy="34" rx="42" ry="11" /><ellipse cx="120" cy="25" rx="24" ry="7" /><ellipse cx="560" cy="30" rx="38" ry="10" /><ellipse cx="588" cy="22" rx="20" ry="6" /></g>
    <g fill="#c3b4f9"><circle cx="40" cy="70" r="3" /><circle cx="610" cy="80" r="3" /><circle cx="330" cy="14" r="2.5" /></g>
    <g fill="#d9d2f6">{[20,32,44].flatMap((y) => [200,212,224,236].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />))}</g>
    <path d="m300 44 52-20-30 34-8-8Z" fill="#b3a0fc" /><path d="m322 66 30-42-16 46-8-2Z" fill="#8a6cf6" /><path d="M250 60q30 14 52-2" stroke="#c3b4f9" strokeWidth="2" strokeDasharray="4 5" />
    <g><rect x="356" y="52" width="66" height="118" rx="6" fill="#8a6cf6" /><g fill="#efeaff">{[62,82,102,122].flatMap((y) => [364,382,400].map((x) => <rect key={`a-${x}-${y}`} x={x} y={y} width="12" height="12" rx="2" />))}</g></g>
    <g><rect x="430" y="22" width="74" height="148" rx="6" fill="#6c5ce7" /><rect x="430" y="22" width="74" height="10" rx="5" fill="#5b4bd1" /><g fill="#d9d2f6">{[42,66,90,114].flatMap((y) => [440,460,480].map((x) => <rect key={`b-${x}-${y}`} x={x} y={y} width="14" height="14" rx="2" />))}</g></g>
    <g><rect x="512" y="62" width="60" height="108" rx="6" fill="#9480f8" /><g fill="#efeaff">{[72,92,112].flatMap((y) => [520,537,554].map((x) => <rect key={`c-${x}-${y}`} x={x} y={y} width="11" height="11" rx="2" />))}</g></g>
    <g fill="#e4def9"><rect x="580" y="92" width="26" height="78" rx="4" /><rect x="330" y="102" width="22" height="68" rx="4" /></g>
    <path d="M348 170q-4-22 7-32 9 14 4 32Z" fill="#7ed491" /><path d="M341 172q-10-10-7-24 11 6 11 22Z" fill="#5cc479" /><path d="M596 170q-4-20 6-29 8 12 4 29Z" fill="#7ed491" /><path d="M604 172q10-9 7-22-10 5-10 20Z" fill="#5cc479" /><path d="M508 170q-3-16 5-24 7 10 3 24Z" fill="#5cc479" />
    <rect x="320" y="170" width="300" height="6" rx="3" fill="#e4def9" />
  </svg>
);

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
  const isAdminUser = demoMode || isStoredEmployeeAdmin(getStoredEmployee());
  const canCreateDepartment = useCanPerformAction('employees', 'create');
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

  const handleDeleteDepartment = async (department: Department) => {
    if (demoMode) {
      showDemoBlockedToast('Demo departments are read only');
      return;
    }
    if (department.employeeCount > 0) {
      toast.error(`Cannot delete ${department.name}. It has ${department.employeeCount} employees.`);
      return;
    }

    try {
      await deleteDepartmentRequest(department.id);
      setDepartments((current) => current.filter((item) => item.id !== department.id));
      toast.success(`${department.name} department has been deleted`);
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
    link.download = `departments-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);

    toast.success(`Exported ${filteredDepartments.length} department${filteredDepartments.length === 1 ? '' : 's'}`);
  };

  return (
    <div className="departments-reference-page min-h-screen space-y-6 bg-background p-4 sm:p-6" data-workspace-create-event="zodo:departments-create" {...pullHandlers}>
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
      <div className="departments-reference-head flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="departments-reference-copy">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Departments</h1>
          <p className="text-ink-2 mt-1">
            Manage organizational structure and departments
          </p>
        </div>
        <DepartmentReferenceArt />
        <div className="departments-reference-actions hidden items-center gap-3 sm:flex">
          <Button variant="outline" className="gap-2" onClick={handleExport}>
            <Download className="w-4 h-4" />
            Export
          </Button>
          <Button
            onClick={openCreateDepartment}
            className="gap-2 bg-primary hover:bg-primary/90 text-white "
          >
            <Plus className="w-4 h-4" />
            Add Department
          </Button>
        </div>
      </div>

      <div className="departments-reference-summary">
        <div className="departments-reference-stats">
          <DepartmentStats
            totalDepartments={stats.totalDepartments}
            totalEmployees={stats.totalEmployees}
            totalBudget={stats.totalBudget}
            activeManagers={stats.activeManagers}
          />
        </div>
        <section className="departments-reference-overview hidden md:flex">
          <div>
            <strong>Department Overview</strong>
            <span><i style={{ background: 'hsl(var(--primary))' }} />Active <b>{activeDepartmentCount}</b></span>
            <span><i style={{ background: 'hsl(var(--warning))' }} />Inactive <b>{departments.length - activeDepartmentCount}</b></span>
          </div>
          <div
            className="departments-reference-donut"
            style={{ background: `radial-gradient(circle, #fff 55%, transparent 57%), conic-gradient(#6c5ce7 0 ${activeDepartmentShare}%, #f59e0b ${activeDepartmentShare}% 100%)` }}
          ><Building2 size={24} /></div>
        </section>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search departments..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="pl-10 bg-card"
          />
        </div>

        <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as typeof statusFilter)}>
          <SelectTrigger className="w-full bg-card sm:w-[130px]">
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select value={headFilter} onValueChange={setHeadFilter}>
          <SelectTrigger className="w-full bg-card sm:w-[130px]">
            <SelectValue placeholder="All Heads" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Heads</SelectItem>
            {departments.filter((department, index) => department.headId && departments.findIndex((item) => item.headId === department.headId) === index).map((department) => (
              <SelectItem key={department.id} value={department.headId!}>{department.headName || department.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger className="w-full bg-card sm:w-[140px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="employees">Most Employees</SelectItem>
            <SelectItem value="budget">Highest Budget</SelectItem>
            <SelectItem value="created">Recently Created</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-1">
          <Button
            variant={viewMode === 'grid' ? 'default' : 'ghost'}
            size="icon"
            className={`h-8 w-8 ${viewMode === 'grid' ? 'bg-primary hover:bg-primary/90' : ''}`}
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button
            variant={viewMode === 'list' ? 'default' : 'ghost'}
            size="icon"
            className={`h-8 w-8 ${viewMode === 'list' ? 'bg-primary hover:bg-primary/90' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {!isLoading && effectiveViewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 sm:gap-6">
          {filteredDepartments.map((department, index) => (
            isMobile ? (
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
                  onEdit={handleEditDepartment}
                  onDelete={handleDeleteDepartment}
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
                onEdit={handleEditDepartment}
                onDelete={handleDeleteDepartment}
                onViewEmployees={handleViewEmployees}
                index={index}
              />
            )
          ))}
        </div>
      ) : !isLoading ? (
        <DepartmentList
          departments={filteredDepartments}
          totalEmployees={stats.totalEmployees}
          onEdit={handleEditDepartment}
          onDelete={handleDeleteDepartment}
          onViewEmployees={handleViewEmployees}
          viewMode={effectiveViewMode === 'list' ? 'list' : 'table'}
        />
      ) : null}

      {!isLoading && filteredDepartments.length === 0 && (
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-soft rounded-full flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-medium text-foreground mb-1">No departments found</h3>
          <p className="text-ink-2">
            {searchQuery
              ? 'Try adjusting your search'
              : 'Create your first department to get started'}
          </p>
        </div>
      )}

      <AddDepartmentDialog
        open={isAddDialogOpen}
        onOpenChange={handleDialogClose}
        employees={employees}
        onSubmit={handleAddDepartment}
        editingDepartment={editingDepartment}
      />

      {isMobile && (
        <Button
          onClick={openCreateDepartment}
          size="icon"
          className="mobile-create-fab fixed bottom-24 right-4 z-30 h-14 w-14 rounded-full bg-primary text-white shadow-lg hover:bg-primary/90 sm:hidden"
          aria-label="Add Department"
        >
          <Plus className="h-5 w-5" />
        </Button>
      )}
    </div>
  );
};

export default DepartmentsPage;
