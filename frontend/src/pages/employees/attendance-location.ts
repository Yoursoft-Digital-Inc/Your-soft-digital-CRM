export type AttendanceCoordinates = {
  lat: number;
  lng: number;
  accuracy: number;
  capturedAt: string;
};

export type AttendanceCoordinateRequestOptions = {
  desiredAccuracyMeters?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export const ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS = 35;
export const ATTENDANCE_LOCATION_ACTION_MAX_AGE_MS = 10_000;

export const isLocationAccurate = (accuracy?: number | null): boolean => (
  typeof accuracy === 'number' && Number.isFinite(accuracy)
  && accuracy >= 0 && accuracy <= ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS
);

export const isFreshAttendanceCapture = (
  capturedAt: Date | string | null | undefined,
  maxAgeMs = ATTENDANCE_LOCATION_ACTION_MAX_AGE_MS,
  now = Date.now(),
): boolean => {
  if (!capturedAt) return false;
  const age = now - new Date(capturedAt).getTime();
  return Number.isFinite(age) && age >= 0 && age <= maxAgeMs;
};

export const readAttendancePosition = (position: GeolocationPosition): AttendanceCoordinates | null => {
  const { latitude: lat, longitude: lng, accuracy } = position.coords;
  if (!Number.isFinite(lat) || lat < -90 || lat > 90
    || !Number.isFinite(lng) || lng < -180 || lng > 180
    || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 5000
    || !Number.isFinite(position.timestamp)) return null;
  const capturedAt = new Date(position.timestamp);
  if (!isFreshAttendanceCapture(capturedAt)) return null;
  return { lat, lng, accuracy, capturedAt: capturedAt.toISOString() };
};

export const getLocationWatchErrorMessage = (error: Pick<GeolocationPositionError, 'code'>): string => {
  if (error.code === 1) return 'Location permission is blocked. Allow precise location access to use attendance.';
  if (error.code === 3) return 'Location request timed out. Move to a better signal area and refresh.';
  return 'Unable to read your current device location.';
};

export const getCurrentCoordinates = (
  required: boolean,
  options: AttendanceCoordinateRequestOptions = {},
): Promise<AttendanceCoordinates | null> => new Promise((resolve, reject) => {
  const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
  if (!geolocation) {
    if (required) reject(new Error('Location is unavailable in this browser. A live location is required to check in.'));
    else resolve(null);
    return;
  }

  const desiredAccuracy = options.desiredAccuracyMeters ?? ATTENDANCE_LOCATION_ACCURACY_LIMIT_METERS;
  const timeoutMs = options.timeoutMs ?? 20_000;
  let settled = false;
  let watchId: number | undefined;
  let lastError = 'Location request timed out. Please refresh your live location and try again.';
  const cleanup = () => {
    if (watchId !== undefined) geolocation.clearWatch(watchId);
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  };
  const finish = (coordinates: AttendanceCoordinates | null, message = lastError) => {
    if (settled) return;
    settled = true;
    cleanup();
    if (!coordinates && required) reject(new Error(message));
    else resolve(coordinates);
  };
  const abort = () => {
    if (settled) return;
    settled = true;
    cleanup();
    reject(new DOMException('Location request cancelled.', 'AbortError'));
  };
  const timer = setTimeout(() => finish(null), timeoutMs);
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) {
    abort();
    return;
  }

  try {
    watchId = geolocation.watchPosition(position => {
      if (settled) return;
      const coordinates = readAttendancePosition(position);
      if (!coordinates) {
        lastError = 'Location is stale or invalid. Refresh your live location and try again.';
      } else if (coordinates.accuracy <= desiredAccuracy) {
        finish(coordinates);
      } else {
        lastError = `Location accuracy is too weak. A fix within ${desiredAccuracy} meters is required.`;
      }
    }, error => {
      lastError = getLocationWatchErrorMessage(error);
      if (error.code === 1) finish(null);
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs });
    // A browser adapter can invoke a callback before returning its watch ID.
    if (settled) cleanup();
  } catch {
    finish(null, 'Location is unavailable in this browser. Please check location permissions.');
  }
});
