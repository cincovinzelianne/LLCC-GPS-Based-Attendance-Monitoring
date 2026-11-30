import { useCallback, useEffect, useRef, useState } from 'react';

export function useGeolocation({ enabled = true } = {}) {
  const [pos, setPos] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const current = useRef(null);
  const refreshPending = useRef(false);

  const recordPosition = useCallback((reading) => {
    const next = {
      lat: reading.coords.latitude,
      lng: reading.coords.longitude,
      accuracy: reading.coords.accuracy,
      timestamp: reading.timestamp,
    };
    current.current = next;
    setPos(next);
    setError(null);
  }, []);

  const recordError = useCallback((readingError) => {
    setError(readingError.code === 1 ? 'PERMISSION_DENIED' : readingError.code === 3 ? 'TIMEOUT' : 'POSITION_UNAVAILABLE');
  }, []);

  const refresh = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    if (refreshPending.current) return;
    refreshPending.current = true;
    setRefreshing(true);
    navigator.geolocation.getCurrentPosition(
      (reading) => {
        recordPosition(reading);
        refreshPending.current = false;
        setRefreshing(false);
      },
      (readingError) => {
        recordError(readingError);
        refreshPending.current = false;
        setRefreshing(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  }, [recordError, recordPosition]);

  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      recordPosition,
      recordError,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    const timer = window.setInterval(() => {
      if (!current.current || Date.now() - current.current.timestamp > 15000) refresh();
    }, 15000);
    return () => {
      navigator.geolocation.clearWatch(id);
      window.clearInterval(timer);
    };
  }, [enabled, recordError, recordPosition, refresh]);

  return { pos, getCurrent: () => current.current, error, refresh, refreshing };
}
