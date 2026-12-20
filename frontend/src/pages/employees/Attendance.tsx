import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format, formatDistanceToNow, endOfMonth, startOfMonth } from 'date-fns';
import {
  addAttendanceDays, attendanceDateKey, attendanceTimeZone, attendanceWallTimeToInstant, formatAttendanceDate,
} from '@contracts/attendance-time';
import { MapPin, Navigation } from 'lucide-react';
import { Card, SearchInput, Segmented, Select as TplSelect } from '@/components/planora/tpl/ui';
import { Icon, TplKpis, TplPage } from '@/pages/workspace-tpl/parts';
import { TeamCardHead, TeamHead } from './team-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useIsMobile } from '@/hooks/useIsMobile';
import {
  AttendanceStatsCards,
  AttendanceSummaryCard,
  AttendanceTable,
  AttendanceCalendar,
  CheckInOutCard,
  AttendanceRecord,
  buildAttendanceDailyTotals,
  formatMinutesAsDuration,
  formatWorkHours,
  getAttendanceDayKey,
  getAttendanceStatusConfig,
} from '@/components/employees';
import { getStoredEmployee, isStoredEmployeeAdmin } from '@/features/auth/lib/auth-storage';
import { isDemoPath, showDemoBlockedToast } from '@/features/demo/demo-safety';
import './team-planora.css';
import {
  ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS,
  ATTENDANCE_LOCATION_ACTION_MAX_AGE_MS,
  getCurrentCoordinates,
  getLocationWatchErrorMessage,
  isFreshAttendanceCapture,
  isLocationAccurate,
  readAttendancePosition,
  type AttendanceCoordinates,
  type AttendanceCoordinateRequestOptions,
} from './attendance-location';
import {
  AttendanceCurrentEntity,
  AttendanceEntity,
  AttendanceSummaryEntity,
  checkInAttendance,
  checkOutAttendance,
  endAttendanceBreak,
  getAttendanceRecords,
  getMyAttendanceRecords,
  getMyAttendanceSummary,
  getAttendanceSummary,
  getCurrentAttendance,
  getEmployees,
  syncAttendanceLocation,
  startAttendanceBreak,
  updateAttendanceRecord,
} from '@/features/users';

type EmployeeOption = {
  id: string;
  name: string;
  avatar?: string | null;
};

type ApiEmployee = {
  id: string;
  user?: {
    firstName?: string;
    lastName?: string;
    avatar?: string | null;
  };
};

type EditAttendanceFormState = {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  notes: string;
  location: 'office' | 'remote';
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

const getRecordedMonthlySummary = (
  summary: AttendanceSummaryEntity,
  records: AttendanceRecord[],
  employeeId?: string,
  now = new Date(),
  timeZone = summary.timeZone || 'UTC',
): AttendanceSummaryEntity => {
  const monthStart = `${attendanceDateKey(now, timeZone).slice(0, 7)}-01`;
  const monthRecords = records.filter((record) => (
    (!employeeId || record.employeeId === employeeId)
    && attendanceDateKey(record.date, timeZone) >= monthStart
    && record.date <= now
  ));
  const attendedDays = new Set(monthRecords
    .filter((record) => ['present', 'late', 'half-day', 'on-leave'].includes(record.status))
    .map((record) => getAttendanceDayKey(record.employeeId, record.date, timeZone)));
  const absentDays = new Set(monthRecords
    .filter((record) => record.status === 'absent')
    .map((record) => getAttendanceDayKey(record.employeeId, record.date, timeZone))
    .filter((key) => !attendedDays.has(key)));

  // The API's weekday/headcount estimate does not establish actual absences.
  return {
    ...summary,
    absentCount: absentDays.size,
    totalWorkingDays: summary.presentCount + summary.lateCount + summary.halfDayCount + absentDays.size,
  };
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
  clockInAccuracy: typeof record.clockInAccuracy === 'number' ? record.clockInAccuracy : null,
  clockOutAccuracy: typeof record.clockOutAccuracy === 'number' ? record.clockOutAccuracy : null,
  clockInCapturedAt: record.clockInCapturedAt ? new Date(record.clockInCapturedAt) : null,
  clockOutCapturedAt: record.clockOutCapturedAt ? new Date(record.clockOutCapturedAt) : null,
  lastSeenLat: typeof record.lastSeenLat === 'number' ? record.lastSeenLat : null,
  lastSeenLng: typeof record.lastSeenLng === 'number' ? record.lastSeenLng : null,
  lastSeenAccuracy: typeof record.lastSeenAccuracy === 'number' ? record.lastSeenAccuracy : null,
  lastSeenAt: record.lastSeenAt ? new Date(record.lastSeenAt) : null,
});

const toEmployeeOption = (employee: ApiEmployee): EmployeeOption => ({
  id: employee.id,
  name: `${employee.user?.firstName || ''} ${employee.user?.lastName || ''}`.trim() || 'Unnamed Employee',
  avatar: employee.user?.avatar || null,
});

const toDateInputValue = (value: Date | undefined, timeZone: string): string => (value ? attendanceDateKey(value, timeZone) : '');
const toTimeInputValue = (value: Date | undefined, timeZone: string): string => (value ? formatAttendanceDate(value, 'HH:mm', timeZone) : '');

const buildEditFormState = (record: AttendanceRecord, timeZone: string): EditAttendanceFormState => ({
  startDate: toDateInputValue(record.checkIn || record.date, timeZone),
  startTime: toTimeInputValue(record.checkIn || record.date, timeZone),
  endDate: toDateInputValue(record.checkOut || record.checkIn || record.date, timeZone),
  endTime: record.checkOut ? toTimeInputValue(record.checkOut, timeZone) : '',
  notes: record.notes || '',
  location: record.isRemote ? 'remote' : 'office',
});

const buildIsoDateTime = (dateValue: string, timeValue: string, timeZone: string, original?: Date): string => (
  attendanceWallTimeToInstant(dateValue, timeValue || '00:00', timeZone, original).toISOString()
);

type ResolveAttendanceLocationOptions = AttendanceCoordinateRequestOptions & {
  forceFresh?: boolean;
  maxAgeMs?: number;
};

type AttendanceLocationState = {
  status: 'idle' | 'locating' | 'ready' | 'error';
  lat?: number;
  lng?: number;
  accuracy?: number | null;
  capturedAt?: Date | null;
  errorMessage?: string | null;
};

const ATTENDANCE_LOCATION_SYNC_INTERVAL_MS = 60_000;
const ATTENDANCE_LOCATION_SYNC_DISTANCE_METERS = 25;


const formatAccuracyLabel = (accuracy?: number | null): string => {
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy < 0) {
    return 'Accuracy unavailable';
  }

  if (accuracy <= 25) {
    return `Excellent (${Math.round(accuracy)}m)`;
  }

  if (accuracy <= ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS) {
    return `Verified (${Math.round(accuracy)}m)`;
  }

  if (accuracy <= 75) {
    return `Fair (${Math.round(accuracy)}m)`;
  }

  return `Weak (${Math.round(accuracy)}m)`;
};

const buildLocationState = (coordinates: AttendanceCoordinates): AttendanceLocationState => ({
  status: 'ready',
  lat: coordinates.lat,
  lng: coordinates.lng,
  accuracy: coordinates.accuracy ?? null,
  capturedAt: new Date(coordinates.capturedAt),
  errorMessage: null,
});

const calculateDistanceMeters = (
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): number => {
  const earthRadius = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(toLat - fromLat);
  const dLng = toRadians(toLng - fromLng);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(fromLat)) * Math.cos(toRadians(toLat)) * Math.sin(dLng / 2) ** 2;

  return 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const formatCoordinates = (lat?: number | null, lng?: number | null): string | null => {
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return null;
  }

  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
};

const buildMapLink = (lat?: number | null, lng?: number | null): string | null => {
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return null;
  }

  return `https://www.google.com/maps?q=${lat},${lng}`;
};

const isLeaveAttendanceRecord = (record: AttendanceRecord | null | undefined): boolean => (
  Boolean(record && record.status === 'on-leave')
);

const mergeActiveAttendanceRecord = (
  sourceRecords: AttendanceRecord[],
  activeEntry: AttendanceEntity | null | undefined,
): AttendanceRecord[] => {
  if (!activeEntry) {
    return sourceRecords;
  }

  const liveRecord = toAttendanceRecord(activeEntry);
  const nextRecords = sourceRecords.filter((record) => record.id !== liveRecord.id);
  return [liveRecord, ...nextRecords];
};

const AttendancePage: React.FC = () => {
  const { isMobile } = useIsMobile();
  const storedEmployee = getStoredEmployee();
  const currentEmployeeId = typeof storedEmployee?.id === 'string' ? storedEmployee.id : undefined;
  const demoMode = typeof window !== 'undefined' && isDemoPath(window.location?.pathname ?? '');
  const isAdminUser = demoMode || isStoredEmployeeAdmin(storedEmployee);

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [calendarRecords, setCalendarRecords] = useState<AttendanceRecord[]>([]);
  const [todaySummary, setTodaySummary] = useState<AttendanceSummaryEntity>(EMPTY_SUMMARY);
  const [teamMonthlySummary, setTeamMonthlySummary] = useState<AttendanceSummaryEntity>(EMPTY_SUMMARY);
  const [myMonthlySummary, setMyMonthlySummary] = useState<AttendanceSummaryEntity>(EMPTY_SUMMARY);
  const [currentStatus, setCurrentStatus] = useState<AttendanceCurrentEntity | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState<string>('all');
  const [dateRange, setDateRange] = useState('today');
  const [statusFilter, setStatusFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [activeTab, setActiveTab] = useState(isAdminUser ? 'overview' : 'my-attendance');
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [timeZone, setTimeZone] = useState('UTC');
  const [timeZoneReady, setTimeZoneReady] = useState(false);
  const formatInZone = useCallback((value: Date, pattern: Parameters<typeof formatAttendanceDate>[1]) => (
    formatAttendanceDate(value, pattern, timeZone)
  ), [timeZone]);
  const initialCalendarMonthRef = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [isLocationRefreshing, setIsLocationRefreshing] = useState(false);
  const [isLocationSyncing, setIsLocationSyncing] = useState(false);
  const [locationState, setLocationState] = useState<AttendanceLocationState>({ status: 'idle' });
  const [detailsRecord, setDetailsRecord] = useState<AttendanceRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editForm, setEditForm] = useState<EditAttendanceFormState | null>(null);
  const locationRequestRef = useRef<AbortController | null>(null);
  const lastLocationSyncRef = useRef<{
    entryId: string;
    syncedAt: number;
    lat: number;
    lng: number;
  } | null>(null);

  const refreshCalendarData = useCallback(async (month: Date, showErrorToast = true) => {
    if (!timeZoneReady) return;
    try {
      const params = {
        dayFrom: format(startOfMonth(month), 'yyyy-MM-dd'),
        dayTo: format(endOfMonth(month), 'yyyy-MM-dd'),
      };
      const data = isAdminUser
        ? await getAttendanceRecords(params)
        : currentEmployeeId
          ? await getMyAttendanceRecords(params)
          : [];
      setCalendarRecords(data.map(toAttendanceRecord));
    } catch (error) {
      console.error('Failed to load attendance calendar:', error);
      if (showErrorToast) {
        toast.error(getErrorMessage(error, 'Failed to load attendance calendar'));
      }
    }
  }, [currentEmployeeId, isAdminUser, timeZoneReady]);

  const refreshData = useCallback(async (showErrorToast = true) => {
    try {
      const now = new Date();
      const currentAttendanceData = await getCurrentAttendance();
      const zone = attendanceTimeZone(currentAttendanceData.timeZone);
      const today = attendanceDateKey(now, zone);
      const monthStart = `${today.slice(0, 7)}-01`;
      setTimeZone(zone);
      setTimeZoneReady(true);
      setCurrentStatus(currentAttendanceData);
      if (!initialCalendarMonthRef.current) {
        initialCalendarMonthRef.current = true;
        setCalendarMonth(new Date(`${today}T12:00:00`));
      }

      if (!isAdminUser) {
        const [myAttendanceData, myMonthSummaryData] = await Promise.all([
          currentEmployeeId
            ? getMyAttendanceRecords({
              dayFrom: addAttendanceDays(today, -90),
              dayTo: today,
            })
            : Promise.resolve([]),
          currentEmployeeId
            ? getMyAttendanceSummary({
              dayFrom: monthStart,
              dayTo: today,
            })
            : Promise.resolve(EMPTY_SUMMARY),
        ]);

        setEmployees([]);
        setRecords(myAttendanceData.map(toAttendanceRecord));
        setTodaySummary(EMPTY_SUMMARY);
        setTeamMonthlySummary(EMPTY_SUMMARY);
        setMyMonthlySummary(myMonthSummaryData);
        setCurrentStatus(currentAttendanceData);
        return;
      }

      const [
        employeeData,
        attendanceData,
        todaySummaryData,
        teamMonthSummaryData,
        myMonthSummaryData,
      ] = await Promise.all([
        getEmployees(),
        getAttendanceRecords({
          dayFrom: addAttendanceDays(today, -90),
          dayTo: today,
        }),
        getAttendanceSummary({
          dayFrom: today,
          dayTo: today,
        }),
        getAttendanceSummary({
          dayFrom: monthStart,
          dayTo: today,
        }),
        currentEmployeeId
          ? getAttendanceSummary({
            dayFrom: monthStart,
            dayTo: today,
            employeeId: currentEmployeeId,
          })
          : Promise.resolve(EMPTY_SUMMARY),
      ]);

      setEmployees((employeeData as ApiEmployee[]).map(toEmployeeOption));
      setRecords(attendanceData.map(toAttendanceRecord));
      setTodaySummary(todaySummaryData);
      setTeamMonthlySummary(teamMonthSummaryData);
      setMyMonthlySummary(myMonthSummaryData);
      setCurrentStatus(currentAttendanceData);
    } catch (error) {
      console.error('Failed to load attendance data:', error);
      if (showErrorToast) {
        toast.error(getErrorMessage(error, 'Failed to load attendance data'));
      }
    }
  }, [currentEmployeeId, isAdminUser]);

  const refreshCurrentLocation = useCallback(async (
    required: boolean,
    options: AttendanceCoordinateRequestOptions = {},
  ) => {
    locationRequestRef.current?.abort();
    const controller = new AbortController();
    locationRequestRef.current = controller;
    setIsLocationRefreshing(true);
    setLocationState((current) => ({
      ...current,
      status: 'locating',
      errorMessage: null,
    }));

    try {
      const coordinates = await getCurrentCoordinates(required, { ...options, signal: controller.signal });
      if (controller.signal.aborted) throw new DOMException('Location request cancelled.', 'AbortError');

      if (!coordinates) {
        setLocationState({
          status: 'idle',
          errorMessage: null,
        });
        return null;
      }

      const nextLocationState = buildLocationState(coordinates);
      setLocationState(nextLocationState);
      return nextLocationState;
    } catch (error) {
      if (controller.signal.aborted) throw error;
      const message = getErrorMessage(error, 'Unable to get your current location.');
      setLocationState({
        status: 'error',
        errorMessage: message,
      });
      throw error;
    } finally {
      if (locationRequestRef.current === controller) {
        locationRequestRef.current = null;
        setIsLocationRefreshing(false);
      }
    }
  }, []);

  useEffect(() => () => {
    locationRequestRef.current?.abort();
    locationRequestRef.current = null;
  }, []);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      await refreshData(false);
      setIsLoading(false);
    };
    load();
  }, [refreshData]);

  useEffect(() => {
    refreshCalendarData(calendarMonth, false);
  }, [calendarMonth, refreshCalendarData, timeZone]);

  useEffect(() => {
    let refreshing = false;
    const refreshAttendance = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        await Promise.all([refreshData(), refreshCalendarData(calendarMonth)]);
      } finally {
        refreshing = false;
      }
    };
    window.addEventListener('zodo:attendance-refresh', refreshAttendance);
    return () => window.removeEventListener('zodo:attendance-refresh', refreshAttendance);
  }, [calendarMonth, refreshCalendarData, refreshData]);

  useEffect(() => {
    if (!isAdminUser && activeTab !== 'my-attendance') {
      setActiveTab('my-attendance');
    }
  }, [activeTab, isAdminUser]);

  useEffect(() => {
    const shouldTrackLocation = !isAdminUser || activeTab === 'my-attendance' || currentStatus?.isCheckedIn;

    if (!shouldTrackLocation) {
      return undefined;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationState({ status: 'error', errorMessage: 'Location is unavailable in this browser.' });
      return undefined;
    }

    setLocationState((current) => (
      current.status === 'ready' ? current : { status: 'locating', errorMessage: null }
    ));

    let watchId: number;
    try {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          const coordinates = readAttendancePosition(position);
          setLocationState(coordinates ? buildLocationState(coordinates) : {
            status: 'error', errorMessage: 'Location is stale or invalid. Refresh your live location.',
          });
        },
        (error) => {
          setLocationState({
            status: 'error',
            errorMessage: getLocationWatchErrorMessage(error),
          });
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 10000,
        },
      );
    } catch {
      setLocationState({ status: 'error', errorMessage: 'Location is unavailable. Check browser location permissions.' });
      return undefined;
    }

    return () => navigator.geolocation.clearWatch(watchId);
  }, [activeTab, currentStatus?.isCheckedIn, isAdminUser]);

  useEffect(() => {
    if (locationState.status !== 'ready' || !locationState.capturedAt) return;
    const expiresIn = locationState.capturedAt.getTime() + ATTENDANCE_LOCATION_ACTION_MAX_AGE_MS - Date.now();
    const timer = setTimeout(() => setLocationState({
      status: 'error', errorMessage: 'Location is stale. Refresh your live location.',
    }), Math.max(0, expiresIn + 1));
    return () => clearTimeout(timer);
  }, [locationState.status, locationState.capturedAt]);

  useEffect(() => {
    if (
      !currentStatus?.isCheckedIn
      || isActionLoading
      || isLocationRefreshing
      || !currentStatus.activeEntry
      || locationState.status !== 'ready'
      || typeof locationState.lat !== 'number'
      || typeof locationState.lng !== 'number'
      || !isLocationAccurate(locationState.accuracy)
      || !isFreshAttendanceCapture(locationState.capturedAt)
    ) {
      setIsLocationSyncing(false);
      return undefined;
    }

    const lastSync = lastLocationSyncRef.current;
    const shouldSyncBecauseEntryChanged = !lastSync || lastSync.entryId !== currentStatus.activeEntry.id;
    const shouldSyncBecauseTimeElapsed = !lastSync || Date.now() - lastSync.syncedAt >= ATTENDANCE_LOCATION_SYNC_INTERVAL_MS;
    const shouldSyncBecauseMoved = !lastSync
      || calculateDistanceMeters(lastSync.lat, lastSync.lng, locationState.lat, locationState.lng) >= ATTENDANCE_LOCATION_SYNC_DISTANCE_METERS;

    if (!shouldSyncBecauseEntryChanged && !shouldSyncBecauseTimeElapsed && !shouldSyncBecauseMoved) {
      return undefined;
    }

    let cancelled = false;
    setIsLocationSyncing(true);

    syncAttendanceLocation({
      lat: locationState.lat,
      lng: locationState.lng,
      accuracy: locationState.accuracy ?? undefined,
      capturedAt: locationState.capturedAt?.toISOString(),
    })
      .then((nextStatus) => {
        if (cancelled) {
          return;
        }

        lastLocationSyncRef.current = {
          entryId: nextStatus.activeEntry?.id || currentStatus.activeEntry!.id,
          syncedAt: Date.now(),
          lat: locationState.lat!,
          lng: locationState.lng!,
        };
        setCurrentStatus(nextStatus);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error('Failed to sync attendance location:', error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLocationSyncing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isActionLoading,
    isLocationRefreshing,
    currentStatus?.activeEntry,
    currentStatus?.isCheckedIn,
    locationState.accuracy,
    locationState.capturedAt,
    locationState.lat,
    locationState.lng,
    locationState.status,
  ]);

  useEffect(() => {
    if (!currentStatus?.isCheckedIn) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      getCurrentAttendance()
        .then((nextStatus) => {
          setCurrentStatus(nextStatus);
        })
        .catch((error) => {
          console.error('Failed to refresh current attendance:', error);
        });
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, [currentStatus?.isCheckedIn]);

  useEffect(() => {
    if (!currentStatus?.isCheckedIn) {
      lastLocationSyncRef.current = null;
    }
  }, [currentStatus?.isCheckedIn]);

  const displayRecords = useMemo(
    () => mergeActiveAttendanceRecord(records, currentStatus?.activeEntry),
    [currentStatus?.activeEntry, records],
  );

  const displayCalendarRecords = useMemo(
    () => mergeActiveAttendanceRecord(calendarRecords, currentStatus?.activeEntry),
    [calendarRecords, currentStatus?.activeEntry],
  );

  const dailyTotals = useMemo(() => buildAttendanceDailyTotals(displayRecords, timeZone), [displayRecords, timeZone]);

  const filteredRecords = useMemo(() => {
    let nextRecords = [...displayRecords];
    const today = attendanceDateKey(new Date(), timeZone);

    switch (dateRange) {
      case 'today':
        nextRecords = nextRecords.filter((record) =>
          attendanceDateKey(record.date, timeZone) === today);
        break;
      case 'yesterday':
        nextRecords = nextRecords.filter((record) =>
          attendanceDateKey(record.date, timeZone) === addAttendanceDays(today, -1));
        break;
      case 'week': {
        const weekAgo = addAttendanceDays(today, -7);
        nextRecords = nextRecords.filter((record) => attendanceDateKey(record.date, timeZone) >= weekAgo);
        break;
      }
      case 'month': {
        const monthStart = `${today.slice(0, 7)}-01`;
        nextRecords = nextRecords.filter((record) => attendanceDateKey(record.date, timeZone) >= monthStart);
        break;
      }
      default:
        break;
    }

    if (selectedEmployee !== 'all') {
      nextRecords = nextRecords.filter((record) => record.employeeId === selectedEmployee);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      nextRecords = nextRecords.filter((record) => record.employeeName.toLowerCase().includes(query));
    }

    if (statusFilter !== 'all') {
      nextRecords = nextRecords.filter((record) => record.status === statusFilter);
    }

    if (locationFilter === 'remote') {
      nextRecords = nextRecords.filter((record) => record.isRemote);
    } else if (locationFilter === 'office') {
      nextRecords = nextRecords.filter((record) => !record.isRemote && record.status !== 'on-leave');
    } else if (locationFilter === 'verified') {
      nextRecords = nextRecords.filter((record) =>
        typeof record.clockInLat === 'number'
        && typeof record.clockInLng === 'number'
        && isLocationAccurate(record.clockInAccuracy ?? record.lastSeenAccuracy),
      );
    }

    nextRecords.sort((a, b) => b.date.getTime() - a.date.getTime());
    return nextRecords;
  }, [dateRange, displayRecords, locationFilter, searchQuery, selectedEmployee, statusFilter, timeZone]);

  const todaysRecords = useMemo(() => {
    const todayKey = attendanceDateKey(new Date(), timeZone);
    return displayRecords
      .filter((record) => attendanceDateKey(record.date, timeZone) === todayKey)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [displayRecords, timeZone]);

  const currentActiveRecord = useMemo(
    () => (currentStatus?.activeEntry ? toAttendanceRecord(currentStatus.activeEntry) : null),
    [currentStatus?.activeEntry],
  );

  // After check-out there is no active entry, but the day still has a check-in:
  // show the day's first check-in and last check-out next to the worked time (#106).
  const currentDayRecords = useMemo(() => {
    if (!currentEmployeeId) return [];
    const dayKey = attendanceDateKey(currentActiveRecord?.date || new Date(), timeZone);
    return displayRecords
      .filter((record) => record.employeeId === currentEmployeeId && record.checkIn
        && attendanceDateKey(record.date, timeZone) === dayKey)
      .sort((a, b) => new Date(a.checkIn!).getTime() - new Date(b.checkIn!).getTime());
  }, [currentActiveRecord?.date, currentEmployeeId, displayRecords, timeZone]);
  const currentCheckInTime = currentDayRecords[0]?.checkIn ?? currentActiveRecord?.checkIn;
  const currentCheckOutTime = currentActiveRecord
    ? undefined
    : currentDayRecords.reduce<Date | undefined>((latest, record) => (
      record.checkOut && (!latest || new Date(record.checkOut) > latest) ? new Date(record.checkOut) : latest
    ), undefined);

  const currentDayTotals = useMemo(() => {
    if (!currentEmployeeId) {
      return undefined;
    }

    return dailyTotals.get(getAttendanceDayKey(currentEmployeeId, currentActiveRecord?.date || new Date(), timeZone));
  }, [currentActiveRecord?.date, currentEmployeeId, dailyTotals, timeZone]);

  const resolvedDetailsRecord = useMemo(() => {
    if (!detailsRecord) {
      return null;
    }

    return displayRecords.find((record) => record.id === detailsRecord.id)
      || displayCalendarRecords.find((record) => record.id === detailsRecord.id)
      || detailsRecord;
  }, [detailsRecord, displayCalendarRecords, displayRecords]);

  const detailsDayTotals = useMemo(() => {
    if (!resolvedDetailsRecord) {
      return undefined;
    }

    return dailyTotals.get(getAttendanceDayKey(resolvedDetailsRecord.employeeId, resolvedDetailsRecord.date, timeZone));
  }, [dailyTotals, resolvedDetailsRecord, timeZone]);

  const recordedTeamMonthlySummary = useMemo(
    () => getRecordedMonthlySummary(teamMonthlySummary, displayRecords, undefined, new Date(), timeZone),
    [displayRecords, teamMonthlySummary, timeZone],
  );
  const recordedMyMonthlySummary = useMemo(
    () => getRecordedMonthlySummary(myMonthlySummary, displayRecords, currentEmployeeId, new Date(), timeZone),
    [currentEmployeeId, displayRecords, myMonthlySummary, timeZone],
  );
  const displayedMonthlySummary = !isAdminUser || currentEmployeeId ? recordedMyMonthlySummary : recordedTeamMonthlySummary;
  const checkedInTodayCount = todaySummary.presentCount + todaySummary.lateCount + todaySummary.halfDayCount;
  const verifiedGpsCount = useMemo(
    () => filteredRecords.filter((record) =>
      typeof record.clockInLat === 'number'
      && typeof record.clockInLng === 'number'
      && isLocationAccurate(record.clockInAccuracy ?? record.lastSeenAccuracy),
    ).length,
    [filteredRecords],
  );
  const liveTrackedCount = useMemo(
    // "Live" means a location update in the last 15 minutes, not just any open record.
    () => filteredRecords.filter((record) =>
      !record.checkOut && record.lastSeenAt instanceof Date && Date.now() - record.lastSeenAt.getTime() <= 15 * 60 * 1000,
    ).length,
    [filteredRecords],
  );
  const verifiedGpsTodayCount = useMemo(
    () => todaysRecords.filter((record) =>
      typeof record.clockInLat === 'number'
      && typeof record.clockInLng === 'number'
      && isLocationAccurate(record.clockInAccuracy ?? record.lastSeenAccuracy),
    ).length,
    [todaysRecords],
  );

  const currentLocationCoordinates = formatCoordinates(locationState.lat, locationState.lng);
  const locationCardState = useMemo(() => ({
    status: isLocationRefreshing && locationState.status !== 'ready' ? 'locating' as const : locationState.status,
    coordinatesLabel: currentLocationCoordinates,
    accuracyLabel: formatAccuracyLabel(locationState.accuracy),
    accuracyMeters: locationState.accuracy ?? null,
    capturedAt: locationState.capturedAt ?? null,
    errorMessage: locationState.errorMessage ?? null,
    isAccurate: isLocationAccurate(locationState.accuracy),
    attendanceSyncAt: currentActiveRecord?.lastSeenAt || currentActiveRecord?.clockInCapturedAt || null,
    recordedLocationLabel: formatCoordinates(
      currentActiveRecord?.clockInLat,
      currentActiveRecord?.clockInLng,
    ),
    recordedAccuracyLabel: currentActiveRecord?.clockInAccuracy
      ? formatAccuracyLabel(currentActiveRecord.clockInAccuracy)
      : null,
  }), [
    currentLocationCoordinates,
    currentActiveRecord?.clockInAccuracy,
    currentActiveRecord?.clockInCapturedAt,
    currentActiveRecord?.clockInLat,
    currentActiveRecord?.clockInLng,
    currentActiveRecord?.lastSeenAt,
    isLocationRefreshing,
    locationState.accuracy,
    locationState.capturedAt,
    locationState.errorMessage,
    locationState.status,
  ]);

  const exportRecords = () => {
    const headers = ['Employee', 'Date', 'Check In', 'Check Out', 'Session Hours', 'Daily Hours', 'Break Time', 'Overtime', 'Status', 'Location', 'GPS Accuracy', 'Live Location Updated', 'Notes'];
    const rows = filteredRecords.map((record) => {
      const dayTotals = dailyTotals.get(getAttendanceDayKey(record.employeeId, record.date, timeZone));

      return [
      record.employeeName,
      formatInZone(record.date, 'yyyy-MM-dd'),
      record.checkIn ? formatInZone(record.checkIn, 'HH:mm') : '',
      record.checkOut ? formatInZone(record.checkOut, 'HH:mm') : '',
      record.workHours.toFixed(1),
      (dayTotals?.workHours || record.workHours).toFixed(1),
      formatMinutesAsDuration(record.breakMinutes || 0),
      record.overtime.toFixed(1),
      record.status,
      record.location || (record.isRemote ? 'Remote' : 'Office'),
      typeof (record.clockInAccuracy ?? record.lastSeenAccuracy) === 'number'
        ? `${Math.round(record.clockInAccuracy ?? record.lastSeenAccuracy ?? 0)}m`
        : '',
      record.lastSeenAt ? formatInZone(record.lastSeenAt, 'yyyy-MM-dd HH:mm:ss') : '',
      record.notes || '',
      ];
    });

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${dateRange}-${attendanceDateKey(new Date(), timeZone)}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredRecords.length} attendance record${filteredRecords.length === 1 ? '' : 's'}`);
  };

  const refreshAfterMutation = useCallback(async () => {
    await Promise.all([
      refreshData(false),
      refreshCalendarData(calendarMonth, false),
    ]);
  }, [calendarMonth, refreshCalendarData, refreshData]);

  const resolveAttendanceLocation = useCallback(async (
    required: boolean,
    options: ResolveAttendanceLocationOptions = {},
  ) => {
    const maxAgeMs = typeof options.maxAgeMs === 'number'
      ? Math.max(0, options.maxAgeMs)
      : ATTENDANCE_LOCATION_ACTION_MAX_AGE_MS;

    if (
      !options.forceFresh
      &&
      locationState.status === 'ready'
      && typeof locationState.lat === 'number'
      && typeof locationState.lng === 'number'
      && locationState.capturedAt
    ) {
      if (isFreshAttendanceCapture(locationState.capturedAt, maxAgeMs) && isLocationAccurate(locationState.accuracy)) {
        return {
          lat: locationState.lat,
          lng: locationState.lng,
          accuracy: locationState.accuracy ?? null,
          capturedAt: locationState.capturedAt.toISOString(),
        };
      }
    }

    const refreshed = await refreshCurrentLocation(required, {
      desiredAccuracyMeters: options.desiredAccuracyMeters,
      timeoutMs: options.timeoutMs,
    });
    if (!refreshed || refreshed.status !== 'ready' || typeof refreshed.lat !== 'number' || typeof refreshed.lng !== 'number'
      || !refreshed.capturedAt || !isFreshAttendanceCapture(refreshed.capturedAt)) {
      return null;
    }

    return {
      lat: refreshed.lat,
      lng: refreshed.lng,
      accuracy: refreshed.accuracy ?? null,
      capturedAt: refreshed.capturedAt.toISOString(),
    };
  }, [locationState.accuracy, locationState.capturedAt, locationState.lat, locationState.lng, locationState.status, refreshCurrentLocation]);

  const handleCheckIn = async (isRemote: boolean) => {
    if (demoMode) return showDemoBlockedToast('Demo attendance is read only');
    setIsActionLoading(true);
    try {
      const coordinates = await resolveAttendanceLocation(true, {
        forceFresh: true,
        maxAgeMs: 0,
        desiredAccuracyMeters: ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS,
      });
      if (!coordinates || !isLocationAccurate(coordinates.accuracy)) {
        throw new Error(`Check in needs a more precise live GPS fix. Please refresh until accuracy is under ${ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS}m.`);
      }
      const nextStatus = await checkInAttendance({
        isRemote,
        lat: coordinates.lat,
        lng: coordinates.lng,
        accuracy: coordinates.accuracy ?? undefined,
        capturedAt: coordinates.capturedAt,
      });
      setCurrentStatus(nextStatus);
      await refreshAfterMutation();
      toast.success(`Checked in successfully ${isRemote ? '(Remote)' : '(Office)'}`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to check in'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (demoMode) return showDemoBlockedToast('Demo attendance is read only');
    setIsActionLoading(true);
    try {
      // Use the live fix the page already tracks when it is recent (the server accepts up to 60s);
      // only ask the device again, briefly, when there is none. Check-out never waits 20s for GPS.
      const coordinates = await resolveAttendanceLocation(false, {
        maxAgeMs: 45_000,
        timeoutMs: 6_000,
        desiredAccuracyMeters: ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS,
      }).catch((error: unknown) => {
        // Leaving the page cancels the action; any other location problem just means no fix is saved.
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        return null;
      });
      const nextStatus = await checkOutAttendance({
        lat: coordinates?.lat,
        lng: coordinates?.lng,
        accuracy: coordinates?.accuracy ?? undefined,
        capturedAt: coordinates?.capturedAt,
      });
      setCurrentStatus(nextStatus);
      await refreshAfterMutation();
      toast.success('Checked out successfully');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to check out'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleBreakStart = async () => {
    if (demoMode) return showDemoBlockedToast('Demo attendance is read only');
    setIsActionLoading(true);
    try {
      const nextStatus = await startAttendanceBreak();
      setCurrentStatus(nextStatus);
      await refreshAfterMutation();
      toast.success('Break started');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to start break'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleBreakEnd = async () => {
    if (demoMode) return showDemoBlockedToast('Demo attendance is read only');
    setIsActionLoading(true);
    try {
      const nextStatus = await endAttendanceBreak();
      setCurrentStatus(nextStatus);
      await refreshAfterMutation();
      toast.success('Break ended');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to end break'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleEditRecord = (record: AttendanceRecord) => {
    if (demoMode) return showDemoBlockedToast('Demo attendance is read only');
    if (isLeaveAttendanceRecord(record)) {
      toast.info('Approved leave days are generated from leave requests and cannot be edited here.');
      return;
    }

    setEditingRecord(record);
    setEditForm(buildEditFormState(record, timeZone));
  };

  const handleSaveRecord = async () => {
    if (!editingRecord || !editForm) {
      return;
    }

    if (!editForm.startDate || !editForm.startTime) {
      toast.error('Check-in date and time are required');
      return;
    }

    setIsActionLoading(true);
    try {
      await updateAttendanceRecord(editingRecord.id, {
        startTime: buildIsoDateTime(editForm.startDate, editForm.startTime, timeZone, editingRecord.checkIn),
        endTime: editForm.endTime
          ? buildIsoDateTime(editForm.endDate || editForm.startDate, editForm.endTime, timeZone, editingRecord.checkOut)
          : null,
        notes: editForm.notes.trim() || null,
        isRemote: editForm.location === 'remote',
      });
      await refreshAfterMutation();
      setEditingRecord(null);
      setEditForm(null);
      toast.success('Attendance record updated');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update attendance record'));
    } finally {
      setIsActionLoading(false);
    }
  };

  const renderAttendanceCards = (items: AttendanceRecord[]) => (
    <div className="tm-record-list">
      {items.length === 0 ? (
        <Card className="tm-record-empty" d={0}>
          No attendance records found for the current view.
        </Card>
      ) : (
        items.map((record) => {
          const statusConfig = getAttendanceStatusConfig(record.status);
          const gpsAccuracy = record.lastSeenAccuracy ?? record.clockInAccuracy ?? null;
          const gpsUpdatedAt = record.lastSeenAt || record.clockInCapturedAt || null;
          const mapLink = buildMapLink(record.lastSeenLat ?? record.clockInLat, record.lastSeenLng ?? record.clockInLng);
          return (
            <Card
              key={record.id}
              className="tm-record"
              d={0}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-foreground">{record.employeeName}</p>
                  <p className="text-sm text-ink-2">{formatInZone(record.date, 'MMM d, yyyy')}</p>
                </div>
                <Badge className={`${statusConfig.color} border-0`}>
                  {statusConfig.label}
                </Badge>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="tm-cell">
                  <p className="text-xs text-muted-foreground">Check In</p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    {record.checkIn ? formatInZone(record.checkIn, 'h:mm a') : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs text-muted-foreground">Check Out</p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    {record.checkOut ? formatInZone(record.checkOut, 'h:mm a') : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs text-muted-foreground">Work Hours</p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    {record.workMinutes > 0 || (record.status !== 'on-leave' && record.checkIn)
                      ? formatMinutesAsDuration(record.workMinutes)
                      : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs text-muted-foreground">Location</p>
                  <p className="mt-1 text-sm font-medium text-foreground">
                    {record.status === 'on-leave'
                      ? record.location || 'On Leave'
                      : record.location || (record.isRemote ? 'Remote' : 'Office')}
                  </p>
                  {record.status !== 'on-leave' && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {typeof gpsAccuracy === 'number' ? `GPS ${Math.round(gpsAccuracy)}m` : 'No verified GPS fix'}
                    </p>
                  )}
                </div>
              </div>

              {record.status !== 'on-leave' && (
                <div className="mt-4 tm-cell">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Location Record</p>
                      <p className="mt-1 text-sm font-medium text-foreground">
                        {formatCoordinates(record.lastSeenLat ?? record.clockInLat, record.lastSeenLng ?? record.clockInLng) || 'No coordinates saved'}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {gpsUpdatedAt ? `Updated ${formatDistanceToNow(gpsUpdatedAt, { addSuffix: true })}` : 'No live sync yet'}
                      </p>
                    </div>
                    {mapLink && (
                      <a
                        href={mapLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-info-soft px-3 py-1 text-xs font-medium text-info-ink"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Map
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setDetailsRecord(record)}>
                  View Details
                </Button>
                {record.status !== 'on-leave' && (
                  <Button variant="outline" className="flex-1" onClick={() => handleEditRecord(record)}>
                    Edit Record
                  </Button>
                )}
              </div>
            </Card>
          );
        })
      )}
    </div>
  );

  const todayKey = attendanceDateKey(new Date(), timeZone);
  const stripCounts = new Map<string, number>();
  displayCalendarRecords.forEach((record) => {
    if (isLeaveAttendanceRecord(record) || !record.checkIn) return;
    const key = attendanceDateKey(record.date, timeZone);
    stripCounts.set(key, (stripCounts.get(key) || 0) + 1);
  });
  const weekStrip = Array.from({ length: 7 }, (_, index) => {
    const key = addAttendanceDays(todayKey, index - 6);
    const [year, month, day] = key.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return { key, date, count: stripCounts.get(key) || 0, isToday: key === todayKey };
  });
  const todayRate = todaySummary.totalEmployees ? checkedInTodayCount / todaySummary.totalEmployees : 0;
  const locationReady = locationState.status === 'ready' && locationCardState.isAccurate;

  const renderSignalCards = (cards: Array<{ label: string; value: React.ReactNode; note: React.ReactNode; icon: string }>) => (
    <div className="tm-signal-grid">
      {cards.map((card, index) => (
        <Card key={card.label} className="tm-signal" d={260 + index * 60}>
          <span className="tm-signal-ic"><Icon name={card.icon} size={17} /></span>
          <div>
            <small>{card.label}</small>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </div>
        </Card>
      ))}
    </div>
  );

  const renderTableBlock = (items: AttendanceRecord[]) => (
    isMobile ? renderAttendanceCards(items) : (
      <Card className="tm-list-card" d={0}>
        <AttendanceTable
          timeZone={timeZone}
          records={items}
          onEdit={handleEditRecord}
          onViewDetails={setDetailsRecord}
        />
      </Card>
    )
  );

  const checkInCard = (
    <CheckInOutCard
      timeZone={timeZone}
      isCheckedIn={currentStatus?.isCheckedIn === true}
      checkInTime={currentCheckInTime}
      checkOutTime={currentCheckOutTime}
      workDate={currentActiveRecord?.date}
      workedHours={currentDayTotals?.workHours || 0}
      workedMinutes={currentDayTotals?.workMinutes || 0}
      breakMinutes={currentDayTotals?.breakMinutes || 0}
      onCheckIn={handleCheckIn}
      onCheckOut={handleCheckOut}
      onBreakStart={handleBreakStart}
      onBreakEnd={handleBreakEnd}
      onRefreshLocation={() => {
        void refreshCurrentLocation(false).catch(() => undefined);
      }}
      isOnBreak={currentStatus?.isOnBreak === true}
      isLoading={isActionLoading || isLocationRefreshing || isLocationSyncing}
      locationState={locationCardState}
    />
  );

  return (
    <TplPage rootClass="tm-page tm-attendance" testId="attendance-page">
      <TeamHead
        title="Attendance"
        eyebrow="Team"
        sub={isAdminUser
          ? 'Live crew check-ins, verified GPS captures and job-site movement in one place.'
          : 'Check in from the job site with a precise device location and review every saved record.'}
      >
        <button
          type="button"
          className="btn outline"
          onClick={() => {
            void refreshCurrentLocation(false).catch(() => undefined);
          }}
          disabled={isLocationRefreshing}
        >
          <Icon name="refresh" size={16} className={isLocationRefreshing ? 'wtp-spin' : undefined} />
          {isLocationRefreshing ? 'Refreshing Location' : 'Refresh Location'}
        </button>
        <button
          type="button"
          className="btn outline"
          onClick={exportRecords}
          disabled={isLoading || filteredRecords.length === 0}
        >
          <Icon name="download" size={16} /> Export Report
        </button>
      </TeamHead>

      {isAdminUser && (
        <TplKpis
          cols={5}
          tiles={[
            {
              id: 'rate',
              label: "Today's Attendance",
              value: `${Math.round(todayRate * 100)}%`,
              ring: todayRate,
              ringLabel: `${checkedInTodayCount}`,
              note: <>{checkedInTodayCount} of {todaySummary.totalEmployees} checked in</>,
            },
            { id: 'present', label: 'Present', value: todaySummary.presentCount + todaySummary.halfDayCount, icon: 'checkCircle', tone: 'green', note: `incl. ${todaySummary.halfDayCount} half day` },
            { id: 'absent', label: 'No Check-In', value: todaySummary.absentCount, icon: 'user', tone: 'red' },
            { id: 'late', label: 'Late', value: todaySummary.lateCount, icon: 'clock', tone: 'amber' },
            { id: 'leave', label: 'On Leave', value: todaySummary.onLeaveCount, icon: 'calendar', tone: 'blue' },
          ]}
        />
      )}

      <Card className="tm-strip-card" d={200}>
        <TeamCardHead
          title="This week on site"
          sub={isAdminUser ? 'Crew check-ins per day in the workspace time zone' : 'Your check-ins per day in the workspace time zone'}
        >
          <span className={`chip ${locationReady ? 'green' : 'amber'}`}>
            <Icon name={locationReady ? 'checkCircle' : 'info'} size={14} />
            {locationState.status === 'ready'
              ? `Current GPS ${locationCardState.accuracyLabel}`
              : locationState.status === 'locating'
                ? 'Finding current device location'
                : locationState.errorMessage || 'Location not ready'}
          </span>
        </TeamCardHead>
        <div className="tm-week-strip" role="list" aria-label="Check-ins this week">
          {weekStrip.map((day) => (
            <div key={day.key} role="listitem" className={`tm-day${day.isToday ? ' on' : ''}${day.count ? ' has' : ''}`}>
              <small>{format(day.date, 'EEE')}</small>
              <strong>{format(day.date, 'd')}</strong>
              <em>{day.count ? `${day.count} in` : '—'}</em>
            </div>
          ))}
        </div>
        <div className="tm-strip-foot">
          <span className="chip green"><Icon name="shield" size={14} />{verifiedGpsCount} verified record{verifiedGpsCount === 1 ? '' : 's'}</span>
          <span className="chip blue"><Icon name="pin" size={14} />{liveTrackedCount} live-tracked record{liveTrackedCount === 1 ? '' : 's'}</span>
          {currentLocationCoordinates && <span className="chip muted">{currentLocationCoordinates}</span>}
        </div>
      </Card>

      {isAdminUser && (
        <div className="attendance-production-stats">
          <AttendanceStatsCards
            presentToday={todaySummary.presentCount + todaySummary.halfDayCount}
            absentToday={todaySummary.absentCount}
            lateToday={todaySummary.lateCount}
            onLeaveToday={todaySummary.onLeaveCount}
            totalEmployees={todaySummary.totalEmployees}
            averageCheckIn={todaySummary.averageCheckIn || undefined}
            averageWorkHours={todaySummary.averageWorkHours}
            overtimeHours={todaySummary.overtimeHours}
          />
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="tm-tabs">
        {isAdminUser && (
          <div className="toolbar tm-toolbar">
            <Segmented
              label="Attendance views"
              value={activeTab}
              onChange={setActiveTab}
              items={[
                { value: 'overview', label: 'Overview', icon: 'chart' },
                { value: 'records', label: 'Records', icon: 'rows' },
                { value: 'calendar', label: 'Calendar', icon: 'calendar' },
                { value: 'my-attendance', label: 'My Attendance', icon: 'clock' },
              ]}
            />
          </div>
        )}

        {isAdminUser && (
        <TabsContent value="overview" className="tm-stack mt-0">
          <div className="tm-checkin-grid">
            {checkInCard}
            <div className="min-w-0">
              <AttendanceSummaryCard
                totalWorkingDays={recordedTeamMonthlySummary.totalWorkingDays}
                presentDays={recordedTeamMonthlySummary.presentCount}
                absentDays={recordedTeamMonthlySummary.absentCount}
                lateDays={recordedTeamMonthlySummary.lateCount}
                halfDays={recordedTeamMonthlySummary.halfDayCount}
                averageWorkHours={recordedTeamMonthlySummary.averageWorkHours}
                totalOvertime={recordedTeamMonthlySummary.overtimeHours}
                isTeamSummary
              />
            </div>
          </div>

          {renderSignalCards([
            { label: 'Current Device', icon: 'pin', value: currentLocationCoordinates || 'Waiting for location', note: locationCardState.accuracyLabel },
            {
              label: 'Live Sync',
              icon: 'refresh',
              value: currentActiveRecord?.lastSeenAt ? formatDistanceToNow(currentActiveRecord.lastSeenAt, { addSuffix: true }) : 'No active live sync',
              note: isLocationSyncing ? 'Syncing latest position to the attendance record.' : 'Active entries keep their latest location updated.',
            },
            {
              label: 'GPS Coverage',
              icon: 'shield',
              value: `${verifiedGpsTodayCount} verified today`,
              note: todaysRecords.length > 0
                ? `${Math.round((verifiedGpsTodayCount / todaysRecords.length) * 100)}% of today's records are location verified.`
                : 'No attendance records have been loaded yet.',
            },
          ])}

          <div className="tm-stack">
            <h3 className="tm-section-title">Today's Attendance</h3>
            {renderTableBlock(todaysRecords)}
          </div>
        </TabsContent>
        )}

        {isAdminUser && (
        <TabsContent value="records" className="tm-stack mt-0">
          <Card className="tm-toolbar-card" d={0}>
            <div className="toolbar tm-toolbar">
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search by employee name..." />
              <span className="grow" />
              <TplSelect
                value={selectedEmployee}
                onChange={setSelectedEmployee}
                icon="users"
                label="Employee"
                align="end"
                options={[{ value: 'all', label: 'All Employees' }, ...employees.map((employee) => ({ value: employee.id, label: employee.name }))]}
              />
              <TplSelect
                value={dateRange}
                onChange={setDateRange}
                icon="calendar"
                label="Date range"
                align="end"
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'yesterday', label: 'Yesterday' },
                  { value: 'week', label: 'Last 7 Days' },
                  { value: 'month', label: 'This Month' },
                ]}
              />
              <TplSelect
                value={statusFilter}
                onChange={setStatusFilter}
                icon="clock"
                label="Status"
                align="end"
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'present', label: 'Present' },
                  { value: 'late', label: 'Late' },
                  { value: 'half-day', label: 'Half Day' },
                  { value: 'on-leave', label: 'On Leave' },
                ]}
              />
              <TplSelect
                value={locationFilter}
                onChange={setLocationFilter}
                icon="pin"
                label="Location filter"
                align="end"
                options={[
                  { value: 'all', label: 'All Locations' },
                  { value: 'office', label: 'Office' },
                  { value: 'remote', label: 'Remote' },
                  { value: 'verified', label: 'GPS Verified' },
                ]}
              />
            </div>
          </Card>

          {renderSignalCards([
            { label: 'Visible Records', icon: 'rows', value: filteredRecords.length, note: 'Filtered by employee, date, status, and location quality.' },
            { label: 'Verified GPS', icon: 'shield', value: verifiedGpsCount, note: 'Records with a precise saved location fix.' },
            { label: 'Live Entries', icon: 'pin', value: liveTrackedCount, note: 'Checked-in records with recent live location updates.' },
          ])}

          {renderTableBlock(filteredRecords)}
        </TabsContent>
        )}

        {isAdminUser && (
        <TabsContent value="calendar" className="tm-stack mt-0">
          <Card className="tm-toolbar-card" d={0}>
            <div className="toolbar tm-toolbar">
              <TplSelect
                value={selectedEmployee}
                onChange={setSelectedEmployee}
                icon="users"
                label="Select employee"
                options={[{ value: 'all', label: 'All Employees' }, ...employees.map((employee) => ({ value: employee.id, label: employee.name }))]}
              />
            </div>
          </Card>

          <Card className="tm-calendar-card" d={60}>
            <AttendanceCalendar
              timeZone={timeZone}
              records={displayCalendarRecords}
              employeeId={selectedEmployee !== 'all' ? selectedEmployee : undefined}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              onDateClick={(date) => {
                const clickedRecords = displayCalendarRecords.filter((record) =>
                  formatInZone(record.date, 'yyyy-MM-dd') === format(date, 'yyyy-MM-dd')
                  && (selectedEmployee === 'all' || record.employeeId === selectedEmployee),
                );
                if (clickedRecords[0]) {
                  setDetailsRecord(clickedRecords[0]);
                }
              }}
            />
          </Card>
        </TabsContent>
        )}

        <TabsContent value="my-attendance" className="tm-stack mt-0">
          <div className="tm-checkin-grid">
            {checkInCard}
            <div className="min-w-0">
              <AttendanceSummaryCard
                totalWorkingDays={displayedMonthlySummary.totalWorkingDays}
                presentDays={displayedMonthlySummary.presentCount}
                absentDays={displayedMonthlySummary.absentCount}
                lateDays={displayedMonthlySummary.lateCount}
                halfDays={displayedMonthlySummary.halfDayCount}
                averageWorkHours={displayedMonthlySummary.averageWorkHours}
                totalOvertime={displayedMonthlySummary.overtimeHours}
                isTeamSummary={isAdminUser && !currentEmployeeId}
              />
            </div>
          </div>

          {renderSignalCards([
            { label: 'Current Device Location', icon: 'pin', value: currentLocationCoordinates || 'Waiting for location fix', note: locationCardState.accuracyLabel },
            {
              label: 'Attendance Sync',
              icon: 'refresh',
              value: currentActiveRecord?.lastSeenAt ? formatDistanceToNow(currentActiveRecord.lastSeenAt, { addSuffix: true }) : 'No live attendance entry',
              note: isLocationSyncing ? 'Updating your active location now.' : 'Your active session keeps its last live position.',
            },
            {
              label: 'Trust Signal',
              icon: 'shield',
              value: locationCardState.isAccurate ? 'Location is precise enough to record attendance' : 'Move for a more precise GPS fix before check in',
              note: `Attendance works best when your device can report a location under ${ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS} meters.`,
            },
          ])}

          <Card className="tm-calendar-card" d={60}>
            <AttendanceCalendar
              timeZone={timeZone}
              records={displayCalendarRecords}
              employeeId={currentEmployeeId}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              onDateClick={(date) => {
                const clickedRecord = displayCalendarRecords.find((record) =>
                  record.employeeId === currentEmployeeId
                  && formatInZone(record.date, 'yyyy-MM-dd') === format(date, 'yyyy-MM-dd'),
                );
                if (clickedRecord) {
                  setDetailsRecord(clickedRecord);
                }
              }}
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(detailsRecord)} onOpenChange={(open) => {
        if (!open) {
          setDetailsRecord(null);
        }
      }}>
        <DialogContent className={isMobile ? "left-0 top-auto bottom-0 max-h-[88vh] max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-3xl px-4 pb-8 pt-6" : "sm:max-w-[520px]"}>
          <DialogHeader>
            <DialogTitle>Attendance Details</DialogTitle>
            <DialogDescription>
              Review the saved attendance record from the database.
            </DialogDescription>
          </DialogHeader>

          {resolvedDetailsRecord && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Employee</p>
                  <p className="mt-1 font-medium text-foreground">{resolvedDetailsRecord.employeeName}</p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Status</p>
                  <p className="mt-1 font-medium text-foreground">
                    {getAttendanceStatusConfig(resolvedDetailsRecord.status).label}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Check In</p>
                  <p className="mt-1 font-medium text-foreground">
                    {resolvedDetailsRecord.checkIn ? formatInZone(resolvedDetailsRecord.checkIn, 'MMM d, yyyy h:mm a') : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Check Out</p>
                  <p className="mt-1 font-medium text-foreground">
                    {resolvedDetailsRecord.checkOut ? formatInZone(resolvedDetailsRecord.checkOut, 'MMM d, yyyy h:mm a') : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Session Hours</p>
                  <p className="mt-1 font-medium text-foreground">{formatWorkHours(resolvedDetailsRecord.workHours)}</p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Daily Hours</p>
                  <p className="mt-1 font-medium text-foreground">
                    {detailsDayTotals ? formatWorkHours(detailsDayTotals.workHours) : '—'}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Break Time</p>
                  <p className="mt-1 font-medium text-foreground">
                    {formatMinutesAsDuration(resolvedDetailsRecord.breakMinutes || 0)}
                  </p>
                </div>
                <div className="tm-cell">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Location</p>
                  <p className="mt-1 font-medium text-foreground">
                    {isLeaveAttendanceRecord(resolvedDetailsRecord)
                      ? resolvedDetailsRecord.location || 'On Leave'
                      : resolvedDetailsRecord.location || (resolvedDetailsRecord.isRemote ? 'Remote' : 'Office')}
                  </p>
                </div>
              </div>

              <div className="tm-cell">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Notes</p>
                <p className="mt-1 text-sm text-ink-2 whitespace-pre-wrap">
                  {resolvedDetailsRecord.notes || 'No notes saved for this record.'}
                </p>
              </div>

              {isLeaveAttendanceRecord(resolvedDetailsRecord) ? (
                <div className="tm-cell tm-cell-info">
                  <p className="text-sm font-medium text-foreground">Approved leave day</p>
                  <p className="mt-1 text-sm text-ink-2">
                    This calendar entry was created automatically from an approved leave request, so there is no check-in or work location for this day.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="tm-cell">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Work Started From</p>
                    <div className="mt-1 flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">
                          {formatCoordinates(resolvedDetailsRecord.clockInLat, resolvedDetailsRecord.clockInLng) || 'No start location saved'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatAccuracyLabel(resolvedDetailsRecord.clockInAccuracy)}
                          {resolvedDetailsRecord.clockInCapturedAt
                            ? ` · Captured ${formatDistanceToNow(resolvedDetailsRecord.clockInCapturedAt, { addSuffix: true })}`
                            : ''}
                        </p>
                        {buildMapLink(resolvedDetailsRecord.clockInLat, resolvedDetailsRecord.clockInLng) && (
                          <a
                            href={buildMapLink(resolvedDetailsRecord.clockInLat, resolvedDetailsRecord.clockInLng) || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-primary hover:underline"
                          >
                            Open on map
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="tm-cell">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Check Out Location</p>
                    <div className="mt-1 flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">
                          {formatCoordinates(resolvedDetailsRecord.clockOutLat, resolvedDetailsRecord.clockOutLng) || 'No check-out location saved'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatAccuracyLabel(resolvedDetailsRecord.clockOutAccuracy)}
                          {resolvedDetailsRecord.clockOutCapturedAt
                            ? ` · Captured ${formatDistanceToNow(resolvedDetailsRecord.clockOutCapturedAt, { addSuffix: true })}`
                            : ''}
                        </p>
                        {buildMapLink(resolvedDetailsRecord.clockOutLat, resolvedDetailsRecord.clockOutLng) && (
                          <a
                            href={buildMapLink(resolvedDetailsRecord.clockOutLat, resolvedDetailsRecord.clockOutLng) || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-primary hover:underline"
                          >
                            Open on map
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="tm-cell sm:col-span-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Latest Live Location</p>
                    <div className="mt-1 flex items-start gap-2">
                      <Navigation className="mt-0.5 h-4 w-4 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">
                          {formatCoordinates(resolvedDetailsRecord.lastSeenLat, resolvedDetailsRecord.lastSeenLng) || 'No live location updates have been synced'}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatAccuracyLabel(resolvedDetailsRecord.lastSeenAccuracy)}
                          {resolvedDetailsRecord.lastSeenAt
                            ? ` · Updated ${formatDistanceToNow(resolvedDetailsRecord.lastSeenAt, { addSuffix: true })}`
                            : ''}
                        </p>
                        {buildMapLink(resolvedDetailsRecord.lastSeenLat, resolvedDetailsRecord.lastSeenLng) && (
                          <a
                            href={buildMapLink(resolvedDetailsRecord.lastSeenLat, resolvedDetailsRecord.lastSeenLng) || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-primary hover:underline"
                          >
                            Open on map
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailsRecord(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingRecord)} onOpenChange={(open) => {
        if (!open) {
          setEditingRecord(null);
          setEditForm(null);
        }
      }}>
        <DialogContent className={isMobile ? "left-0 top-auto bottom-0 max-h-[92vh] max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-3xl px-4 pb-8 pt-6" : "sm:max-w-[560px]"}>
          <DialogHeader>
            <DialogTitle>Edit Attendance Record</DialogTitle>
            <DialogDescription>
              Update the existing record and save it directly to the database.
            </DialogDescription>
          </DialogHeader>

          {editingRecord && editForm && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="attendance-start-date">Check In Date</Label>
                  <Input
                    id="attendance-start-date"
                    type="date"
                    value={editForm.startDate}
                    onChange={(e) => setEditForm((current) => current ? { ...current, startDate: e.target.value } : current)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="attendance-start-time">Check In Time</Label>
                  <Input
                    id="attendance-start-time"
                    type="time"
                    value={editForm.startTime}
                    onChange={(e) => setEditForm((current) => current ? { ...current, startTime: e.target.value } : current)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="attendance-end-date">Check Out Date</Label>
                  <Input
                    id="attendance-end-date"
                    type="date"
                    value={editForm.endDate}
                    onChange={(e) => setEditForm((current) => current ? { ...current, endDate: e.target.value } : current)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="attendance-end-time">Check Out Time</Label>
                  <Input
                    id="attendance-end-time"
                    type="time"
                    value={editForm.endTime}
                    onChange={(e) => setEditForm((current) => current ? { ...current, endTime: e.target.value } : current)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Location</Label>
                <Select
                  value={editForm.location}
                  onValueChange={(value: 'office' | 'remote') =>
                    setEditForm((current) => current ? { ...current, location: value } : current)}
                >
                  <SelectTrigger className="bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="office">Office</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="attendance-notes">Notes</Label>
                <Textarea
                  id="attendance-notes"
                  rows={4}
                  value={editForm.notes}
                  onChange={(e) => setEditForm((current) => current ? { ...current, notes: e.target.value } : current)}
                  placeholder="Add notes for this attendance record"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditingRecord(null);
                setEditForm(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleSaveRecord} disabled={isActionLoading}>
              {isActionLoading ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TplPage>
  );
};

export default AttendancePage;
