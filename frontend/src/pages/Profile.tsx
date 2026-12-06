import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { endOfDay, format, startOfYear } from 'date-fns';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  Clock3,
  Download,
  Edit,
  HeartHandshake,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Shield,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AddEmployeeDialog,
  Department,
  Employee,
  EmployeeStatus,
  EmploymentType,
  formatCurrency,
  getEmployeeStatusConfig,
  getEmploymentTypeConfig,
  getInitials,
} from '@/components/employees';
import { getStoredEmployee, getStoredEmployeeRoleName } from '@/features/auth/lib/auth-storage';
import {
  AttendanceSummaryEntity,
  DepartmentEntity,
  EmployeeProfileEntity,
  LeaveRequestEntity,
  getMyAttendanceSummary,
  getMyDepartments,
  getMyEmployeeProfile,
  getMyLeaveRequests,
  updateMyEmployeeProfile,
} from '@/features/users';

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
};

const EMPTY_SUMMARY: AttendanceSummaryEntity = {
  totalEmployees: 0,
  presentCount: 0,
  absentCount: 0,
  lateCount: 0,
  halfDayCount: 0,
  onLeaveCount: 0,
  totalWorkingDays: 0,
  averageCheckIn: null,
  averageWorkHours: 0,
  overtimeHours: 0,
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

const buildFallbackDepartment = (name: string): Department => {
  const label = name.trim() || 'Unassigned';
  const compact = label.replace(/[^a-z0-9]/gi, '').toUpperCase();

  return {
    id: `profile-${normalizeDepartmentName(label).replace(/[^a-z0-9]+/g, '-') || 'unassigned'}`,
    name: label,
    code: (compact || 'UNASS').slice(0, 5),
    description: `${label} department`,
    employeeCount: 0,
    budget: 0,
    color: '#8b5cf6',
    createdAt: new Date(),
    isActive: true,
  };
};

const mapDepartmentData = (data: DepartmentEntity[]): Department[] =>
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

const ensureDepartmentOption = (departments: Department[], profile: EmployeeProfileEntity | null): Department[] => {
  const nextDepartments = [...departments];
  const profileDepartmentName = profile?.department?.trim() || '';

  if (!nextDepartments.length) {
    nextDepartments.push(buildFallbackDepartment(profileDepartmentName));
    return nextDepartments;
  }

  if (
    profileDepartmentName
    && !nextDepartments.some(
      (department) => normalizeDepartmentName(department.name) === normalizeDepartmentName(profileDepartmentName),
    )
  ) {
    nextDepartments.unshift(buildFallbackDepartment(profileDepartmentName));
  }

  return nextDepartments;
};

const mapProfileToEmployee = (profile: EmployeeProfileEntity, departments: Department[]): Employee => {
  const departmentName = profile.department || '';
  const matchedDepartment = departments.find(
    (department) => normalizeDepartmentName(department.name) === normalizeDepartmentName(departmentName),
  );

  return {
    id: profile.id,
    employeeId: profile.employeeNumber || `EMP${String(profile.id || '').slice(0, 4)}`,
    firstName: profile.user?.firstName || '',
    lastName: profile.user?.lastName || '',
    email: profile.user?.email || '',
    phone: profile.phone || '',
    avatar: profile.user?.avatar || undefined,
    position: profile.position || '',
    departmentId: matchedDepartment?.id || departments[0]?.id || buildFallbackDepartment(departmentName).id,
    departmentName,
    managerId: profile.managerId || undefined,
    managerName: profile.managerName || undefined,
    status: normalizeEmployeeStatus(profile.employmentStatus, profile.isActive),
    employmentType: normalizeEmploymentType(profile.employmentType),
    joinDate: toSafeDate(profile.hireDate || profile.createdAt || null),
    salary: Number(profile.salary || 0),
    skills: profile.skills || [],
    address: {
      street: profile.address?.street || '',
      city: profile.address?.city || '',
      state: profile.address?.state || '',
      zipCode: profile.address?.zipCode || '',
      country: profile.address?.country || '',
    },
    emergencyContact: {
      name: profile.emergencyContact?.name || '',
      relationship: profile.emergencyContact?.relationship || '',
      phone: profile.emergencyContact?.phone || '',
    },
    documents: (profile.documents || []).map((document) => ({
      id: document.id,
      name: document.name || 'Document',
      type: document.type || 'file',
      uploadedAt: new Date(document.uploadedAt || Date.now()),
    })),
    performance: {
      rating: 0,
      lastReviewDate: new Date(),
      nextReviewDate: new Date(),
    },
  };
};

const buildEmployeePayload = (data: EmployeeFormPayload, departmentName?: string) => ({
  firstName: data.firstName.trim(),
  lastName: data.lastName.trim(),
  email: data.email.trim().toLowerCase(),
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
    street: data.street?.trim() || '',
    city: data.city?.trim() || '',
    state: data.state?.trim() || '',
    zipCode: data.zipCode?.trim() || '',
    country: data.country?.trim() || '',
  },
  emergencyContact: {
    name: data.emergencyName?.trim() || '',
    relationship: data.emergencyRelationship?.trim() || '',
    phone: data.emergencyPhone?.trim() || '',
  },
});

const persistProfileSession = (profile: EmployeeProfileEntity) => {
  try {
    const storedUser = JSON.parse(window.localStorage.getItem('user') || '{}');
    window.localStorage.setItem('user', JSON.stringify({
      ...storedUser,
      id: profile.user?.id || storedUser.id,
      firstName: profile.user?.firstName || storedUser.firstName,
      lastName: profile.user?.lastName || storedUser.lastName,
      email: profile.user?.email || storedUser.email,
      avatar: profile.user?.avatar || storedUser.avatar,
      phone: profile.phone || storedUser.phone,
    }));

    const storedEmployee = JSON.parse(window.localStorage.getItem('employee') || '{}');
    window.localStorage.setItem('employee', JSON.stringify({
      ...storedEmployee,
      id: profile.id,
      employeeNumber: profile.employeeNumber,
      department: profile.department,
      position: profile.position,
      role: profile.role ? { ...(storedEmployee.role || {}), ...profile.role } : storedEmployee.role,
      roleName: profile.role?.name || storedEmployee.roleName,
    }));
  } catch {
    // Ignore session persistence errors so the saved profile still succeeds.
  }
};

const formatRange = (leave: LeaveRequestEntity): string => {
  const start = new Date(leave.startDate);
  const end = new Date(leave.endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${leave.startDate} - ${leave.endDate}`;
  }

  return `${format(start, 'MMM d, yyyy')} - ${format(end, 'MMM d, yyyy')}`;
};

const toSafeDate = (value?: string | null, fallback?: Date): Date => {
  const candidate = value ? new Date(value) : null;
  if (candidate && !Number.isNaN(candidate.getTime())) {
    return candidate;
  }

  return fallback || new Date();
};

const formatMaybeDate = (value?: string | null): string => {
  const candidate = value ? new Date(value) : null;
  if (!candidate || Number.isNaN(candidate.getTime())) {
    return 'Not added yet';
  }

  return format(candidate, 'MMM d, yyyy');
};

const PROFILE_ART_PATH = '/assets/zodo-reference/profile';

function ProfileInfoTile({ icon: Icon, label, value, tone = 'purple', className = '', detail }: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  tone?: 'purple' | 'blue' | 'cyan' | 'green';
  className?: string;
  detail?: React.ReactNode;
}) {
  return <div className={`profile-reference-info-tile ${className}`}>
    <span className={`profile-reference-info-icon ${tone}`}><Icon size={16} /></span>
    <div className="min-w-0"><small>{label}</small><strong>{value}</strong>{detail}</div>
  </div>;
}

function ProfileMetricCard({ index, title, value, description, sparkline, stroke }: {
  index: number;
  title: string;
  value: string | number;
  description: string;
  sparkline: string;
  stroke: string;
}) {
  return <article className="profile-reference-stat-card">
    <div className="profile-reference-stat-top"><img src={`${PROFILE_ART_PATH}/stat-${index}.svg`} alt="" /><h3>{title}</h3></div>
    <p className="profile-reference-stat-number">{value}</p>
    <p className="profile-reference-stat-description">{description}</p>
    <svg className="profile-reference-stat-sparkline" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={sparkline} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" /></svg>
  </article>;
}

const ProfilePage: React.FC = () => {
  const { pathname } = useLocation();
  const dashboardPath = pathname.startsWith('/demo/') ? '/demo/dashboard' : '/dashboard';
  const [profile, setProfile] = useState<EmployeeProfileEntity | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<AttendanceSummaryEntity>(EMPTY_SUMMARY);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestEntity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  const loadProfile = useCallback(async (showLoader: boolean) => {
    if (showLoader) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const now = new Date();
      const [profileData, leaveData, summaryData, departmentData] = await Promise.all([
        getMyEmployeeProfile(),
        getMyLeaveRequests(),
        getMyAttendanceSummary({
          dateFrom: startOfYear(now).toISOString(),
          dateTo: endOfDay(now).toISOString(),
        }),
        getMyDepartments().catch(() => []),
      ]);

      setProfile(profileData);
      setLeaveRequests(leaveData);
      setAttendanceSummary(summaryData);
      setDepartments(ensureDepartmentOption(mapDepartmentData(departmentData), profileData));
      persistProfileSession(profileData);
    } catch (error) {
      console.error('Failed to load profile:', error);
      toast.error(getErrorMessage(error, 'Failed to load your profile'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile(true);
  }, [loadProfile]);

  const editableEmployee = useMemo(() => (
    profile ? mapProfileToEmployee(profile, ensureDepartmentOption(departments, profile)) : undefined
  ), [departments, profile]);

  const roleLabel = profile?.role?.name || getStoredEmployeeRoleName(getStoredEmployee()) || 'Team Member';
  const statusConfig = getEmployeeStatusConfig(editableEmployee?.status || 'active');
  const employmentConfig = getEmploymentTypeConfig(editableEmployee?.employmentType || 'full-time');

  const approvedLeaveRequests = useMemo(
    () => leaveRequests.filter((request) => request.status === 'approved'),
    [leaveRequests],
  );
  const pendingLeaveRequests = useMemo(
    () => leaveRequests.filter((request) => request.status === 'pending'),
    [leaveRequests],
  );
  const recentLeaveRequests = useMemo(
    () => [...leaveRequests].sort((a, b) => (
      new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()
    )).slice(0, 5),
    [leaveRequests],
  );

  const daysWorked = attendanceSummary.presentCount + attendanceSummary.lateCount + attendanceSummary.halfDayCount;
  const leaveDaysTaken = approvedLeaveRequests.reduce((total, request) => total + Number(request.totalDays || 0), 0);
  const attendanceRate = attendanceSummary.totalWorkingDays > 0
    ? Math.round((daysWorked / attendanceSummary.totalWorkingDays) * 100)
    : 0;

  const handleEditProfile = async (data: EmployeeFormPayload) => {
    const selectedDepartment = ensureDepartmentOption(departments, profile).find(
      (department) => department.id === data.departmentId,
    );

    try {
      const updatedProfile = await updateMyEmployeeProfile(buildEmployeePayload(data, selectedDepartment?.name));
      setProfile(updatedProfile);
      setDepartments((current) => ensureDepartmentOption(current, updatedProfile));
      persistProfileSession(updatedProfile);
      toast.success('Profile updated successfully');
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update your profile'));
      return false;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="flex min-h-[60vh] items-center justify-center rounded-md border border-[rgba(15,23,42,0.06)] bg-card">
          <div className="flex items-center gap-3 text-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-sm font-medium">Loading profile...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!profile || !editableEmployee) {
    return (
      <div className="min-h-screen bg-background p-6">
        <Card className="mx-auto max-w-3xl rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-500">
              <AlertTriangle className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold text-foreground">Profile unavailable</h1>
              <p className="max-w-xl text-sm text-muted-foreground">
                We couldn&apos;t load the employee profile linked to this account. Please contact your administrator if this user is missing an employee record.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => { void loadProfile(true); }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="profile-reference-page min-h-screen bg-background p-6">
      <div className="profile-reference-content mx-auto max-w-7xl space-y-4">
        <section className="profile-reference-hero">
          <svg className="profile-reference-hero-deco" viewBox="0 0 900 260" fill="none" preserveAspectRatio="none" aria-hidden="true">
            <g fill="#fff" opacity=".5"><circle cx="60" cy="46" r="2.4" /><circle cx="80" cy="46" r="2.4" /><circle cx="100" cy="46" r="2.4" /><circle cx="120" cy="46" r="2.4" /><circle cx="60" cy="66" r="2.4" /><circle cx="80" cy="66" r="2.4" /><circle cx="100" cy="66" r="2.4" /><circle cx="120" cy="66" r="2.4" /></g>
            <path d="M140 210c180-90 340-20 500-120S860 60 900 40M120 230c200-80 400-20 580-120s180-30 200-40" stroke="#fff" strokeOpacity=".2" strokeWidth="1.5" />
          </svg>
          <div className="profile-reference-hero-actions">
            <Button type="button" variant="outline" onClick={() => { void loadProfile(false); }}>
              {isRefreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh
            </Button>
            <Button type="button" onClick={() => setIsEditDialogOpen(true)}><Edit className="h-4 w-4" /> Edit Profile</Button>
          </div>
          <div className="profile-reference-identity">
            <Avatar className="profile-reference-avatar h-28 w-28 border-4 border-white shadow-lg">
                  <AvatarImage src={editableEmployee.avatar} alt={`${editableEmployee.firstName} ${editableEmployee.lastName}`} />
                  <AvatarFallback className="bg-[#0f95b3] text-2xl text-white">
                    {getInitials(editableEmployee.firstName, editableEmployee.lastName)}
                  </AvatarFallback>
                  <i className="profile-reference-avatar-dot" aria-hidden="true" />
                </Avatar>
            <div className="profile-reference-identity-copy">
              <h1>{editableEmployee.firstName} {editableEmployee.lastName}</h1>
              <p>{editableEmployee.position || 'Team Member'}{editableEmployee.departmentName ? ` · ${editableEmployee.departmentName}` : ''}</p>
              <div className="profile-reference-pills">
                <span className="active"><i aria-hidden="true" />{statusConfig.label}</span>
                <span className="employment">{employmentConfig.label}</span>
                <span className="role">{roleLabel}</span>
                <span className="employee">{editableEmployee.employeeId}</span>
              </div>
            </div>
          </div>
          <div className="profile-reference-hero-art"><img src={`${PROFILE_ART_PATH}/hero.svg`} alt="" /></div>
        </section>

        <section className="profile-reference-summary">
          <div>
            <span><i className="indigo"><Mail /></i>Email</span>
            <strong>{editableEmployee.email || 'Not added yet'}</strong>
          </div>
          <div>
            <span><i className="blue"><Phone /></i>Phone</span>
            <strong>{editableEmployee.phone || 'Not added yet'}</strong>
          </div>
          <div>
            <span><i className="purple"><CalendarDays /></i>Hire Date</span>
            <strong>{formatMaybeDate(profile.hireDate)}</strong>
          </div>
          <div>
            <span><i className="violet"><MapPin /></i>Address</span>
            <strong>{[editableEmployee.address.city, editableEmployee.address.state].filter(Boolean).join(', ') || 'Not added yet'}</strong>
          </div>
          <div className="profile-reference-summary-art"><img src={`${PROFILE_ART_PATH}/summary.svg`} alt="" /></div>
        </section>

        <div className="profile-reference-stats">
          <ProfileMetricCard index={1} title="Days Worked This Year" value={daysWorked} description={`${attendanceSummary.totalWorkingDays} scheduled work days tracked this year`} sparkline="0,30 20,26 40,29 60,20 80,24 100,15 120,19 140,12 160,16 180,8 200,12" stroke="#60a5fa" />
          <ProfileMetricCard index={2} title="Approved Leave Requests" value={approvedLeaveRequests.length} description={`Pending requests: ${pendingLeaveRequests.length}`} sparkline="0,32 25,30 50,31 75,27 100,29 125,24 150,26 175,20 200,22" stroke="#fb923c" />
          <ProfileMetricCard index={3} title="Leave Days Taken" value={leaveDaysTaken} description="Based on approved leave requests" sparkline="0,34 25,32 50,33 75,30 100,31 125,26 150,28 175,18 200,10" stroke="#f87171" />
          <ProfileMetricCard index={4} title="Attendance Rate" value={`${attendanceRate}%`} description={`Avg. work hours: ${attendanceSummary.averageWorkHours.toFixed(1)} per day`} sparkline="0,30 25,24 50,28 75,18 100,24 125,14 150,20 175,10 200,6" stroke="#4ade80" />
        </div>

        <div className="profile-reference-body grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="profile-reference-main space-y-4">
            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg text-foreground">Work Profile</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Your role, compensation, reporting line, and employment setup.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setIsEditDialogOpen(true)}>
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
              </CardHeader>
              <CardContent className="profile-reference-work-wrap">
                <div className="profile-reference-tiles">
                  <ProfileInfoTile icon={UserCircle2} label="Role" value={roleLabel} />
                  <ProfileInfoTile icon={Briefcase} label="Position" value={editableEmployee.position || 'Not added yet'} tone="blue" />
                  <ProfileInfoTile icon={Building2} label="Department" value={editableEmployee.departmentName || 'Not added yet'} tone="cyan" />
                  <ProfileInfoTile icon={Wallet} label="Annual Salary" value={editableEmployee.salary > 0 ? formatCurrency(editableEmployee.salary) : 'Not added yet'} tone="green" />
                  <ProfileInfoTile icon={Shield} label="Manager" value={editableEmployee.managerName || 'Not assigned'} />
                  <ProfileInfoTile icon={Clock3} label="Average Check-In" value={attendanceSummary.averageCheckIn || 'No attendance yet'} tone="cyan" />
                </div>
                <img className="profile-reference-office-art" src={`${PROFILE_ART_PATH}/office.svg`} alt="" />
              </CardContent>
            </Card>

            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg text-foreground">Contact And Address</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Primary contact details and the address stored for this employee record.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setIsEditDialogOpen(true)}>
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
              </CardHeader>
              <CardContent className="profile-reference-contact-grid">
                <ProfileInfoTile icon={Mail} label="Email Address" value={editableEmployee.email || 'Not added yet'} />
                <ProfileInfoTile icon={Phone} label="Phone Number" value={editableEmployee.phone || 'Not added yet'} tone="green" />
                <div className="profile-reference-address-tile">
                  <ProfileInfoTile icon={MapPin} label="Street Address" value={editableEmployee.address.street || 'Not added yet'} detail={<><em>{[editableEmployee.address.city, editableEmployee.address.state, editableEmployee.address.zipCode].filter(Boolean).join(', ') || 'City, state, and postal code not added yet'}</em><em>{editableEmployee.address.country || 'Country not added yet'}</em></>} />
                  <img src={`${PROFILE_ART_PATH}/map.svg`} alt="" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg text-foreground">Emergency Contact</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Safety information used if someone needs to be reached urgently.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setIsEditDialogOpen(true)}>
                  <Edit className="mr-2 h-4 w-4" />
                  Edit
                </Button>
              </CardHeader>
              <CardContent className="profile-reference-emergency-content">
                <div className="profile-reference-emergency-grid">
                  <ProfileInfoTile icon={UserCircle2} label="Contact Name" value={editableEmployee.emergencyContact.name || 'Not added yet'} />
                  <ProfileInfoTile icon={HeartHandshake} label="Relationship" value={editableEmployee.emergencyContact.relationship || 'Not added yet'} tone="blue" />
                  <ProfileInfoTile icon={Phone} label="Emergency Phone" value={editableEmployee.emergencyContact.phone || 'Not added yet'} tone="cyan" />
                </div>
                <img className="profile-reference-emergency-art" src={`${PROFILE_ART_PATH}/emergency.svg`} alt="" />
              </CardContent>
            </Card>
          </div>

          <div className="profile-reference-rail space-y-4">
            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Skills</CardTitle>
              </CardHeader>
              <img className="profile-reference-rail-art" src={`${PROFILE_ART_PATH}/rail-1.svg`} alt="" />
              <CardContent>
                {editableEmployee.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {editableEmployee.skills.map((skill) => (
                      <Badge
                        key={skill}
                        variant="secondary"
                        className="bg-primary/10 text-primary hover:bg-primary/15"
                      >
                        {skill}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No skills have been added to this profile yet.</p>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Leave Snapshot</CardTitle>
              </CardHeader>
              <img className="profile-reference-rail-art" src={`${PROFILE_ART_PATH}/rail-2.svg`} alt="" />
              <CardContent className="space-y-4">
                {recentLeaveRequests.length > 0 ? (
                  recentLeaveRequests.map((request) => (
                    <div
                      key={request.id}
                      className="rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium capitalize text-foreground">{request.leaveType} leave</p>
                          <p className="mt-1 text-sm text-muted-foreground">{formatRange(request)}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{request.totalDays} day(s)</p>
                        </div>
                        <Badge
                          variant="outline"
                          className="border-[rgba(15,23,42,0.08)] bg-card capitalize text-ink-2"
                        >
                          {request.status}
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No leave requests have been recorded for this employee yet.</p>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg text-foreground">Documents</CardTitle>
              </CardHeader>
              <img className="profile-reference-rail-art" src={`${PROFILE_ART_PATH}/rail-3.svg`} alt="" />
              <CardContent className="space-y-3">
                {profile.documents && profile.documents.length > 0 ? (
                  profile.documents.map((document) => (
                    <div
                      key={document.id}
                      className="flex items-center justify-between rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4"
                    >
                      <div>
                        <p className="font-medium text-foreground">{document.name || 'Document'}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {document.uploadedAt ? `Uploaded ${formatMaybeDate(document.uploadedAt)}` : 'Upload date unavailable'}
                        </p>
                      </div>
                      {document.fileUrl ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(document.fileUrl, '_blank', 'noopener,noreferrer')}
                        >
                          <Download className="mr-2 h-4 w-4" />
                          Open
                        </Button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No employee documents have been uploaded yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
        <section className="profile-reference-promo">
          <div>
            <h2>Everything about this employee, all in one place</h2>
            <p>Manage your profile, attendance, leave, and documents with ease.</p>
            <Link to={dashboardPath} className="profile-reference-promo-button">Go to Dashboard <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <img src={`${PROFILE_ART_PATH}/promo.svg`} alt="" />
        </section>
      </div>

      <AddEmployeeDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        departments={ensureDepartmentOption(departments, profile)}
        onSubmit={handleEditProfile}
        editingEmployee={editableEmployee}
      />
    </div>
  );
};

export default ProfilePage;
