import React, { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { endOfDay, format, startOfYear } from 'date-fns';
import { toast } from 'sonner';
import { Avatar, Card, CardHead, Chip, CountUp } from '@/components/planora/tpl/ui';
import Illustration from '@/components/planora/tpl/Illustrations';
import { hueFrom } from '@/components/planora/utils';
import { Icon, TplEmpty, TplHead, TplLoading, TplPage } from '@/pages/workspace-tpl/parts';
import {
  AddEmployeeDialog,
  Department,
  Employee,
  EmployeeStatus,
  EmploymentType,
  formatCurrency,
  getEmployeeStatusConfig,
  getEmploymentTypeConfig,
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
import './profile-planora.css';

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


const iv = (i: number) => ({ '--i': i }) as CSSProperties;

const EMPLOYEE_STATUS_TONE: Record<string, string> = {
  active: 'green',
  probation: 'amber',
  'on-leave': 'blue',
  inactive: 'muted',
};

const LEAVE_STATUS_TONE: Record<string, string> = {
  approved: 'green',
  pending: 'amber',
  rejected: 'red',
  cancelled: 'muted',
};

function ProfileInfoTile({ icon, label, value }: { icon: string; label: string; value: React.ReactNode }) {
  return (
    <div className="wtp-item pfp-tile">
      <span className="pfp-tile-ic"><Icon name={icon} size={16} stroke={2} /></span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function ProfileMetricCard({ index, title, value, unit, description, icon, tone }: {
  index: number;
  title: string;
  value: number;
  unit?: string;
  description: string;
  icon: string;
  tone: string;
}) {
  return (
    <Card className="ct-kpi profile-reference-stat-card" d={160 + index * 80} style={{ '--kc': tone }}>
      <span className="ct-kpi-ic rv" style={iv(0)}>
        <Icon name={icon} size={19} stroke={2} />
      </span>
      <div>
        <small className="rv" style={iv(1)}>{title}</small>
        <strong className="rv" style={iv(2)}>
          <CountUp value={value} delay={index * 90} />
          {unit ? <span className="ct-unit">{unit}</span> : null}
        </strong>
        <em className="rv" style={iv(3)}>{description}</em>
      </div>
    </Card>
  );
}

function ProfilePhoto({ name, src, size }: { name: string; src?: string; size: number }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <span className="avatar pfp-photo" style={{ width: size, height: size }}>
        <img src={src} alt={name} onError={() => setFailed(true)} />
      </span>
    );
  }
  return <Avatar name={name} hue={hueFrom(name)} size={size} />;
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
      <TplPage rootClass="pfp">
        <Card className="pfp-state"><TplLoading label="Loading profile..." /></Card>
      </TplPage>
    );
  }

  if (!profile || !editableEmployee) {
    return (
      <TplPage rootClass="pfp">
        <Card className="pfp-state">
          <TplEmpty
            icon="info"
            title="Profile unavailable"
            body="We couldn't load the employee profile linked to this account. Please contact your administrator if this user is missing an employee record."
            action={(
              <button type="button" className="btn outline" onClick={() => { void loadProfile(true); }}>
                Try again
              </button>
            )}
          />
        </Card>
      </TplPage>
    );
  }

  const fullName = `${editableEmployee.firstName} ${editableEmployee.lastName}`.trim();
  const editButton = (
    <button type="button" className="btn outline sm" onClick={() => setIsEditDialogOpen(true)}>
      <Icon name="pencil" size={14} /> Edit
    </button>
  );
  const cityState = [editableEmployee.address.city, editableEmployee.address.state].filter(Boolean).join(', ');

  return (
    <TplPage rootClass="pfp">
      <TplHead page="/profile" title="My Profile" eyebrow="Account" sub="Your crew record, attendance, leave, and documents in one place.">
        <button type="button" className="btn outline" onClick={() => { void loadProfile(false); }} disabled={isRefreshing}>
          <Icon name="refresh" size={16} className={isRefreshing ? 'spin' : undefined} /> Refresh
        </button>
        <button type="button" className="btn accent" onClick={() => setIsEditDialogOpen(true)}>
          <Icon name="pencil" size={16} /> Edit Profile
        </button>
      </TplHead>

      <Card className="co-card pfp-hero" d={120} style={{ '--lc': 'var(--accent)' }}>
        <span className="co-band" aria-hidden="true" />
        <div className="pfp-hero-main">
          <div className="co-top rv" style={iv(0)}>
            <ProfilePhoto name={fullName || '?'} src={editableEmployee.avatar} size={72} />
            <div className="co-name">
              <h2 className="pfp-name">{editableEmployee.firstName} {editableEmployee.lastName}</h2>
              <small>
                {editableEmployee.position || 'Team Member'}{editableEmployee.departmentName ? ` · ${editableEmployee.departmentName}` : ''}
              </small>
            </div>
          </div>
          <div className="wtp-row rv" style={iv(1)}>
            <Chip tone={EMPLOYEE_STATUS_TONE[editableEmployee.status] ?? 'muted'} dot>{statusConfig.label}</Chip>
            <Chip tone="muted">{employmentConfig.label}</Chip>
            <Chip tone="accent">{roleLabel}</Chip>
            <Chip tone="muted">{editableEmployee.employeeId}</Chip>
          </div>
          <dl className="co-stats pfp-facts rv" style={iv(2)}>
            <div><dt>Email</dt><dd>{editableEmployee.email || 'Not added yet'}</dd></div>
            <div><dt>Phone</dt><dd>{editableEmployee.phone || 'Not added yet'}</dd></div>
            <div><dt>Hire Date</dt><dd>{formatMaybeDate(profile.hireDate)}</dd></div>
            <div><dt>Address</dt><dd>{cityState || 'Not added yet'}</dd></div>
          </dl>
        </div>
        <Illustration name="crewLadder" className="pfp-hero-art" />
      </Card>

      <div className="ct-kpis wtp-kpis pfp-kpis">
        <ProfileMetricCard index={0} title="Days Worked This Year" value={daysWorked} description={`${attendanceSummary.totalWorkingDays} scheduled work days tracked this year`} icon="checkCircle" tone="var(--accent)" />
        <ProfileMetricCard index={1} title="Approved Leave Requests" value={approvedLeaveRequests.length} description={`Pending requests: ${pendingLeaveRequests.length}`} icon="calendar" tone="var(--amber)" />
        <ProfileMetricCard index={2} title="Leave Days Taken" value={leaveDaysTaken} description="Based on approved leave requests" icon="clock" tone="var(--red)" />
        <ProfileMetricCard index={3} title="Attendance Rate" value={attendanceRate} unit="%" description={`Avg. work hours: ${attendanceSummary.averageWorkHours.toFixed(1)} per day`} icon="check" tone="var(--green)" />
      </div>

      <div className="wtp-split">
        <div className="wtp-stack">
          <Card d={240}>
            <CardHead title="Work Profile" sub="Your role, compensation, reporting line, and employment setup.">{editButton}</CardHead>
            <div className="pfp-work">
              <div className="pfp-tiles">
                <ProfileInfoTile icon="crown" label="Role" value={roleLabel} />
                <ProfileInfoTile icon="briefcase" label="Position" value={editableEmployee.position || 'Not added yet'} />
                <ProfileInfoTile icon="building" label="Department" value={editableEmployee.departmentName || 'Not added yet'} />
                <ProfileInfoTile icon="dollar" label="Annual Salary" value={editableEmployee.salary > 0 ? formatCurrency(editableEmployee.salary) : 'Not added yet'} />
                <ProfileInfoTile icon="shield" label="Manager" value={editableEmployee.managerName || 'Not assigned'} />
                <ProfileInfoTile icon="clock" label="Average Check-In" value={attendanceSummary.averageCheckIn || 'No attendance yet'} />
              </div>
              <Illustration name="house" className="profile-reference-office-art pfp-art" />
            </div>
          </Card>

          <Card d={300}>
            <CardHead title="Contact And Address" sub="Primary contact details and the address stored for this employee record.">{editButton}</CardHead>
            <div className="pfp-tiles pfp-tiles-2">
              <ProfileInfoTile icon="mail" label="Email Address" value={editableEmployee.email || 'Not added yet'} />
              <ProfileInfoTile icon="phone" label="Phone Number" value={editableEmployee.phone || 'Not added yet'} />
            </div>
            <div className="wtp-item pfp-address">
              <span className="pfp-tile-ic"><Icon name="pin" size={16} stroke={2} /></span>
              <div>
                <small>Street Address</small>
                <strong>{editableEmployee.address.street || 'Not added yet'}</strong>
                <em>{[editableEmployee.address.city, editableEmployee.address.state, editableEmployee.address.zipCode].filter(Boolean).join(', ') || 'City, state, and postal code not added yet'}</em>
                <em>{editableEmployee.address.country || 'Country not added yet'}</em>
              </div>
            </div>
          </Card>

          <Card d={360}>
            <CardHead title="Emergency Contact" sub="Safety information used if someone needs to be reached urgently.">{editButton}</CardHead>
            <div className="pfp-tiles pfp-tiles-3">
              <ProfileInfoTile icon="user" label="Contact Name" value={editableEmployee.emergencyContact.name || 'Not added yet'} />
              <ProfileInfoTile icon="heart" label="Relationship" value={editableEmployee.emergencyContact.relationship || 'Not added yet'} />
              <ProfileInfoTile icon="phone" label="Emergency Phone" value={editableEmployee.emergencyContact.phone || 'Not added yet'} />
            </div>
          </Card>
        </div>

        <div className="wtp-stack">
          <Card d={280}>
            <CardHead title="Skills" />
            {editableEmployee.skills.length > 0 ? (
              <div className="wtp-row">
                {editableEmployee.skills.map((skill) => <Chip key={skill} tone="accent">{skill}</Chip>)}
              </div>
            ) : (
              <p className="wtp-muted">No skills have been added to this profile yet.</p>
            )}
          </Card>

          <Card d={340}>
            <CardHead title="Leave Snapshot" />
            {recentLeaveRequests.length > 0 ? (
              <ul className="wtp-list">
                {recentLeaveRequests.map((request) => (
                  <li key={request.id} className="wtp-item">
                    <div>
                      <strong className="pfp-cap">{request.leaveType} leave</strong>
                      <small>{formatRange(request)} · {request.totalDays} day(s)</small>
                    </div>
                    <Chip tone={LEAVE_STATUS_TONE[request.status] ?? 'muted'} dot className="pfp-cap">{request.status}</Chip>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wtp-muted">No leave requests have been recorded for this employee yet.</p>
            )}
          </Card>

          <Card d={400}>
            <CardHead title="Documents" />
            {profile.documents && profile.documents.length > 0 ? (
              <ul className="wtp-list">
                {profile.documents.map((document) => (
                  <li key={document.id} className="wtp-item">
                    <span className="pfp-tile-ic"><Icon name="file" size={16} /></span>
                    <div>
                      <strong>{document.name || 'Document'}</strong>
                      <small>{document.uploadedAt ? `Uploaded ${formatMaybeDate(document.uploadedAt)}` : 'Upload date unavailable'}</small>
                    </div>
                    {document.fileUrl ? (
                      <button
                        type="button"
                        className="btn outline sm"
                        onClick={() => window.open(document.fileUrl, '_blank', 'noopener,noreferrer')}
                      >
                        <Icon name="download" size={14} /> Open
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wtp-muted">No employee documents have been uploaded yet.</p>
            )}
          </Card>

          <Card d={460} className="pfp-promo">
            <Illustration name="roofMeasure" className="pfp-promo-art" />
            <strong>Everything about this employee, all in one place</strong>
            <small>Manage your profile, attendance, leave, and documents with ease.</small>
            <Link to={dashboardPath} className="btn soft sm">Go to Dashboard <Icon name="arrowRight" size={14} /></Link>
          </Card>
        </div>
      </div>

      <AddEmployeeDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        departments={ensureDepartmentOption(departments, profile)}
        onSubmit={handleEditProfile}
        editingEmployee={editableEmployee}
      />
    </TplPage>
  );
};

export default ProfilePage;
