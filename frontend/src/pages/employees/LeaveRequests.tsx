import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { localDateStamp } from "@/pages/reports/report-dates";
import { endOfDay, endOfMonth, startOfDay, startOfMonth } from 'date-fns';
import { useLocation } from 'react-router-dom';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Avatar, Card, Chip, SearchInput, Segmented, Select as TplSelect } from '@/components/planora/tpl/ui';
import Illustration from '@/components/planora/tpl/Illustrations';
import { hueFrom } from '@/components/planora/utils';
import { Icon, TplEmpty, TplLoading, TplPage } from '@/pages/workspace-tpl/parts';
import { TeamCardHead, TeamHead } from './team-kit';
import { toast } from 'sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import {
  LeaveStats,
  LeaveRequestCard,
  LeaveRequestTable,
  LeaveBalanceCard,
  LeaveCalendar,
  AddLeaveRequestDialog,
  AttendanceRecord,
  LeaveBalance,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
} from '@/components/employees';
import { getStoredEmployee } from '@/features/auth/lib/auth-storage';
import { useHasPermission } from '@/hooks/usePermissionAccess';
import { isDemoPath, showDemoBlockedToast } from '@/features/demo/demo-safety';
import './team-planora.css';
import {
  AttendanceEntity,
  LeaveRequestEntity,
  createLeaveRequest,
  getMyAttendanceRecords,
  getLeaveRequests,
  getMyLeaveRequests,
  reviewLeaveRequest,
} from '@/features/users';

const SUPPORTED_LEAVE_TYPES: LeaveType[] = ['annual', 'sick', 'personal', 'unpaid'];

const DEFAULT_LEAVE_TOTALS: Record<LeaveType, number> = {
  annual: 12,
  sick: 10,
  personal: 5,
  maternity: 0,
  paternity: 0,
  unpaid: 0,
  bereavement: 3,
};

type LeaveRequestFormValues = {
  leaveType: 'annual' | 'sick' | 'personal' | 'unpaid';
  startDate: string;
  endDate: string;
  reason: string;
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

const toLeaveRequest = (request: LeaveRequestEntity): LeaveRequest => ({
  id: request.id,
  employeeId: request.employeeId,
  employeeName: request.employeeName,
  employeeAvatar: request.employeeAvatar || undefined,
  employeePosition: request.employeePosition,
  departmentName: request.departmentName,
  leaveType: request.leaveType,
  startDate: new Date(request.startDate),
  endDate: new Date(request.endDate),
  totalDays: Number(request.totalDays || 0),
  reason: request.reason,
  status: request.status,
  appliedAt: new Date(request.appliedAt),
  approvedBy: request.approvedBy,
  approvedAt: request.approvedAt ? new Date(request.approvedAt) : undefined,
  rejectionReason: request.rejectionReason,
});

const toAttendanceRecord = (record: AttendanceEntity): AttendanceRecord => ({
  id: record.id,
  employeeId: record.employeeId,
  employeeName: record.employeeName,
  employeeAvatar: record.employeeAvatar || undefined,
  date: new Date(record.date),
  checkIn: record.checkIn ? new Date(record.checkIn) : undefined,
  checkOut: record.checkOut ? new Date(record.checkOut) : undefined,
  status: record.status,
  workHours: Number(record.workHours || 0),
  workMinutes: Number(record.workMinutes || 0),
  overtime: Number(record.overtime || 0),
  overtimeMinutes: Number(record.overtimeMinutes || 0),
  breakMinutes: Number(record.breakMinutes || 0),
  notes: record.notes || undefined,
  location: record.location,
  isRemote: record.isRemote,
  clockInLat: typeof record.clockInLat === 'number' ? record.clockInLat : null,
  clockInLng: typeof record.clockInLng === 'number' ? record.clockInLng : null,
  clockOutLat: typeof record.clockOutLat === 'number' ? record.clockOutLat : null,
  clockOutLng: typeof record.clockOutLng === 'number' ? record.clockOutLng : null,
});

const deriveLeaveBalances = (requests: LeaveRequest[]): LeaveBalance[] => (
  SUPPORTED_LEAVE_TYPES.map((type) => {
    const used = requests
      .filter((request) => request.leaveType === type && request.status === 'approved')
      .reduce((sum, request) => sum + request.totalDays, 0);
    const pending = requests
      .filter((request) => request.leaveType === type && request.status === 'pending')
      .reduce((sum, request) => sum + request.totalDays, 0);
    const total = DEFAULT_LEAVE_TOTALS[type];

    return {
      type,
      total,
      used,
      pending,
      available: Math.max(total - used - pending, 0),
      unlimited: type === 'unpaid',
    };
  })
);

const LeaveRequestsPage: React.FC = () => {
  const { isMobile } = useIsMobile();
  const storedEmployee = getStoredEmployee();
  const currentEmployeeId = typeof storedEmployee?.id === 'string' ? storedEmployee.id : undefined;
  const { pathname } = useLocation();
  const demoMode = isDemoPath(pathname);
  // Team leave follows the role's permissions, like the API: employees.view
  // lists everyone's requests, employees.update approves or rejects them.
  const canViewTeamLeave = useHasPermission('employees.view');
  const canReviewLeave = useHasPermission('employees.update');
  const isAdminUser = demoMode || canViewTeamLeave;

  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeaveStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<LeaveType | 'all'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [activeTab, setActiveTab] = useState('all');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const openCreateLeaveRequest = useCallback(() => {
    if (demoMode) return showDemoBlockedToast('Demo leave requests are read only');
    setIsAddDialogOpen(true);
  }, [demoMode]);

  useEffect(() => {
    window.addEventListener('zodo:leave-requests-create', openCreateLeaveRequest);
    return () => window.removeEventListener('zodo:leave-requests-create', openCreateLeaveRequest);
  }, [openCreateLeaveRequest]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [calendarAttendance, setCalendarAttendance] = useState<AttendanceRecord[]>([]);
  const effectiveViewMode = isMobile ? 'cards' : viewMode;

  const refreshData = useCallback(async (showErrorToast = true) => {
    try {
      const data = isAdminUser
        ? await getLeaveRequests()
        : await getMyLeaveRequests();
      setLeaveRequests(data.map(toLeaveRequest));
    } catch (error) {
      console.error('Failed to load leave requests:', error);
      if (showErrorToast) {
        toast.error(getErrorMessage(error, 'Failed to load leave requests'));
      }
    }
  }, [isAdminUser]);

  const refreshCalendarAttendance = useCallback(async (month: Date, showErrorToast = true) => {
    if (isAdminUser || !currentEmployeeId) {
      setCalendarAttendance([]);
      return;
    }

    try {
      const data = await getMyAttendanceRecords({
        dateFrom: startOfDay(startOfMonth(month)).toISOString(),
        dateTo: endOfDay(endOfMonth(month)).toISOString(),
      });
      setCalendarAttendance(data.map(toAttendanceRecord));
    } catch (error) {
      console.error('Failed to load leave calendar attendance:', error);
      if (showErrorToast) {
        toast.error(getErrorMessage(error, 'Failed to load leave calendar attendance'));
      }
    }
  }, [currentEmployeeId, isAdminUser]);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      await refreshData(false);
      setIsLoading(false);
    };

    load();
  }, [refreshData]);

  useEffect(() => {
    refreshCalendarAttendance(calendarMonth, false);
  }, [calendarMonth, refreshCalendarAttendance]);

  const myLeaveRequests = useMemo(() => {
    if (!currentEmployeeId) {
      return [];
    }

    return leaveRequests.filter((request) => request.employeeId === currentEmployeeId);
  }, [currentEmployeeId, leaveRequests]);

  const leaveBalances = useMemo(
    () => deriveLeaveBalances(myLeaveRequests),
    [myLeaveRequests],
  );

  const stats = useMemo(() => {
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();

    const thisMonthRequests = leaveRequests.filter((request) => (
      request.appliedAt.getMonth() === thisMonth
      && request.appliedAt.getFullYear() === thisYear
    ));

    return {
      pendingRequests: leaveRequests.filter((request) => request.status === 'pending').length,
      approvedThisMonth: thisMonthRequests.filter((request) => request.status === 'approved').length,
      rejectedThisMonth: thisMonthRequests.filter((request) => request.status === 'rejected').length,
      employeesOnLeave: leaveRequests.filter((request) => {
        if (request.status !== 'approved') {
          return false;
        }

        return now >= request.startDate && now <= request.endDate;
      }).length,
    };
  }, [leaveRequests]);

  const filteredRequests = useMemo(() => {
    let result = [...leaveRequests];

    switch (activeTab) {
      case 'pending':
        result = result.filter((request) => request.status === 'pending');
        break;
      case 'approved':
        result = result.filter((request) => request.status === 'approved');
        break;
      case 'rejected':
        result = result.filter((request) => request.status === 'rejected');
        break;
      default:
        break;
    }

    if (statusFilter !== 'all') {
      result = result.filter((request) => request.status === statusFilter);
    }

    if (typeFilter !== 'all') {
      result = result.filter((request) => request.leaveType === typeFilter);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      result = result.filter((request) => (
        request.employeeName.toLowerCase().includes(query)
        || request.reason.toLowerCase().includes(query)
        || request.departmentName.toLowerCase().includes(query)
      ));
    }

    result.sort((a, b) => b.appliedAt.getTime() - a.appliedAt.getTime());
    return result;
  }, [activeTab, leaveRequests, searchQuery, statusFilter, typeFilter]);

  const getTabCount = (tab: string) => {
    switch (tab) {
      case 'pending':
        return leaveRequests.filter((request) => request.status === 'pending').length;
      case 'approved':
        return leaveRequests.filter((request) => request.status === 'approved').length;
      case 'rejected':
        return leaveRequests.filter((request) => request.status === 'rejected').length;
      default:
        return leaveRequests.length;
    }
  };

  const exportRequests = () => {
    const headers = ['Employee', 'Department', 'Leave Type', 'Start Date', 'End Date', 'Total Days', 'Status', 'Reason'];
    const rows = filteredRequests.map((request) => [
      request.employeeName,
      request.departmentName,
      request.leaveType,
      request.startDate.toISOString().slice(0, 10),
      request.endDate.toISOString().slice(0, 10),
      String(request.totalDays),
      request.status,
      request.reason,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `leave-requests-${localDateStamp()}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredRequests.length} leave request${filteredRequests.length === 1 ? '' : 's'}`);
  };

  const handleApprove = async (request: LeaveRequest) => {
    if (demoMode) return showDemoBlockedToast('Demo leave requests are read only');
    if (isActionLoading) return;
    if (!window.confirm(`Approve ${request.leaveType} leave for ${request.employeeName}?`)) return;
    setIsActionLoading(true);
    try {
      await reviewLeaveRequest(request.id, { status: 'approved' });
      await refreshData(false);
      toast.success(`Leave request for ${request.employeeName} approved`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to approve leave request'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleReject = async (request: LeaveRequest) => {
    if (demoMode) return showDemoBlockedToast('Demo leave requests are read only');
    if (isActionLoading) return;
    if (!window.confirm(`Reject ${request.leaveType} leave for ${request.employeeName}?`)) return;
    setIsActionLoading(true);
    try {
      await reviewLeaveRequest(request.id, {
        status: 'rejected',
        reviewNote: `Rejected by ${isAdminUser ? 'admin' : 'reviewer'}`,
      });
      await refreshData(false);
      toast.success(`Leave request for ${request.employeeName} rejected`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to reject leave request'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleViewDetails = (request: LeaveRequest) => {
    const dateRange = `${request.startDate.toLocaleDateString()} - ${request.endDate.toLocaleDateString()}`;
    toast.info(`${request.employeeName}: ${request.leaveType} leave, ${dateRange}`);
  };

  const handleAddLeaveRequest = async (data: LeaveRequestFormValues) => {
    if (demoMode) return showDemoBlockedToast('Demo leave requests are read only');
    try {
      await createLeaveRequest(data);
      await refreshData(false);
      toast.success('Leave request submitted successfully');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to submit leave request'));
      throw error;
    }
  };

  const upcomingLeaves = useMemo(() => (
    leaveRequests
      .filter((request) => request.status === 'approved' && request.startDate > new Date())
      .slice(0, 3)
  ), [leaveRequests]);

  const leaveTabs = [
    { value: 'all', label: 'All', count: getTabCount('all') },
    { value: 'pending', label: 'Pending', icon: 'clock', count: getTabCount('pending') },
    { value: 'approved', label: 'Approved', icon: 'checkCircle' },
    { value: 'rejected', label: 'Rejected', icon: 'close' },
  ];

  return (
    <TplPage
      rootClass={`tm-page tm-leave${isAdminUser ? ' tm-leave-admin' : ''}`}
      testId="leave-requests-page"
    >
      <div className="tm-pull" data-workspace-create-event="zodo:leave-requests-create">
        <TeamHead
          title="Leave Requests"
          eyebrow="Team"
          sub={isAdminUser ? 'Manage and approve crew and office leave requests' : 'Apply for leave and track your approval status'}
        >
          <button type="button" className="btn outline" onClick={exportRequests} disabled={isLoading || filteredRequests.length === 0}>
            <Icon name="download" size={16} /> Export
          </button>
        </TeamHead>

        <section className="tm-hero card" style={{ '--d': '120ms' } as React.CSSProperties}>
          <div className="tm-hero-copy">
            <span className="page-eyebrow">Time off</span>
            <h2>Plan crew coverage before the next roof goes on</h2>
            <p>Track, approve and plan leave so every job keeps a full crew.</p>
          </div>
          <Illustration name="crewLadder" className="tm-hero-art" />
          <div className="tm-hero-stats">
            <LeaveStats
              pendingRequests={stats.pendingRequests}
              approvedThisMonth={stats.approvedThisMonth}
              rejectedThisMonth={stats.rejectedThisMonth}
              employeesOnLeave={stats.employeesOnLeave}
            />
          </div>
        </section>

        <div className="tm-split">
          <div className="tm-stack">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <Card className="tm-toolbar-card" d={220}>
                <div className="toolbar tm-toolbar">
                  <Segmented items={leaveTabs} value={activeTab} onChange={setActiveTab} label="Leave status" size="sm" />
                  <span className="grow" />
                  <Segmented
                    className="tm-view-seg hide-sm"
                    iconOnly
                    size="sm"
                    label="View"
                    value={viewMode}
                    onChange={(value: string) => setViewMode(value as typeof viewMode)}
                    items={[
                      { value: 'cards', label: 'Card view', icon: 'grid' },
                      { value: 'table', label: 'Table view', icon: 'list' },
                    ]}
                  />
                </div>
                <div className="toolbar tm-toolbar">
                  <SearchInput
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder={isAdminUser ? 'Search by employee, department, or reason...' : 'Search your leave requests...'}
                  />
                  <span className="grow" />
                  <TplSelect
                    value={typeFilter}
                    onChange={(value: string) => setTypeFilter(value as LeaveType | 'all')}
                    icon="tag"
                    label="Leave type"
                    align="end"
                    options={[
                      { value: 'all', label: 'All Types' },
                      { value: 'annual', label: 'Annual Leave' },
                      { value: 'sick', label: 'Sick Leave' },
                      { value: 'personal', label: 'Personal Leave' },
                      { value: 'unpaid', label: 'Unpaid Leave' },
                    ]}
                  />
                  <TplSelect
                    value={statusFilter}
                    onChange={(value: string) => setStatusFilter(value as LeaveStatus | 'all')}
                    icon="filter"
                    label="Status"
                    align="end"
                    options={[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'pending', label: 'Pending' },
                      { value: 'approved', label: 'Approved' },
                      { value: 'rejected', label: 'Rejected' },
                    ]}
                  />
                </div>
              </Card>

              {(['all', 'pending', 'approved', 'rejected'] as const).map((tab) => (
                <TabsContent key={tab} value={tab} className="mt-0 tm-tab-body">
                  {effectiveViewMode === 'cards' ? (
                    <div className="tm-card-grid tm-card-grid-2">
                      {filteredRequests.map((request, index) => (
                        <LeaveRequestCard
                          key={request.id}
                          request={request}
                          onApprove={canReviewLeave && !demoMode ? handleApprove : undefined}
                          onReject={canReviewLeave && !demoMode ? handleReject : undefined}
                          onViewDetails={handleViewDetails}
                          showActions={canReviewLeave && !demoMode && request.status === 'pending' && !isActionLoading}
                          index={index}
                        />
                      ))}
                    </div>
                  ) : (
                    <Card className="tm-list-card" d={0}>
                      <LeaveRequestTable
                        requests={filteredRequests}
                        onApprove={canReviewLeave && !demoMode ? handleApprove : undefined}
                        onReject={canReviewLeave && !demoMode ? handleReject : undefined}
                        onViewDetails={handleViewDetails}
                        showActions={canReviewLeave && !demoMode && !isActionLoading}
                      />
                    </Card>
                  )}
                </TabsContent>
              ))}
            </Tabs>

            {isLoading ? (
              <Card d={260}>
                <TplLoading label="Loading leave requests…" />
              </Card>
            ) : null}

            {!isLoading && filteredRequests.length === 0 && (
              <Card d={260}>
                <TplEmpty
                  icon="calendar"
                  title="No leave requests found"
                  body={searchQuery || typeFilter !== 'all' || statusFilter !== 'all'
                    ? 'Try adjusting your filters'
                    : isAdminUser
                      ? 'Crew and office leave requests will appear here'
                      : 'Your leave requests will appear here'}
                />
              </Card>
            )}

            <Card className="tm-calendar-card" d={300}>
              <TeamCardHead title="Leave Calendar" sub="Approved and pending time off across the crews" />
              <LeaveCalendar
                leaveRequests={leaveRequests}
                attendanceRecords={calendarAttendance}
                showAbsences={!isAdminUser}
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                onRequestClick={handleViewDetails}
              />
            </Card>
          </div>

          <aside className="tm-stack tm-aside" aria-label="Leave summary">
            <LeaveBalanceCard balances={leaveBalances} />

            <Card className="tm-side-card" d={340}>
              <TeamCardHead title="Quick Actions" />
              <div className="tm-quick">
                <button type="button" className="tm-quick-btn" onClick={openCreateLeaveRequest}>
                  <Icon name="plus" size={16} />
                  <span>Request Time Off</span>
                </button>
                <button type="button" className="tm-quick-btn" onClick={() => setActiveTab('pending')}>
                  <Icon name="clock" size={16} />
                  <span>View Pending ({stats.pendingRequests})</span>
                </button>
                <button type="button" className="tm-quick-btn" onClick={() => setActiveTab('approved')}>
                  <Icon name="calendar" size={16} />
                  <span>View Approved</span>
                </button>
              </div>
            </Card>

            <Card className="tm-side-card" d={400}>
              <TeamCardHead title="Upcoming Leaves" />
              <ul className="wtp-list">
                {upcomingLeaves.map((request) => (
                  <li key={request.id} className="wtp-item">
                    <Avatar name={request.employeeName || '?'} hue={hueFrom(request.employeeName || '?')} size={34} />
                    <div>
                      <strong className="wtp-ellipsis">{request.employeeName}</strong>
                      <small>
                        {request.startDate.toLocaleDateString()} - {request.endDate.toLocaleDateString()}
                      </small>
                    </div>
                    <Chip tone="accent">{request.totalDays}d</Chip>
                  </li>
                ))}
              </ul>
              {upcomingLeaves.length === 0 && <p className="tm-muted-note">No upcoming leaves</p>}
            </Card>
          </aside>
        </div>
      </div>

      <AddLeaveRequestDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onSubmit={handleAddLeaveRequest}
        leaveBalances={leaveBalances}
      />

      {isMobile && (
        <button
          type="button"
          onClick={openCreateLeaveRequest}
          className="btn accent mobile-create-fab wtp-fab"
          aria-label="Request Leave"
        >
          <Icon name="plus" size={20} />
        </button>
      )}
    </TplPage>
  );
};

export default LeaveRequestsPage;
